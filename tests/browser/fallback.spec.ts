import AxeBuilder from '@axe-core/playwright'
import { type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { test, expect, project } from './fixtures.ts'

const skinned = () => project() === 'firefox'
const list = (page: Page) => page.locator('.sqs-fb-list')

async function visit(page: Page) {
  await page.goto('examples/fallback.html')
  await page.evaluate(() => document.fonts.ready)
}

// a page of its own for one case, with the stylesheet and the loader
async function serve(page: Page, body: string, css = '') {
  await page.route('**/served.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="en"><title>Case</title><link rel="stylesheet" href="../dist/squirrel-select.css">
      <script type="module" src="../dist/fallback.js"></script><style>${css}</style><body>${body}`,
  }))
  await page.goto('examples/served.html')
}

const options = (...names: string[]) => names.map(n => `<option>${n}</option>`).join('')
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!

// the skin loads after the page, so wait until it reacts to a click
async function openSkin(page: Page, id: string) {
  await expect(async () => {
    await page.mouse.click(1, 1)
    await page.locator(id).click()
    await expect(list(page)).toBeVisible({ timeout: 500 })
  }).toPass()
}

test('the loader runs without a DOM and in a test DOM without CSS', async () => {
  test.skip(project() !== 'chromium', 'runs in Node')
  await import(pathToFileURL('dist/fallback.js').href)
  // jsdom has a document but no CSS object
  const url = pathToFileURL('dist/fallback.js').href
  execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.document = {}; await import(${JSON.stringify(url)})`])
})

// the skin copies these values by listing the computed style; Safari 26 uses the same engine as WebKit here
test('computed styles list the private values of the core', async ({ page }) => {
  test.skip(!['chromium', 'firefox', 'webkit'].includes(project()), 'desktop engines')
  await visit(page)
  const listed = await page.locator('#f-fruit').evaluate(el => [...getComputedStyle(el)].filter(n => n.startsWith('--_sqs-')).length)
  expect(listed).toBeGreaterThan(20)
})

// Chromium draws the list from picker.css, Firefox from the skin; one expectation for both keeps them in step.
// WebKit spaces option groups its own way, so it is not part of this.
// [x from field start, y from field bottom, width, height] of every option
const layout = {
  '#f-country': [[5, 9, 304.5, 32], [5, 60.5, 304.5, 32], [5, 92.5, 304.5, 32], [5, 124.5, 304.5, 32], [5, 180.5, 304.5, 32], [5, 212.5, 304.5, 32]],
  '#f-rich': [[5, 9, 304.5, 32], [5, 41, 304.5, 32]],
  '#f-themed': [[4.5, 8, 305.5, 28], [4.5, 36, 305.5, 28]],
}

test('the skin lays out the list like the built-in one', async ({ page }) => {
  test.skip(!['chromium', 'firefox'].includes(project()), 'Chromium and the skin in Firefox')
  await visit(page)
  const found: Record<string, number[][]> = {}
  for (const id of Object.keys(layout)) {
    await expect(async () => {
      await page.mouse.click(1, 1)
      await page.locator(id).click()
      if (skinned()) await expect(list(page)).toBeVisible({ timeout: 500 })
      else await expect.poll(() => page.locator(id).evaluate(el => el.matches(':open')), { timeout: 500 }).toBe(true)
    }).toPass()
    await page.mouse.move(0, 0)
    const items = skinned() ? list(page).locator('.sqs-fb-option') : page.locator(`${id} option`)
    found[id] = await page.locator(id).evaluate((field, rects) => {
      const f = field.getBoundingClientRect()
      return rects.map(r => [r.x - f.x, r.y - f.bottom, r.width, r.height].map(n => Math.round(n * 2) / 2))
    }, await items.evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON())))
  }
  expect(found).toEqual(layout)
})

