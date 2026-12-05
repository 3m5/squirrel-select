import AxeBuilder from '@axe-core/playwright'
import { type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { test, expect, project } from './fixtures.ts'

const skinned = () => project() === 'firefox'
const list = (page: Page) => page.locator('.sqs-fb-list')

async function visit(page: Page) {
  await page.goto('examples/fallback.html')
  await page.evaluate(() => document.fonts.ready)
}

// the skin loads after the page, so wait until it reacts to a click
async function openSkin(page: Page, id: string) {
  await expect(async () => {
    await page.mouse.click(1, 1)
    await page.locator(id).click()
    await expect(list(page)).toBeVisible({ timeout: 500 })
  }).toPass()
}

test('the loader runs without a DOM', async () => {
  test.skip(project() !== 'chromium', 'runs in Node')
  await import(pathToFileURL('dist/fallback.js').href)
})

// the skin copies these values by listing the computed style; Safari 26 uses the same engine as WebKit here
test('computed styles list the private values of the core', async ({ page }) => {
  test.skip(!['chromium', 'firefox', 'webkit'].includes(project()), 'desktop engines')
  await visit(page)
  const listed = await page.locator('#f-fruit').evaluate(el => [...getComputedStyle(el)].filter(n => n.startsWith('--_sqs-')).length)
  expect(listed).toBeGreaterThan(20)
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
    await visit(page)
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
    await page.keyboard.press('Tab')
    await expect(list(page)).toHaveCount(0)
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
