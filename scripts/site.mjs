import { execFileSync } from 'node:child_process'
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, posix, relative } from 'node:path'
import { Marked } from 'marked'
/** @import { Tokens } from 'marked' */

const out = '_site'
const shots = 'tests/browser/screenshots.spec.ts-snapshots'
const fallbackShots = 'tests/browser/fallback.spec.ts-snapshots'
const docsNav = 'site/docs/_nav.md'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
/** @type {string} */
const base = pkg.homepage
const repo = 'https://github.com/3m5/squirrel-select'
// served for every unknown URL at any depth, so its links cannot be relative
const notFound = '404.html'
const notListed = new Set([notFound, 'examples/hero.html', 'examples/fallback.html'])

/** @param {string} text */
const slug = text => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens)
      return depth === 1 ? `<h1>${html}</h1>\n` : `<h${depth} id="${slug(html)}">${html}</h${depth}>\n`
    },
  },
})

/** @param {string} md */
const plain = md => marked.parseInline(md, { async: false }).replace(/<[^>]+>/g, '')
/** @param {string} s */
const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/**
 * @typedef {{ lang: string, title: string, description: string, ogTitle?: string, ogDescription?: string, head: string, main: string }} Page
 * @typedef {{ href: string, text: string }} Link
 */

/** "On this page" from the h2 headings that have an id. @param {{ id: string, text: string }[]} items @param {string} lang */
function toc(items, lang) {
  const title = lang === 'de' ? 'Auf dieser Seite' : 'On this page'
  const list = items.map(item => `<li><a href="#${item.id}">${item.text}</a></li>`).join('\n')
  return `<nav class="toc" aria-labelledby="toc-title">\n<h2 id="toc-title">${title}</h2>\n<ul>\n${list}\n</ul>\n</nav>\n`
}

/** @param {string} src @param {string} file @param {string[]} errors @returns {Page | null} */
function fromHtml(src, file, errors) {
  const mains = src.match(/<main\b/g)?.length ?? 0
  if (mains !== 1) {
    errors.push(`${file}: needs exactly one <main>, found ${mains}`)
    return null
  }
  const start = src.indexOf('<main')
  const end = src.indexOf('</main>') + '</main>'.length
  if (!/^<main\b[^>]*\bid="main"/.test(src.slice(start))) errors.push(`${file}: <main> needs id="main"`)
  if (src.slice(end).trim()) errors.push(`${file}: content after </main>`)
  let head = src.slice(0, start)
  /** @param {RegExp} re */
  const take = re => {
    const value = head.match(re)?.[1]
    head = head.replace(re, '')
    return value
  }
  const title = take(/<title>([^<]*)<\/title>\s*/)
  const description = take(/<meta name="description" content="([^"]*)">\s*/)
  const lang = take(/<meta name="page-lang" content="([^"]*)">\s*/) ?? 'en'
  const ogTitle = take(/<meta name="og-title" content="([^"]*)">\s*/)
  const ogDescription = take(/<meta name="og-description" content="([^"]*)">\s*/)
  if (!title?.trim()) errors.push(`${file}: missing <title>`)
  if (!description?.trim()) errors.push(`${file}: missing <meta name="description">`)
  let main = src.slice(start, end)
  if (main.includes('<!-- variables:playground -->')) main = main.replace('<!-- variables:playground -->', () => variableBlocks(file, errors).playground)
  if (/^<main\b[^>]*\sdata-toc\b/.test(main)) {
    const items = [...main.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map(m => ({ id: m[1], text: m[2].replace(/<[^>]+>/g, '').trim() }))
    main = main.replace(/\sdata-toc\b/, ' class="doc has-toc"').replace(/(\s*)<section\b/, `\n${toc(items, lang)}$1<section`)
  }
  return { lang, title: title ?? '', description: description ?? '', ogTitle, ogDescription, head: head.trim(), main }
}

/** Width and height from the PNG header, so screenshots never carry stale sizes. @param {string} file */
function pngSize(file) {
  const header = Buffer.alloc(24)
  const fd = openSync(file, 'r')
  readSync(fd, header, 0, 24, 0)
  closeSync(fd)
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) }
}