// the same in both ways once a page sets the list variables: set off, strong selection, no checkmark with a wider list
const cases: Record<string, string> = {
  'set-off': '--sqs-list-offset: .5em; --sqs-list-radius: .75em; --sqs-list-padding: .5em; --sqs-list-border-width: 1px 1px 3px; --sqs-option-height: 1.5em; --sqs-option-padding-block: .25em; --sqs-option-padding-inline: 1em',
  'strong': '--sqs-option-bg-selected: #2754c5; --sqs-option-text-selected: #fff; --sqs-checkmark-color: #fff; --sqs-list-padding: 0px; --sqs-option-radius: 0px; --sqs-option-height: 2.5em; --sqs-list-border-color: #2754c5',
  'plain': '--sqs-checkmark-size: 0px; --sqs-list-min-width: 22em; --sqs-list-max-width: 22em; --sqs-option-padding-block: .5em; --sqs-option-text: #3a3f45; --sqs-placeholder-text: #8a5a00; --sqs-text-disabled: #9aa0a6; --sqs-list-bg: #f6f7f9',
}
// the strong selection on the placeholder, the first choice of most forms
cases['strong-empty'] = cases.strong
const cities = '<option value="">Choose a city</option><option>Berlin</option><option selected>Dresden</option><option>Hamburg</option><option disabled>Köln (full)</option><option>München</option>'
const clear = 'rgba(0, 0, 0, 0)'
const accent = 'rgb(39, 84, 197)'
// the six cities: placeholder, Berlin, Dresden (selected), Hamburg, Köln (disabled), München
const city = (x: number, y: number, width: number, height: number, text: number, mark: string, radius: string, ...colors: string[][]) =>
  colors.map((c, i) => [x, y + i * height, width, height, text, ...c, mark, radius])
const shadow = 'rgba(20, 28, 38, 0.18) 0px 8px 24px -4px'
const plainText = (selected: string[], placeholder = 'rgb(89, 99, 112)', text = 'rgb(28, 32, 36)', disabled = 'rgb(89, 99, 112)') =>
  [[placeholder, clear], [text, clear], selected, [text, clear], [disabled, clear], [text, clear]]
// list: background, border color, border width, padding, radius, shadow
const variables = {
  'set-off list': ['rgb(255, 255, 255)', 'rgb(125, 134, 145)', '1px 1px 3px', '8px', '12px', shadow],
  'set-off': city(9, 17, 238, 28, 47, accent, '4px', ...plainText(['rgb(28, 32, 36)', 'oklab(0.928 -0.003 -0.026)'])),
  'strong list': ['rgb(255, 255, 255)', accent, '1px', '0px', '6px', shadow],
  'strong': city(1, 5, 254, 40, 31, 'rgb(255, 255, 255)', '0px', ...plainText(['rgb(255, 255, 255)', accent])),
  'strong-empty list': ['rgb(255, 255, 255)', accent, '1px', '0px', '6px', shadow],
  'strong-empty': city(1, 5, 254, 40, 31, 'rgb(255, 255, 255)', '0px', ['rgb(255, 255, 255)', accent], ['rgb(28, 32, 36)', clear], ['rgb(28, 32, 36)', clear],
    ['rgb(28, 32, 36)', clear], ['rgb(89, 99, 112)', clear], ['rgb(28, 32, 36)', clear]),
  'plain list': ['rgb(246, 247, 249)', 'rgb(125, 134, 145)', '1px', '4px', '6px', shadow],
  'plain': city(5, 9, 342, 36, 13, accent, '2px', ...plainText(['rgb(58, 63, 69)', 'oklab(0.907 -0.003 -0.028)'], 'rgb(138, 90, 0)', 'rgb(58, 63, 69)', 'rgb(154, 160, 166)')),
}

