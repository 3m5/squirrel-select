const $ = (s, root = document) => root.querySelector(s)
const $$ = (s, root = document) => [...root.querySelectorAll(s)]

const live = Object.assign(document.createElement('div'), { className: 'visually-hidden' })
live.setAttribute('aria-live', 'polite')
document.body.append(live)
// Same rule as the CSS container queries: the page width in rem of the page, so larger text counts
const widerThan = rem => document.body.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize) > rem

const announce = text => {
  live.textContent = ''
  requestAnimationFrame(() => { live.textContent = text })
}

// Appearance. The hero picture follows a manual choice; without one the system decides.
const shotSource = $('.hero-shot source')
const syncShot = value => {
  if (shotSource) shotSource.media = { light: 'all', dark: 'not all' }[value] ?? '(prefers-color-scheme: light)'
}
const scheme = $('#site-scheme')
syncShot(document.documentElement.dataset.scheme)
if (scheme) {
  scheme.value = document.documentElement.dataset.scheme
  scheme.addEventListener('change', () => {
    syncShot(scheme.value)
    document.documentElement.dataset.scheme = scheme.value
    try { localStorage.setItem('squirrel-select-scheme', scheme.value) } catch { /* private mode */ }
  })
}

// Pages below a section, such as docs/theming.html, mark their section in the navigation
const nav = $('.site-nav')
if (nav && !$('[aria-current]', nav)) {
  const root = new URL('./', $('.brand').href)
  for (const a of $$('a[data-section]', nav)) {
    if (location.href.startsWith(new URL(a.dataset.section, root).href)) a.setAttribute('aria-current', 'true')
  }
}

// Docs sub-navigation: always open beside the content, collapsed above it on small screens
const subnav = $('.layout > nav')
if (subnav) {
  const details = document.createElement('details')
  const summary = document.createElement('summary')
  const current = $('[aria-current]', subnav)?.textContent
  summary.textContent = [subnav.getAttribute('aria-label'), current].filter(Boolean).join(' · ')
  details.append(summary, ...subnav.childNodes)
  subnav.append(details)
  const sync = () => { details.open = widerThan(60) }
  addEventListener('resize', sync)
  sync()
}

// Wide tables scroll inside a focusable region instead of widening the page
for (const table of $$('main table')) {
  if (table.closest('.table-scroll')) continue
  const box = Object.assign(document.createElement('div'), { className: 'table-scroll', tabIndex: 0 })
  box.setAttribute('role', 'region')
  box.setAttribute('aria-label', table.caption?.textContent.trim() || 'Table')
  table.replaceWith(box)
  box.append(table)
}

// The caption text stays in view while a wide table scrolls sideways
for (const caption of $$('.table-scroll caption')) {
  const text = Object.assign(document.createElement('span'), { className: 'caption-text' })
  text.append(...caption.childNodes)
  caption.append(text)
}

const COPY_TEXT = {
  en: { copy: 'Copy', copied: 'Copied', announce: 'Copied to the clipboard', failed: 'Select and copy by hand' },
  de: { copy: 'Kopieren', copied: 'Kopiert', announce: 'In die Zwischenablage kopiert', failed: 'Bitte markieren und kopieren' },
}
const copyText = COPY_TEXT[document.documentElement.lang.slice(0, 2)] ?? COPY_TEXT.en

// Code blocks without their own caption get one with a copy button
let codeCount = 0
for (const pre of $$('main pre')) {
  if (pre.closest('figure.code') || pre.matches('.diff, .plain')) continue
  const code = $('code', pre) ?? pre
  code.id ||= `code-${++codeCount}`
  const lang = code.className.match(/language-(\w+)/)?.[1]
  const figure = Object.assign(document.createElement('figure'), { className: 'code' })
  const caption = document.createElement('figcaption')
  const label = document.createElement('span')
  label.textContent = { sh: 'Shell', bash: 'Shell', js: 'JavaScript', ts: 'TypeScript' }[lang] ?? lang?.toUpperCase() ?? 'Code'
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: copyText.copy })
  button.dataset.copy = code.id
  caption.append(label, button)
  pre.replaceWith(figure)
  figure.append(caption, pre)
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy]')
  if (!button) return
  const source = document.getElementById(button.dataset.copy)
  const text = source.closest('pre') ? source.textContent : source.innerText
  const label = button.dataset.label ??= button.textContent
  try {
    await navigator.clipboard.writeText(text.trim())
    button.textContent = copyText.copied
    announce(copyText.announce)
  } catch {
    button.textContent = copyText.failed
  }
  setTimeout(() => { button.textContent = label }, 2000)
})