/** @param {string} html */
function withImageSizes(html) {
  return html.replace(/<img\b[^>]*\bsrc="[^"]*assets\/ci\/([^"]+\.png)"[^>]*>/g, (tag, name) => {
    const file = [shots, fallbackShots].map(dir => join(dir, name)).find(existsSync)
    if (!file) return tag
    const { width, height } = pngSize(file)
    return tag.replace(/\s(width|height)="[^"]*"/g, '').replace(/^<img/, `<img width="${width}" height="${height}"`)
  })
}

const variablesFile = 'site/docs/variables.json'
const variableShots = 'site/assets/variables'
/** @type {Record<string, string>} */
const parts = { colors: 'Colors', field: 'Field', arrow: 'Arrow', states: 'States', list: 'Open list', options: 'Options' }
const shotScale = 2
const stages = { 1: 'Start here', 2: 'Spacing and arrow', 3: 'When you need it' }

/**
 * @typedef {{ state: string, value: string, also?: Record<string, string> }} Demo
 * @typedef {{ name: string, stage: number, part: string, default: string, text: string, keywords: string, styled: string, fallback: string, system: string, listbox: boolean, kind: string, demo: Demo | null }} Variable
 */

/** @param {string} text */
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** @param {string} text */
const snippet = text => text.replace(/\n$/, '')

/** Cards, tables, recipes and the console check of the variables page, all from one data file. @param {string} file @param {string[]} errors */
function variableBlocks(file, errors) {
  /** @type {{ renamed: Record<string, string>, variables: Variable[], recipes: { want: string, css: string, note?: string, fallback: string }[] }} */
  const data = JSON.parse(readFileSync(variablesFile, 'utf8'))
  /** @param {string} md */
  const inline = md => marked.parseInline(md, { async: false })
  /** @param {Variable} item @param {string} kind @param {string} caption */
  const figure = (item, kind, caption) => {
    const name = `${item.name.slice(2)}-${kind}.png`
    const path = join(variableShots, name)
    if (!existsSync(path)) {
      errors.push(`${file}: missing picture ${path}, run npm run docs:shots`)
      return ''
    }
    const { width: full, height: tall } = pngSize(path)
    const width = full / shotScale
    const height = tall / shotScale
    const alt = kind === 'default' ? `${item.name} at its default` : `${item.name} set to ${item.demo?.value}`
    return `<figure><img src="../assets/variables/${name}" alt="${attr(alt)}" width="${width}" height="${height}" loading="lazy" decoding="async"><figcaption>${caption}</figcaption></figure>`
  }
  /** @type {Record<string, string>} */
  const hints = { 'hover-field': 'Hover the field.', focus: 'Press Tab until the field has focus.' }
  /** A real select with the variable set inline: it follows light and dark mode and needs no picture. @param {Variable} item @param {boolean} set */
  const liveSelect = (item, set) => {
    const demo = /** @type {Demo} */ (item.demo)
    const label = set ? `With ${item.name}` : 'Default'
    const style = set ? ` style="${attr(Object.entries({ [item.name]: demo.value, ...demo.also }).map(([key, value]) => `${key}: ${value}`).join('; '))}"` : ''
    const state = demo.state === 'invalid' ? ' aria-invalid="true"' : demo.state === 'disabled' ? ' disabled' : ''
    const options = demo.state === 'invalid' || demo.state === 'placeholder'
      ? '<option value="" selected>Please choose …</option><option>Red squirrel</option>'
      : '<option>Hazel dormouse</option><option>Red squirrel</option>'
    return `<figure><select class="sqs" aria-label="${attr(`${label}: species`)}"${state}${style}>${options}</select><figcaption>${set ? `<code>${escapeHtml(demo.value)}</code>` : 'Default'}</figcaption></figure>`
  }
  /** @param {Variable} item */
  const where = item => `<span>Styled list: ${inline(item.styled)}</span> <span>Fallback script: ${inline(item.fallback)}</span> <span>System list: ${inline(item.system)}</span>`
  /** @param {Variable} item */
  const card = item => {
    const id = `v-${item.name.slice(2)}`
    const picture = item.demo?.state === 'open'
    const pair = !item.demo ? ''
      : picture ? `<div class="vpair">${figure(item, 'default', 'Default')}${figure(item, 'set', `<code>${escapeHtml(item.demo.value)}</code>`)}</div>`
        : `<div class="vpair live">${liveSelect(item, false)}${liveSelect(item, true)}</div>${hints[item.demo.state] ? `<p class="vnote">${hints[item.demo.state]}</p>` : ''}`
    return `<article class="vcard" id="${item.name.slice(2)}" data-part="${item.part}" data-search="${attr(`${item.name.slice(2)} ${item.keywords} ${parts[item.part]}`.toLowerCase())}">
<h3><code id="${id}">${item.name}</code><button class="button" type="button" data-copy="${id}" aria-label="Copy ${item.name}">Copy</button></h3>
<p>${inline(item.text)}</p>
${pair}
<p class="vmeta"><span>Default: ${inline(item.default)}</span> ${where(item)}</p>
</article>`
  }
  /** @type {Record<string, string>} */
  const blocks = {}
  for (const stage of Object.keys(stages)) {
    const items = data.variables.filter(item => item.stage === Number(stage))
    blocks[`cards:${stage}`] = `<div class="vcards">\n${items.map(card).join('\n')}\n</div>`
    const rows = items.map(item =>
      `<tr><td><code>${item.name}</code></td><td>${inline(item.default)}</td><td>${inline(item.text)}</td><td>${inline(item.styled)}</td><td>${inline(item.fallback)}</td><td>${inline(item.system)}</td></tr>`)
    blocks[`table:${stage}`] = `<div class="table-scroll" role="region" tabindex="0" aria-label="${stages[/** @type {1} */ (Number(stage))]}">\n<table>\n<thead><tr><th>Variable</th><th>Default</th><th>Used for</th><th>Styled list</th><th>Fallback script</th><th>System list</th></tr></thead>\n<tbody>\n${rows.join('\n')}\n</tbody>\n</table>\n</div>`
  }
  const count = (/** @type {string} */ part) => data.variables.filter(item => part === 'all' || item.part === part).length
  blocks.filter = `<div class="vsearch needs-js"><label for="vsearch">Search the variables</label><input type="search" id="vsearch" placeholder="Try: error, gap, corners, shadow" autocomplete="off" spellcheck="false" aria-controls="vcount"></div>
<div class="vfilter needs-js" role="group" aria-label="Show variables for"><button type="button" class="button primary" data-part="all" aria-pressed="true">All (${count('all')})</button>${Object.entries(parts).map(([key, label]) => `<button type="button" class="button" data-part="${key}" aria-pressed="false">${label} (${count(key)})</button>`).join('')}</div>
<p class="vcount needs-js" id="vcount" role="status"></p>`
  const rows = data.recipes.map(item =>
    `<tr><td>${inline(item.want)}${item.note ? `<br><small>${inline(item.note)}</small>` : ''}</td><td><pre><code>${escapeHtml(item.css)}</code></pre><small>Works in the fallback script: ${item.fallback}</small></td></tr>`)
  blocks.recipes = `<div class="table-scroll" role="region" tabindex="0" aria-label="I want to">\n<table class="recipes">\n<thead><tr><th>I want</th><th>Set</th></tr></thead>\n<tbody>\n${rows.join('\n')}\n</tbody>\n</table>\n</div>`
  /** @param {Variable} item */
  const field = item => {
    const id = `pv-${item.name.slice(2)}`
    const color = item.kind === 'color'
    return `<div class="row vrow"><label for="${id}"><code>${item.name}</code></label><input type="text" id="${id}" data-var="${item.name}" placeholder="${attr(item.default.replace(/`/g, ''))}" autocomplete="off" spellcheck="false">${color ? `<input type="color" data-pick="${item.name}" aria-label="Pick a color for ${item.name}">` : ''}</div>`
  }
  blocks.playground = Object.entries(stages).map(([stage, label]) => {
    const items = data.variables.filter(item => item.stage === Number(stage))
    const groups = Object.entries(parts).map(([key, name]) => ({ name, items: items.filter(item => item.part === key) })).filter(group => group.items.length)
    const body = groups.map(group => `<fieldset class="vgroup"><legend>${group.name}</legend>${group.items.map(field).join('')}</fieldset>`).join('\n')
    return stage === '1'
      ? `<fieldset><legend class="eyebrow">${label} (${items.length})</legend>\n${body}</fieldset>`
      : `<details class="vstage"><summary class="eyebrow">${label} (${items.length})</summary>\n${body}</details>`
  }).join('\n')
  blocks.listboxes = `<ul>\n${data.variables.filter(item => item.listbox).map(item => `<li><code>${item.name}</code></li>`).join('\n')}\n</ul>`
  blocks.anatomy = readFileSync('site/docs/_anatomy.html', 'utf8')
  const names = data.variables.map(item => item.name)
  const code = readFileSync('site/docs/_check-variables.js', 'utf8')
    .replace('__KNOWN__', JSON.stringify(names))
    .replace('__RENAMED__', JSON.stringify(data.renamed))
    .replace('__COLORS__', JSON.stringify(data.variables.filter(item => item.kind === 'color').map(item => item.name)))
    .replace('__LENGTHS__', JSON.stringify(data.variables.filter(item => item.kind === 'length').map(item => item.name)))
  blocks.check = `<pre><code class="language-js">${escapeHtml(snippet(code))}</code></pre>`
  return blocks
}

