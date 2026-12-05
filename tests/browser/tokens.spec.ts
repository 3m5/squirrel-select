import { test, expect, gotoStates, openPicker, project, isBaseSelect } from './fixtures.ts'
import type { Locator, Page } from '@playwright/test'

const isTouch = () => project().endsWith('-touch')

async function insert(page: Page, html: string) {
  await gotoStates(page)
  await page.locator('#fall-default').evaluate((figure, html) => figure.parentElement!.insertAdjacentHTML('beforeend', `
    <style>#t-tokens .sqs { display: block; inline-size: 16rem; margin-block-end: 1rem }</style>
    <figure class="fall wide" id="t-tokens">${html}</figure>`), html)
}

const resolve = (select: Locator, value: string) => select.evaluate((el, value) => {
  const probe = el.parentElement!.appendChild(Object.assign(document.createElement('div'), { className: 'sqs' }))
  probe.style.color = value
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}, value)

const look = (select: Locator) => select.evaluate(el => {
  const cs = getComputedStyle(el)
  return { border: cs.borderTopColor, ring: cs.boxShadow }
})

// invalid beats open beats hover beats rest; disabled beats everything, the error ring included
test('state order: border and error ring', async ({ page }) => {
  test.skip(isTouch(), 'no hover on touch')
  await insert(page, `
    <select class="sqs" id="t-rest" aria-label="rest"><option>One</option><option>Two</option></select>
    <select class="sqs" id="t-invalid" aria-label="invalid" aria-invalid="true"><option>One</option><option>Two</option></select>
    <select class="sqs" id="t-disabled" aria-label="disabled" aria-invalid="true" disabled><option>One</option></select>`)
  const rest = page.locator('#t-rest'), invalid = page.locator('#t-invalid'), disabled = page.locator('#t-disabled')
  const red = await resolve(invalid, 'var(--_sqs-invalid)')
  const off = await resolve(disabled, 'color-mix(in oklab, var(--_sqs-border) 55%, var(--_sqs-bg))')
  const hover = async (el: Locator, want: { border: string, ring: RegExp }) => {
    await el.hover()
    await expect.poll(() => look(el).then(l => l.border)).toBe(want.border)
    expect((await look(el)).ring).toMatch(want.ring)
    await page.mouse.move(0, 0)
  }

  expect(await look(rest)).toEqual({ border: await resolve(rest, 'var(--_sqs-border)'), ring: 'none' })
  expect((await look(invalid)).border).toBe(red)
  expect((await look(invalid)).ring).toContain(red)
  expect(await look(disabled)).toEqual({ border: off, ring: 'none' })

  await hover(rest, { border: await resolve(rest, 'var(--_sqs-border-hover)'), ring: /^none$/ })
  await hover(invalid, { border: red, ring: new RegExp(red.replace(/[()]/g, '\\$&')) })
  await hover(disabled, { border: off, ring: /^none$/ })

  if (!isBaseSelect()) return
  await openPicker(page, rest)
  await expect.poll(() => look(rest).then(l => l.border)).toBe(await resolve(rest, 'var(--_sqs-accent)'))
  await rest.hover()
  await expect.poll(() => look(rest).then(l => l.border)).toBe(await resolve(rest, 'var(--_sqs-accent)'))
  await page.keyboard.press('Escape')
  await openPicker(page, invalid)
  await expect.poll(() => look(invalid).then(l => l.border)).toBe(red)
  await page.keyboard.press('Escape')
})