// "In your browser": which of the three paths this browser takes
const pathName = $('#path-name')
if (pathName) {
  const names = {
    base: 'Your browser shows the field and the open list styled.',
    fallback: 'Your browser shows the styled field with the system list.',
    touch: 'Your device shows the styled field and opens the native picker.',
    forced: 'Your browser shows the native select in your contrast colors.',
    old: 'Your browser shows its default select; it is too old for the stylesheet.',
  }
  const media = q => matchMedia(q).matches
  const path = !CSS.supports('color', 'light-dark(#000, #fff)') ? 'old'
    : media('(forced-colors: active)') ? 'forced'
      : CSS.supports('appearance', 'base-select') && media('(hover: hover) and (pointer: fine)') ? 'base'
        : media('(pointer: coarse)') ? 'touch' : 'fallback'
  pathName.textContent = names[path]
  pathName.dataset.path = path
  const shotPath = $('.shot-path')
  const shotText = {
    base: 'Your browser shows the open list like this.',
    fallback: 'Your browser shows the system list instead, next to your styled field.',
    touch: 'Your device opens the native picker instead; the field is styled.',
  }[path]
  if (shotPath && shotText) {
    shotPath.textContent = shotText
    shotPath.hidden = false
  }
  for (const li of $$('.paths > li')) {
    const mine = li.dataset.path === path
    li.classList.toggle('current', mine)
    $('.yours', li).hidden = !mine
  }
}

// Before and after: example themes only set --sqs-* tokens
const THEMES = {
  neutral: { hint: 'Default look, no CSS variables changed.', tokens: {} },
  night: {
    hint: 'Example theme in the 3m5 style: navy, cyan, almost square corners. CSS variables only.',
    tokens: {
      '--sqs-bg': '#1b1650', '--sqs-list-bg': '#231d6e', '--sqs-text': '#fff', '--sqs-muted': '#b8b4ec',
      '--sqs-border-color': '#7c7ff5', '--sqs-accent': '#1fd3ff', '--sqs-invalid': '#ff9b91', '--sqs-radius': '2px',
      '--sqs-focus-ring': '2px solid light-dark(#2340ff, #1fd3ff)',
    },
  },
  studio: {
    hint: 'Example theme: warm paper, orange, pill shape. CSS variables only.',
    tokens: {
      '--sqs-bg': '#fffaf2', '--sqs-list-bg': '#fffaf2', '--sqs-text': '#2a2118', '--sqs-muted': '#6b5d4d',
      '--sqs-border-color': '#8a7a66', '--sqs-accent': '#c2410c', '--sqs-invalid': '#b3261e', '--sqs-radius': '999px',
      '--sqs-focus-ring': '2px solid light-dark(#c2410c, #ffb37a)',
    },
  },
}
const themeTarget = $('#theme-target')
if (themeTarget) {
  const apply = name => {
    const { hint, tokens } = THEMES[name]
    for (const key of Object.values(THEMES).flatMap(t => Object.keys(t.tokens))) themeTarget.style.removeProperty(key)
    for (const [key, value] of Object.entries(tokens)) themeTarget.style.setProperty(key, value)
    themeTarget.closest('.side').dataset.theme = name
    $('#theme-hint').textContent = hint
    const lines = Object.entries(tokens).map(([k, v]) => `  ${k}: ${v};`).join('\n')
    $('#theme-code code').textContent = lines ? `.my-form {\n${lines}\n}` : '/* Default look: no CSS variables changed. */'
  }
  for (const radio of $$('input[name="theme"]')) radio.addEventListener('change', () => apply(radio.value))
  apply($('input[name="theme"]:checked').value)
}

// "On this page": open beside the content on wide screens, collapsed above it on small ones
const toc = $('main .toc')
if (toc) {
  const title = $('h2', toc)
  const details = document.createElement('details')
  const summary = document.createElement('summary')
  summary.textContent = title.textContent
  title.classList.add('visually-hidden')
  details.append(summary, ...[...toc.childNodes].filter(node => node !== title))
  toc.append(details)
  const sync = () => { details.open = widerThan(76) }
  addEventListener('resize', sync)
  sync()
}

// Menu on small screens: Escape closes it and returns focus to the button
const menu = $('.site-header .menu')
menu?.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !menu.open) return
  menu.open = false
  $('summary', menu).focus()
})