/** @param {string[]} args */
const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim()

// a shallow clone knows one commit, so every page would show the same, wrong date
let fullHistory = false
try { fullHistory = git(['rev-parse', '--is-shallow-repository']) === 'false' } catch { /* no repository */ }

/** @param {string} file path in site/ */
function lastUpdated(file) {
  if (!fullHistory) return ''
  try {
    // a file that is not committed yet has no history; its own change date stands in
    const iso = git(['log', '-1', '--follow', '--format=%cs', '--', file])
      || statSync(file).mtime.toISOString().slice(0, 10)
    const text = new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
    return ` <span>Last updated <time datetime="${iso}">${text}</time></span>`
  } catch {
    return ''
  }
}

/** @param {string} src @param {string} file @param {string[]} errors @param {string} page @param {Link[]} order @returns {Page} */
function fromMarkdown(src, file, errors, page, order) {
  // readers copy examples, and an option without text is unnamed in native pickers
  if (/<option\b[^>]*>\s*<\/option>/.test(src)) errors.push(`${file}: example with an empty <option>`)
  const tokens = marked.lexer(src)
  const title = /** @type {Tokens.Heading | undefined} */ (tokens.find(t => t.type === 'heading' && t.depth === 1))?.text
  const description = /** @type {Tokens.Paragraph | undefined} */ (tokens.find(t => t.type === 'paragraph'))?.text
  if (!title) errors.push(`${file}: missing # heading`)
  if (!description) errors.push(`${file}: missing first paragraph`)
  // wide tables scroll in a focusable region even without JS, named after the nearest heading
  let label = 'Table'
  /** @type {{ id: string, text: string }[]} */
  const sections = []
  const blocks = tokens.map(token => {
    if (token.type === 'heading') label = plain(token.text)
    if (token.type === 'heading' && token.depth === 2) sections.push({ id: slug(plain(token.text)), text: plain(token.text) })
    if (token.type !== 'table') return token
    const html = `<div class="table-scroll" role="region" tabindex="0" aria-label="${label}">\n${marked.parser([token])}</div>\n`
    return /** @type {Tokens.HTML} */ ({ type: 'html', block: true, pre: false, raw: html, text: html })
  })
  let body = withImageSizes(marked.parser(blocks))
  if (file === variablesFile.replace('.json', '.md')) {
    const blocks = variableBlocks(file, errors)
    body = body.replace(/<!-- variables:([\w:]+) -->/g, (match, key) => blocks[key] ?? (errors.push(`${file}: unknown marker ${match}`), match))
  }
  const hasToc = sections.length >= 3
  if (hasToc) body = body.replace('</p>\n', `</p>\n${toc(sections, 'en')}`)

  const own = page.slice('docs/'.length)
  const up = '../'.repeat(own.split('/').length - 1)
  const index = order.findIndex(link => posix.normalize(link.href) === own)
  /** @param {Link | undefined} link @param {string} rel @param {string} word */
  const pager = (link, rel, word) => link ? `<a href="${posix.normalize(up + link.href)}" rel="${rel}"><span>${word}</span> ${link.text}</a>` : '<span></span>'
  const foot = `<footer class="doc-foot">
<p class="doc-meta"><a href="${repo}/edit/main/${file}">Edit this page on GitHub</a>${lastUpdated(file)}</p>
<nav class="pager" aria-label="Previous and next page">${pager(index > 0 ? order[index - 1] : undefined, 'prev', 'Previous')}${pager(index >= 0 ? order[index + 1] : undefined, 'next', 'Next')}</nav>
</footer>\n`
  return {
    lang: 'en',
    title: `${plain(title ?? '')} – SquirrelSelect`,
    description: plain(description ?? ''),
    head: '',
    main: `<main id="main" class="doc docs${hasToc ? ' has-toc' : ''}">\n${body}${foot}</main>`,
  }
}