test('the skin follows the list variables like the built-in list', async ({ page }) => {
  test.skip(!['chromium', 'firefox'].includes(project()), 'Chromium and the skin in Firefox')
  await serve(page, Object.entries(cases).map(([id, style]) => `<p><select class="sqs" id="${id}" aria-label="City" style="${style}">${id === 'strong-empty' ? cities.replace(' selected>', '>').replace('value="">', 'value="" selected>') : cities}</select></p>`).join(''),
    'body { font: 16px/1.5 sans-serif; } .sqs { inline-size: 16rem; } p { margin: 0 0 24rem; }')
  const found: Record<string, unknown> = {}
  for (const id of Object.keys(cases)) {
    await page.locator(`#${id}`).evaluate(el => scrollTo(0, el.getBoundingClientRect().top + scrollY - 40))
    await expect(async () => {
      await page.mouse.click(1, 1)
      await page.locator(`#${id}`).click()
      if (skinned()) await expect(list(page)).toBeVisible({ timeout: 500 })
      else await expect.poll(() => page.locator(`#${id}`).evaluate(el => el.matches(':open')), { timeout: 500 }).toBe(true)
    }).toPass()
    await page.mouse.move(0, 0)
    const items = skinned() ? list(page).locator('.sqs-fb-option') : page.locator(`#${id} option`)
    const field = await box(page, `#${id}`)
    // [x from field start, y from field bottom, width, height, x of the text], color, background
    found[`${id} list`] = await (skinned() ? list(page) : page.locator(`#${id}`)).evaluate((el, skin) => {
      const s = getComputedStyle(el, skin ? null : '::picker(select)')
      return [s.backgroundColor, s.borderTopColor, s.borderWidth, s.padding, s.borderRadius, s.boxShadow]
    }, skinned())
    found[id] = (await items.evaluateAll((els, skin) => els.map(e => {
      const range = document.createRange()
      range.selectNodeContents([...e.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!)
      const s = getComputedStyle(e)
      const mark = getComputedStyle(e, skin ? '::before' : '::checkmark').backgroundColor
      // engines mix colors with tiny differences in the last digits
      const colors = [s.color, s.backgroundColor, mark, s.borderTopLeftRadius].map(c => c.replace(/-?\d*\.\d+/g, n => String(Math.round(Number(n) * 1000) / 1000)))
      return { rect: e.getBoundingClientRect().toJSON(), text: range.getBoundingClientRect().x, colors }
    }), skinned())).map(({ rect, text, colors }) => [
      ...[rect.x - field.x, rect.y - field.y - field.height, rect.width, rect.height, text - field.x].map(n => Math.round(n * 2) / 2),
      ...colors,
    ])
  }
  expect(found).toEqual(variables)
})

// [x from field start, y from field bottom, width, height] of every option and line, then the color of each line, which follows the list border
test('the skin draws separators like the built-in list', async ({ page }) => {
  test.skip(!['chromium', 'firefox'].includes(project()), 'Chromium and the skin in Firefox')
  await serve(page, `<select class="sqs" id="s" aria-label="Color" style="--sqs-list-border-color: rgb(200, 0, 0)"><optgroup label="Tree"><option>Red</option><option selected>Grey</option></optgroup>
    <hr><option>Flying</option><optgroup label="Sea"><option>Blue</option></optgroup><hr><option>Other</option></select>`,
  'body { font: 16px/1.5 sans-serif; } .sqs { inline-size: 16rem; }')
  await expect(async () => {
    await page.mouse.click(1, 1)
    await page.locator('#s').click()
    if (skinned()) await expect(list(page)).toBeVisible({ timeout: 500 })
    else await expect.poll(() => page.locator('#s').evaluate(el => el.matches(':open')), { timeout: 500 }).toBe(true)
  }).toPass()
  const field = await box(page, '#s')
  const rows = skinned() ? list(page).locator('.sqs-fb-option, .sqs-fb-separator') : page.locator('#s option, #s hr')
  const found = (await rows.evaluateAll(els => els.map(e => ({
    rect: e.getBoundingClientRect().toJSON(),
    // engines mix colors with tiny differences in the last digits
    line: e.matches('hr, .sqs-fb-separator') ? getComputedStyle(e).borderTopColor.replace(/-?\d*\.\d+/g, n => String(Math.round(Number(n) * 1000) / 1000)) : '',
  }))))
    .map(({ rect, line }) => [...[rect.x - field.x, rect.y - field.y - field.height, rect.width, rect.height].map(n => Math.round(n * 2) / 2), line])
  const line = 'oklab(0.523 0.187 0.105 / 0.4)'
  expect(found).toEqual([
    [5, 28.5, 246, 32, ''], [5, 60.5, 246, 32, ''], [5, 96.5, 246, 1, line], [5, 97.5, 246, 32, ''],
    [5, 149, 246, 32, ''], [5, 185, 246, 1, line], [5, 186, 246, 32, ''],
  ])
})

test.describe('browsers with base-select', () => {
  test.skip(() => !['chromium', 'webkit'].includes(project()), 'desktop engines with base-select')

  test('load the loader only and keep their own list', async ({ page }) => {
    const scripts: string[] = []
    page.on('request', r => { if (r.url().includes('/dist/') && r.url().endsWith('.js')) scripts.push(r.url().split('/').pop()!) })
    await visit(page)
    await page.locator('#f-fruit').click()
    await expect.poll(() => page.locator('#f-fruit').evaluate(el => el.matches(':open'))).toBe(true)
    await expect(list(page)).toHaveCount(0)
    expect(scripts).toEqual(['fallback.js'])
  })
})

test.describe('fallback in Firefox', () => {
  test.skip(() => !skinned(), 'the browser without base-select')

  test('a mouse click shows a named listbox and keeps focus on the select', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-country')
    await expect(page.locator('#f-country')).toBeFocused()
    await expect(page.locator('#f-country')).toHaveAttribute('data-sqs-open', '')
    await expect(page.getByRole('listbox', { name: 'Country' })).toMatchAriaSnapshot(`
      - listbox "Country":
        - option "Choose a country" [selected]
        - group "Europe":
          - option "Germany"
          - option "Austria" [disabled]
          - option "Switzerland"
        - group "Elsewhere":
          - option "Canada" [disabled]
        - option "Other"
    `)
    await expect(list(page).locator('[tabindex]')).toHaveCount(0)
  })

  test('picking an option sets the value and fires input and change once', async ({ page }) => {
    await visit(page)
    await page.locator('#f-fruit').evaluate(el => {
      (window as any).events = []
      for (const type of ['input', 'change']) el.addEventListener(type, () => (window as any).events.push(type))
    })
    await openSkin(page, '#f-fruit')
    await page.getByRole('listbox', { name: 'Fruit' }).getByRole('option', { name: 'Cherry' }).click()
    await expect(list(page)).toHaveCount(0)
    await expect(page.locator('#f-fruit')).toHaveValue('Cherry')
    await expect(page.locator('#f-fruit')).toBeFocused()
    await expect(page.locator('#f-fruit')).not.toHaveAttribute('data-sqs-open')
    expect(await page.evaluate(() => (window as any).events)).toEqual(['input', 'change'])
  })

  test('a disabled option does nothing', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-country')
    await list(page).getByRole('option', { name: 'Austria' }).click({ force: true })
    await expect(list(page)).toBeVisible()
    await expect(page.locator('#f-country')).toHaveValue('')
  })

  test('only a mouse opens it', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-fruit')
    await page.mouse.click(1, 1)
    // assistive technology sends a mousedown without a pointerdown before it
    await page.locator('#f-fruit').dispatchEvent('mousedown', { button: 0 })
    await expect(list(page)).toHaveCount(0)
    // a finger or pen sends a pointerdown of its own type first
    await page.locator('#f-fruit').dispatchEvent('pointerdown', { pointerType: 'touch', button: 0 })
    await page.locator('#f-fruit').dispatchEvent('mousedown', { button: 0 })
    await expect(list(page)).toHaveCount(0)
    await page.locator('#f-fruit').click({ button: 'right' })
    await expect(list(page)).toHaveCount(0)
  })

  test('selects it does not own stay native', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-fruit')
    for (const id of ['#f-plain', '#f-multiple', '#f-search']) {
      await page.locator(id).click()
      await expect(list(page), id).toHaveCount(0)
    }
    await page.locator('#f-disabled').click({ force: true })
    await expect(list(page)).toHaveCount(0)
  })

  test('keys close it and go to the select', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLSelectElement.prototype.showPicker = function () { (window as any).pickers = ((window as any).pickers ?? 0) + 1 }
    })
    await visit(page)
    await openSkin(page, '#f-fruit')
    for (const key of ['Shift', 'Control', 'Alt']) await page.keyboard.press(key)
    await expect(list(page), 'a modifier alone keeps it open').toBeVisible()
    await openSkin(page, '#f-fruit')
    await page.keyboard.press('Escape')
    await expect(list(page)).toHaveCount(0)
    await openSkin(page, '#f-fruit')
    await page.keyboard.press('c')
    await expect(list(page)).toHaveCount(0)
    await expect(page.locator('#f-fruit')).toHaveValue('Cherry')
    await openSkin(page, '#f-fruit')
    // the native picker opens instead; the value stays until a choice there
    await page.keyboard.press('ArrowDown')
    await expect(list(page)).toHaveCount(0)
    await expect(page.locator('#f-fruit')).toHaveValue('Cherry')
    expect(await page.evaluate(() => (window as any).pickers)).toBe(1)
  })

  test('without showPicker on the select, keys go on to the browser', async ({ page }) => {
    await page.addInitScript(() => {
      delete (HTMLSelectElement.prototype as any).showPicker
      addEventListener('keydown', e => { (window as any).prevented = e.defaultPrevented })
    })
    await visit(page)
    await openSkin(page, '#f-fruit')
    await page.keyboard.press('ArrowDown')
    await expect(list(page)).toHaveCount(0)
    expect(await page.evaluate(() => (window as any).prevented)).toBe(false)
  })

  test('closes on a click outside, a second click and focus loss', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-fruit')
    await page.locator('h1').click()
    await expect(list(page)).toHaveCount(0)
    await openSkin(page, '#f-fruit')
    await page.locator('#f-fruit').click()
    await expect(list(page)).toHaveCount(0)
    await openSkin(page, '#f-fruit')
    await page.locator('#f-fruit').evaluate(el => el.blur())
    await expect(list(page)).toHaveCount(0)
  })

  test('keeps the page layout as it is', async ({ page }) => {
    await serve(page, `<form style="display: grid; grid-template-columns: 8em 1fr; gap: 8px">
      <label for="a">First</label><select class="sqs" id="a">${options('Apple', 'Banana')}</select>
      <label for="b" id="next">Second</label><select class="sqs" id="b">${options('Cherry')}</select></form>
      <div style="display: flex; gap: 24px"><select class="sqs" id="c" aria-label="Third">${options('Date')}</select><button id="go">Go</button></div>`)
    const before = [await box(page, '#next'), await box(page, '#go')]
    await openSkin(page, '#a')
    expect([await box(page, '#next'), await box(page, '#go')]).toEqual(before)
    await openSkin(page, '#c')
    expect(await box(page, '#go')).toEqual(before[1])
  })

  test('an open list gives the field the open border, but an error stays red', async ({ page }) => {
    await serve(page, `<label for="s">Fruit</label> <select class="sqs" id="s" aria-invalid="true">${options('Apple', 'Banana')}</select>
      <label for="t">Other</label> <select class="sqs" id="t" style="--sqs-border-color-open: rgb(0, 128, 0)">${options('Cherry')}</select>`)
    // read the border after its transition
    const border = (id: string) => page.locator(id).evaluate(async el => {
      await Promise.all(el.getAnimations().map(a => a.finished))
      return getComputedStyle(el).borderTopColor
    })
    const red = await border('#s')
    await openSkin(page, '#s')
    expect(await border('#s')).toBe(red)
    await openSkin(page, '#t')
    expect(await border('#t')).toBe('rgb(0, 128, 0)')
  })

  test('separators take the color of the list border', async ({ page }) => {
    await serve(page, `<select class="sqs" id="s" aria-label="Color" style="--sqs-list-border-color: rgb(200, 0, 0)">
      <optgroup label="Tree"><option>Red</option></optgroup><optgroup label="Sea"><option>Blue</option></optgroup><hr><option>Other</option></select>
      <p id="probe" style="border-top: 1px solid color-mix(in oklab, rgb(200, 0, 0) 40%, transparent)"></p>`)
    await openSkin(page, '#s')
    const expected = await page.locator('#probe').evaluate(el => getComputedStyle(el).borderTopColor)
    const lines = await list(page).locator('[role="group"] + [role="group"], .sqs-fb-separator').evaluateAll(els => els.map(e => getComputedStyle(e).borderTopColor))
    expect(lines).toEqual([expected, expected])
    await expect(list(page).locator('.sqs-fb-separator')).toHaveAttribute('aria-hidden', 'true')
  })

  test('follows a theme switch on the root and of the system while it is open', async ({ page }) => {
    await serve(page, `<select class="sqs" id="s" aria-label="Fruit">${options('Apple', 'Banana')}</select>`,
      '.dark { color-scheme: dark; } @media (prefers-color-scheme: dark) { .sqs { --sqs-list-border-color: rgb(1, 2, 3); } }')
    await openSkin(page, '#s')
    const look = () => list(page).evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).borderTopColor])
    expect((await look())[0]).toBe('rgb(255, 255, 255)')
    await page.locator('html').evaluate(el => el.classList.add('dark'))
    await expect.poll(async () => (await look())[0]).toBe('rgb(37, 43, 50)')
    // a value the page sets for the dark system theme is a copy, so only the listener brings it over
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(async () => (await look())[1]).toBe('rgb(1, 2, 3)')
    await expect(list(page)).toBeVisible()
  })

  test('closes when the options change, the select leaves or the form resets', async ({ page }) => {
    await serve(page, `<form><label for="s">Fruit</label> <select class="sqs" id="s">${options('Apple', 'Banana', 'Cherry')}</select></form>`)
    await openSkin(page, '#s')
    await page.locator('#s').evaluate(el => { el.innerHTML = '<option>Cherry</option><option>Apple</option><option>Banana</option>' })
    await expect(list(page)).toHaveCount(0)
    await expect(page.locator('#s')).toHaveValue('Cherry')
    await openSkin(page, '#s')
    await page.locator('#s').evaluate((el: HTMLSelectElement) => { el.options[2].text = 'Blueberry' })
    await expect(list(page)).toHaveCount(0)
    await openSkin(page, '#s')
    await page.locator('form').evaluate((el: HTMLFormElement) => el.reset())
    await expect(list(page)).toHaveCount(0)
    await openSkin(page, '#s')
    await page.locator('#s').evaluate(el => el.remove())
    await expect(list(page)).toHaveCount(0)
  })

  test('a press on the field dragged onto an option picks it', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-fruit')
    await page.keyboard.press('Escape')
    const field = await box(page, '#f-fruit')
    await page.mouse.move(field.x + 20, field.y + field.height / 2)
    await page.mouse.down()
    const option = (await list(page).getByRole('option', { name: 'Date' }).boundingBox())!
    await page.mouse.move(option.x + 20, option.y + option.height / 2, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('#f-fruit')).toHaveValue('Date')
    await expect(list(page)).toHaveCount(0)
  })

  test('a name the page gives the select as an anchor stays', async ({ page }) => {
    await serve(page, `<label for="s">Fruit</label> <select class="sqs" id="s">${options('Apple', 'Banana')}</select>`, '#s { anchor-name: --tip; }')
    await openSkin(page, '#s')
    expect(await page.locator('#s').evaluate(el => getComputedStyle(el).getPropertyValue('anchor-name'))).toMatch(/^--tip, --sqs-fb-/)
    await page.keyboard.press('Escape')
    expect(await page.locator('#s').evaluate(el => [getComputedStyle(el).getPropertyValue('anchor-name'), el.hasAttribute('style')])).toEqual(['--tip', false])
  })

  test('stays inside a short window', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 480 })
    await serve(page, `<select class="sqs" id="s" aria-label="Many" style="position: absolute; top: 200px; left: 20px">
      ${options(...Array.from({ length: 40 }, (_, i) => `Option ${i + 1}`))}</select>`)
    await openSkin(page, '#s')
    // the list now covers the field, so the release of the opening click lands on it and must not pick
    await expect(page.locator('#s')).toHaveValue('Option 1')
    const { y, height } = await box(page, '.sqs-fb-list')
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y + height).toBeLessThanOrEqual(480)
  })

  test('takes the text styles of the select', async ({ page }) => {
    await serve(page, `<label for="s">Fruit</label> <select class="sqs" id="s">${options('Apple', 'Banana')}</select>`,
      '.sqs { letter-spacing: .1em; text-transform: uppercase; font-style: italic; font-variant-caps: small-caps; }')
    await openSkin(page, '#s')
    const style = await list(page).getByRole('option', { name: 'Apple' }).evaluate(el => {
      const s = getComputedStyle(el)
      return [s.letterSpacing, s.textTransform, s.fontStyle, s.fontVariantCaps]
    })
    expect(style).toEqual(['1.6px', 'uppercase', 'italic', 'small-caps'])
  })

  test('names and options read like the native ones', async ({ page }) => {
    await serve(page, `<label for="s">Visible label</label> <select class="sqs" id="s" aria-label="Override name">
        <option label="Short">A much longer text</option><option><span id="dup">Marked</span></option><option lang="de" dir="rtl">Apfel</option></select>
      <select class="sqs" id="t" title="Titled">${options('One')}</select>`)
    await openSkin(page, '#s')
    const listbox = page.getByRole('listbox', { name: 'Override name' })
    await expect(listbox.getByRole('option', { name: 'Short' })).toHaveCount(1)
    await expect(page.locator('[id="dup"]')).toHaveCount(1)
    await expect(listbox.getByRole('option', { name: 'Apfel' })).toHaveAttribute('lang', 'de')
    await expect(listbox.getByRole('option', { name: 'Apfel' })).toHaveAttribute('dir', 'rtl')
    await openSkin(page, '#t')
    await expect(page.getByRole('listbox', { name: 'Titled' })).toHaveCount(1)
  })

  // known limit: Firefox counts only real input as a user change, so the error state waits for the next submit
  test('a choice in the list does not set user-invalid', async ({ page }) => {
    await serve(page, `<form><label for="s">Fruit</label> <select class="sqs" id="s" required><option value="">Pick one</option>${options('Apple')}</select></form>`)
    for (const name of ['Apple', 'Pick one']) {
      await openSkin(page, '#s')
      await list(page).getByRole('option', { name }).click()
    }
    expect(await page.locator('#s').evaluate(el => el.matches(':user-invalid'))).toBe(false)
  })

  test('the wheel scrolls the list, scrolling the page closes it', async ({ page }) => {
    await visit(page)
    await page.locator('#f-long').scrollIntoViewIfNeeded()
    await openSkin(page, '#f-long')
    const box = (await list(page).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 200)
    await expect.poll(() => list(page).evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await expect(list(page)).toBeVisible()
    await page.mouse.move(5, 5)
    await page.evaluate(() => window.scrollBy(0, -100))
    await expect(list(page)).toHaveCount(0)
  })

  test('flips above the field near the end of the window', async ({ page }) => {
    await visit(page)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await openSkin(page, '#f-long')
    const field = (await page.locator('#f-long').boundingBox())!
    const box = (await list(page).boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(field.y)
  })

  test('is not clipped by overflow and opens over a modal dialog', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-clip')
    const clip = (await page.locator('.clip').boundingBox())!
    const box = (await list(page).boundingBox())!
    expect(box.y + box.height).toBeGreaterThan(clip.y + clip.height)
    await expect(list(page).getByRole('option', { name: 'Three' })).toBeVisible()
    await page.mouse.click(1, 1)
    await page.locator('#f-dialog').evaluate((el: HTMLDialogElement) => el.showModal())
    await openSkin(page, '#f-in-dialog')
    await list(page).getByRole('option', { name: 'Modal' }).click()
    await expect(page.locator('#f-in-dialog')).toHaveValue('Modal')
    await openSkin(page, '#f-in-dialog')
    await page.keyboard.press('Escape')
    await expect(list(page)).toHaveCount(0)
    await expect(page.locator('#f-dialog')).toHaveJSProperty('open', true)
  })

  test('variables set on the select reach the list', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-themed')
    const style = await list(page).evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, size: getComputedStyle(el).fontSize }))
    expect(style).toEqual({ bg: 'rgb(255, 245, 250)', size: '14px' })
  })

  test('follows the writing direction and copies icons and hints', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-rtl')
    const field = (await page.locator('#f-rtl').boundingBox())!
    const box = (await list(page).boundingBox())!
    expect(Math.abs(box.x + box.width - (field.x + field.width))).toBeLessThan(1)
    await openSkin(page, '#f-rich')
    await expect(list(page).locator('.sqs-icon')).toHaveCount(2)
    await expect(list(page).getByRole('option', { name: 'Germany EUR' })).toHaveAttribute('aria-selected', 'true')
  })

  test('no accessibility violations while open', async ({ page }) => {
    await visit(page)
    await openSkin(page, '#f-country')
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .exclude('.sqs > button')
      .analyze()
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)).toEqual([])
  })

  test('works under a strict content security policy', async ({ page }) => {
    const problems: string[] = []
    page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
    await page.route('**/csp.html', route => route.fulfill({
      contentType: 'text/html',
      headers: { 'content-security-policy': 'default-src \'self\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:' },
      body: '<!doctype html><html lang="en"><title>CSP</title><link rel="stylesheet" href="../dist/squirrel-select.css">' +
        '<script type="module" src="../dist/fallback.js"></script><label for="s">Fruit</label> <select class="sqs" id="s"><option>Apple</option><option>Pear</option></select>',
    }))
    await page.goto('examples/csp.html')
    await openSkin(page, '#s')
    await list(page).getByRole('option', { name: 'Pear' }).click()
    await expect(page.locator('#s')).toHaveValue('Pear')
    expect(problems).toEqual([])
  })

  test('without the stylesheet it leaves the select alone and warns', async ({ page }) => {
    const warnings: string[] = []
    page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()) })
    await page.route('**/bare.html', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>Bare</title><script type="module" src="../dist/fallback.js"></script>' +
        '<style>.sqs { appearance: none }</style><label for="s">Fruit</label> <select class="sqs" id="s"><option>Apple</option></select>',
    }))
    await page.goto('examples/bare.html')
    await expect.poll(async () => {
      await page.mouse.click(1, 1)
      await page.locator('#s').click()
      return warnings.length
    }).toBeGreaterThan(0)
    await expect(list(page)).toHaveCount(0)
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`looks like the open list in ${scheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await visit(page)
      for (const id of ['#f-country', '#f-rich']) {
        await openSkin(page, id)
        await page.mouse.move(0, 0)
        const field = (await page.locator(id).boundingBox())!
        const box = (await list(page).boundingBox())!
        const clip = { x: field.x - 16, y: field.y - 16, width: Math.max(field.width, box.width) + 32, height: box.y + box.height - field.y + 32 }
        await expect(page).toHaveScreenshot(`fallback-${id.slice(3)}-${scheme}.png`, { clip })
      }
    })
  }

  test('every value the list reads is set on the select', async ({ page }) => {
    const names = [...new Set(readFileSync('src/addon/list.css', 'utf8').match(/--_sqs-[a-z0-9-]+/g))].sort()
    expect(names.length).toBeGreaterThan(10)
    await visit(page)
    const missing = await page.locator('#f-fruit').evaluate((el, names) => {
      const style = getComputedStyle(el)
      return names.filter(n => !style.getPropertyValue(n).trim())
    }, names)
    expect(missing).toEqual([])
  })
})

test.describe('fallback in Firefox, touch', () => {
  test.skip(() => !skinned(), 'the browser without base-select')
  test.use({ hasTouch: true })

  test('a tap keeps the native list', async ({ page }) => {
    await visit(page)
    await page.locator('#f-fruit').tap()
    await expect(page.locator('#f-fruit')).toBeFocused()
    await expect(list(page)).toHaveCount(0)
  })

  // a laptop with a touch screen: the main pointer is a mouse, so the skin loads, but a finger must not open it
  test('a tap on a laptop touch screen keeps the native list', async ({ page }) => {
    await page.addInitScript(() => {
      const media = window.matchMedia.bind(window)
      window.matchMedia = query => media(query === '(hover: hover) and (pointer: fine)' ? 'all' : query)
    })
    const skin = page.waitForResponse(r => r.url().endsWith('/fallback-skin.js'))
    await visit(page)
    await skin
    await page.locator('#f-fruit').tap()
    await expect(page.locator('#f-fruit')).toBeFocused()
    await expect(list(page)).toHaveCount(0)
    await page.locator('#f-fruit').click()
    await expect(list(page)).toBeVisible()
  })
})