// Playground. One text field per variable, built from variables.json; an empty field leaves the default.
const form = $('#playground')
if (form) {
  const preview = $('#preview')
  const inputs = $$('[data-var]', form)
  const PRESETS = {
    standard: {},
    night: { '--sqs-accent': '#1fd3ff', '--sqs-text': '#ffffff', '--sqs-bg': '#1b1650', '--sqs-list-bg': '#231d6e', '--sqs-border-color': '#7c7ff5', '--sqs-muted': '#b8b4ec', '--sqs-invalid': '#ff9b91', '--sqs-radius': '2px' },
    studio: { '--sqs-accent': '#c2410c', '--sqs-text': '#2a2118', '--sqs-bg': '#fffaf2', '--sqs-list-bg': '#fffaf2', '--sqs-border-color': '#8a7a66', '--sqs-muted': '#6b5d4d', '--sqs-invalid': '#b3261e', '--sqs-radius': '24px' },
    compact: { '--sqs-font-size': '.875rem', '--sqs-padding-block': '.25em', '--sqs-padding-inline': '.5em', '--sqs-radius': '4px' },
  }

  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = css => {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = '#000'
    canvas.fillStyle = css
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const flatten = (top, below) => top[3] >= 1 ? top : [0, 1, 2].map(i => top[i] * top[3] + below[i] * (1 - top[3])).concat(1)
  const luminance = c => {
    const [r, g, b] = c.slice(0, 3).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }

  // Read from the rendered preview, so any value works, also light-dark() and mixes. Only a change between enough and too weak is announced.
  let lastOk = null
  const contrast = () => {
    const page = flatten(rgba(getComputedStyle(preview).backgroundColor), [255, 255, 255, 1])
    const pair = (selector, fg, bg) => {
      const s = getComputedStyle($(selector))
      const back = flatten(rgba(s.backgroundColor), page)
      return [flatten(rgba(s[fg]), back), bg === 'self' ? back : flatten(rgba(s[bg]), page)]
    }
    const checks = [
      ['Text on field', ...pair('#p-default', 'color', 'self'), 4.5],
      ['Placeholder on field', ...pair('#p-placeholder', 'color', 'self'), 4.5],
      ['Border on field', ...pair('#p-default', 'borderTopColor', 'backgroundColor'), 3],
      ['Checked option in the list box', ...pair('#p-listbox option:checked', 'color', 'self'), 4.5],
      ['Disabled text on disabled field', ...pair('#p-disabled', 'color', 'self'), 3],
    ].map(([name, a, b, min]) => ({ name, min, r: ratio(a, b), ok: ratio(a, b) >= min }))
    $('#contrast-mode').textContent = preview.dataset.scheme ?? 'light'
    $('#contrast').innerHTML = checks.map(({ name, min, r, ok }) =>
      `<li><span>${name}</span><span class="value" data-ok="${ok}">${r.toFixed(1)}:1 · ${ok ? 'enough' : 'too weak'}</span><small>needs at least ${min}:1</small></li>`).join('')
    const changed = lastOk ? checks.filter((c, i) => c.ok !== lastOk[i]) : []
    if (changed.length) announce(changed.map(c => `${c.name}: ${c.ok ? 'enough' : 'too weak'}`).join('. '))
    lastOk = checks.map(c => c.ok)
  }

  // an unset picker shows the real default: the select reads it from its own private twin of the variable
  const hex = css => '#' + rgba(css).slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')
  const probe = $('#p-default')
  const syncPickers = () => {
    const keep = probe.style.color
    for (const picker of $$('[data-pick]', form)) {
      if ($(`[data-var="${picker.dataset.pick}"]`, form).value.trim()) continue
      probe.style.color = `var(--_sqs-${picker.dataset.pick.slice(6)})`
      picker.value = hex(getComputedStyle(probe).color)
    }
    probe.style.color = keep
  }

  const render = () => {
    const lines = []
    for (const input of inputs) {
      const value = input.value.trim()
      if (value) {
        preview.style.setProperty(input.dataset.var, value)
        lines.push(`  ${input.dataset.var}: ${value};`)
      } else {
        preview.style.removeProperty(input.dataset.var)
      }
    }
    $('#css-output').textContent = lines.length
      ? `/* Any container works instead of :root. */\n:root {\n${lines.join('\n')}\n}`
      : '/* No CSS variables changed yet. */'
    $('#changed').textContent = lines.length ? `${lines.length} changed` : 'none changed'
    syncPickers()
    contrast()
  }

  form.addEventListener('submit', e => e.preventDefault())
  for (const input of inputs) input.addEventListener('input', render)
  for (const picker of $$('[data-pick]', form)) {
    picker.addEventListener('input', () => {
      $(`[data-var="${picker.dataset.pick}"]`, form).value = picker.value
      render()
    })
  }
  const set = values => {
    for (const input of inputs) input.value = values[input.dataset.var] ?? ''
    for (const picker of $$('[data-pick]', form)) {
      const value = values[picker.dataset.pick]
      if (/^#[0-9a-f]{6}$/i.test(value ?? '')) picker.value = value
    }
    render()
  }
  $('#preset').addEventListener('change', e => set(PRESETS[e.target.value]))
  $('#reset').addEventListener('click', () => {
    $('#preset').value = 'standard'
    set({})
    announce('Everything reset')
  })
  $('#preview-scheme').addEventListener('change', e => {
    preview.dataset.scheme = e.target.value
    render()
  })
  $('#preview-dir').addEventListener('change', e => { preview.dir = e.target.value })
  $('#open-list').addEventListener('click', () => $('#p-groups').showPicker?.())
  $('#focus-field').addEventListener('click', () => $('#p-default').focus({ focusVisible: true }))
  render()
}

// Variables page: search and filter by part. Without JavaScript every card stays visible.
const vbar = $('.vfilter')
if (vbar) {
  const box = $('#vsearch')
  const out = $('#vcount')
  let part = 'all'
  const mark = () => {
    for (const other of $$('button', vbar)) {
      other.setAttribute('aria-pressed', String(other.dataset.part === part))
      other.classList.toggle('primary', other.dataset.part === part)
    }
  }
  const apply = () => {
    const words = box.value.toLowerCase().split(/\s+/).filter(Boolean)
    const all = $$('.vcard')
    let shown = 0
    for (const card of all) {
      card.hidden = (part !== 'all' && card.dataset.part !== part) || !words.every(word => card.dataset.search.includes(word))
      if (!card.hidden) shown++
    }
    // a step with no card left hides its heading and its intro too
    for (const cards of $$('.vcards')) {
      const empty = !$$('.vcard', cards).some(card => !card.hidden)
      for (let node = cards.previousElementSibling; node; node = node.previousElementSibling) {
        node.hidden = empty
        if (node.localName === 'h2') break
      }
      cards.hidden = empty
    }
    out.textContent = shown === all.length ? '' : `${shown} of ${all.length} variables shown`
    return shown
  }
  const settle = () => announce(`${apply()} variables shown`)
  vbar.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    part = button.dataset.part
    mark()
    settle()
  })
  let timer
  box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(settle, 250) })
  box.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const first = $$('.vcard').find(card => !card.hidden)
    if (first) location.hash = first.id
  })
  // a link to a hidden card, from the pictures or from outside, clears the filter first
  const reveal = () => {
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (target && (target.hidden || target.closest('[hidden]'))) {
      box.value = ''
      part = 'all'
      mark()
      apply()
      target.scrollIntoView()
    }
  }
  addEventListener('hashchange', reveal)
  reveal()
}