/** @param {string} list links relative to docs/ @param {string} page */
function subnav(list, page) {
  if (!list || !page.startsWith('docs/')) return ''
  const own = page.slice('docs/'.length)
  const up = '../'.repeat(own.split('/').length - 1)
  const html = list.replace(/href="([^"]*)"/g, (match, href) => {
    if (/^([a-z]+:|#|\/)/.test(href)) return match
    return `href="${posix.normalize(up + href)}"${posix.normalize(href) === own ? ' aria-current="page"' : ''}`
  })
  return `<nav aria-label="Documentation">\n${html}</nav>`
}

/** @param {string} page */
const pageUrl = page => base + page.replace(/(^|\/)index\.html$/, '$1')

/** @param {string} page @param {Page} parts */
function meta(page, parts) {
  if (page === notFound) return '<meta name="robots" content="noindex">'
  const url = pageUrl(page)
  const languages = ['accessibility.html', 'de/barrierefreiheit.html'].includes(page)
    ? [`<link rel="alternate" hreflang="en" href="${base}accessibility.html">`, `<link rel="alternate" hreflang="de" href="${base}de/barrierefreiheit.html">`]
    : []
  return [
    `<link rel="canonical" href="${url}">`,
    ...languages,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="SquirrelSelect">',
    `<meta property="og:title" content="${parts.ogTitle ?? attr(parts.title.replace(/ – SquirrelSelect$/, ''))}">`,
    `<meta property="og:description" content="${parts.ogDescription ?? attr(parts.description)}">`,
    `<meta property="og:locale" content="${parts.lang === 'de' ? 'de_DE' : 'en_US'}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${base}assets/og-card.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="SquirrelSelect: Keep the select. Change the look. 0 kB JavaScript needed, under 3 kB CSS gzipped, 0 dependencies, 3 engines tested on every change. Next to it, an open select styled in navy and cyan. Made by 3m5.">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n')
}

/** @param {string} nav @param {string} page */
function markCurrent(nav, page) {
  const current = nav.replaceAll(`href="{{root}}${page}"`, `href="{{root}}${page}" aria-current="page"`)
  const section = ['docs/', 'de/'].find(prefix => page.startsWith(prefix))
  if (!section) return current
  // pages below a section, such as docs/theming.html, mark their section
  return current.replace(/<a [^>]*data-section="([^"]+)"[^>]*>/g, (tag, value) =>
    value === section && !tag.includes('aria-current') ? tag.replace('data-section', 'aria-current="true" data-section') : tag)
}

/** @param {string[]} pages */
function sitemap(pages) {
  const urls = pages.filter(page => !notListed.has(page)).sort().map(page => `  <url><loc>${pageUrl(page)}</loc></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

export function buildSite() {
  /** @type {string[]} */
  const errors = []
  const layout = readFileSync('site/_layout.html', 'utf8')
  const list = existsSync(docsNav) ? marked.parse(readFileSync(docsNav, 'utf8'), { async: false }) : ''
  /** @type {Link[]} links in reading order, for previous and next */
  const order = [...list.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(m => ({ href: m[1], text: m[2] })).filter(link => !/^([a-z]+:|\.\.)/.test(link.href))
  rmSync(out, { recursive: true, force: true })
  cpSync('dist', join(out, 'dist'), { recursive: true })
  cpSync(shots, join(out, 'assets/ci'), { recursive: true })
  cpSync(fallbackShots, join(out, 'assets/ci'), { recursive: true })

  /** @type {string[]} */
  const pages = []
  const files = readdirSync('site', { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative('site', join(entry.parentPath, entry.name)))
  for (const file of files.sort()) {
    const src = join('site', file)
    if (basename(file).startsWith('_') || file.startsWith('dist/')) continue
    const page = file.replace(/\.md$/, '.html')
    mkdirSync(dirname(join(out, page)), { recursive: true })
    if (page.endsWith('.html')) pages.push(page)
    if (file.startsWith('examples/') || file.startsWith('assets/') || !/\.(html|md)$/.test(file)) {
      cpSync(src, join(out, file))
      continue
    }
    const text = readFileSync(src, 'utf8')
    const parts = file.endsWith('.md') ? fromMarkdown(text, src, errors, page, order) : fromHtml(text, src, errors)
    if (!parts) continue
    /** @type {Record<string, string>} */
    const values = {
      ...parts,
      root: page === notFound ? new URL(base).pathname : '../'.repeat(page.split('/').length - 1),
      page,
      subnav: subnav(list, page),
      meta: meta(page, parts),
      version: pkg.version,
    }
    const html = layout
      .replace(/<nav\b[\s\S]*?<\/nav>/g, nav => markCurrent(nav, page))
      .replace(/\{\{(\w+)\}\}/g, (match, key) => {
        if (Object.hasOwn(values, key)) return values[key]
        errors.push(`site/_layout.html: unknown placeholder ${match}`)
        return match
      })
    writeFileSync(join(out, page), html)
  }
  writeFileSync(join(out, 'sitemap.xml'), sitemap(pages))
  if (errors.length) throw new Error([...new Set(errors)].join('\n'))
}

if (import.meta.main) {
  try {
    buildSite()
    console.log(`site written to ${out}/`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