// anatomy pictures: hovering, focusing or tapping a place or its legend entry lights up both
for (const figure of document.querySelectorAll('.anat')) {
  // the numbers on a phone keep their size on screen, however far the picture is scaled down
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const svg = target.querySelector('svg.n')
      if (svg && target.clientWidth) /** @type {HTMLElement} */ (target).style.setProperty('--k', (svg.viewBox.baseVal.width / target.clientWidth).toFixed(3))
    }
  })
  for (const box of figure.querySelectorAll('.anat-box')) sizes.observe(box)
  let pinned = ''
  const show = (/** @type {string} */ name) => {
    figure.classList.toggle('has-on', Boolean(name))
    for (const item of figure.querySelectorAll('[data-v]')) item.classList.toggle('on', item.getAttribute('data-v') === name)
  }
  const target = (/** @type {Event} */ event) => /** @type {Element | null} */ (event.target)?.closest?.('[data-v]')?.getAttribute('data-v') ?? ''
  figure.addEventListener('pointerover', event => show(target(event) || pinned))
  figure.addEventListener('pointerleave', () => show(pinned))
  figure.addEventListener('focusin', event => show(target(event) || pinned))
  figure.addEventListener('focusout', () => show(pinned))
  figure.addEventListener('click', event => {
    const name = target(event)
    if (!name || /** @type {Element} */ (event.target).closest('a')) return
    pinned = pinned === name ? '' : name
    show(pinned)
    // in a figure with several pictures, bring the tapped place into view
    if (pinned && /** @type {Element} */ (event.target).closest('li')) {
      figure.querySelector(`.z[data-v="${pinned}"]`)?.closest('.anat-tile')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
  })
}
