import { test, expect, gotoStates, openPicker, project, isBaseSelect } from './fixtures.ts'
import type { Locator, Page } from '@playwright/test'

// every public variable and the private value it feeds; add-on scripts copy the private values from the select,
// so a private name never changes its meaning, it only gets added or removed together with its public one
const twins: Record<string, string> = {
  'text': 'text', 'muted': 'muted', 'accent': 'accent', 'invalid': 'invalid', 'border-color': 'border-color', 'bg': 'bg',
  'placeholder-text': 'placeholder', 'border-color-hover': 'border-color-hover', 'border-color-open': 'border-color-open',
  'text-disabled': 'text-disabled', 'bg-disabled': 'bg-disabled', 'border-color-disabled': 'border-color-disabled',
  'invalid-ring': 'invalid-ring', 'font-size': 'font-size', 'radius': 'radius', 'border-width': 'border-width',
  'height': 'height', 'padding-block': 'pad-block', 'padding-inline': 'pad-inline', 'gap': 'gap',
  'focus-ring': 'focus-ring', 'focus-offset': 'focus-offset',
  'arrow-color': 'arrow', 'arrow-width': 'chev', 'arrow-height': 'arrow-h', 'arrow-inset': 'arrow-inset',
  'arrow-image': 'chevron', 'arrow-image-open': 'chevron-open',
  'list-bg': 'list-bg', 'list-border-color': 'list-border-color', 'list-border-width': 'list-border-width', 'list-radius': 'list-radius',
  'list-padding': 'list-padding', 'list-offset': 'list-offset', 'list-min-width': 'list-min-width',
  'list-max-width': 'list-max-width', 'list-max-height': 'list-max-height', 'list-shadow': 'list-shadow',
  'option-text': 'option-text', 'option-text-selected': 'option-text-selected', 'option-bg-hover': 'option-bg-hover',
  'option-bg-selected': 'option-bg-selected', 'option-padding-block': 'option-pad-block',
  'option-padding-inline': 'option-pad-inline', 'option-height': 'option-height', 'option-radius': 'option-radius',
  'checkmark-color': 'checkmark-color', 'checkmark-size': 'checkmark-size',
}

// derived values the open list reads besides the twins
const listOnly = ['option-bg-selected-hover', 'checkmark-image']

const isTouch = () => project().endsWith('-touch')

async function insert(page: Page, html: string) {
  await gotoStates(page)
  await page.locator('#fall-default').evaluate((figure, html) => figure.parentElement!.insertAdjacentHTML('beforeend', `
    <style>#t-tokens .sqs { display: block; inline-size: 16rem; margin-block-end: 1rem }</style>
    <figure class="fall wide" id="t-tokens">${html}</figure>`), html)
}

test('the stylesheet reads exactly the documented variables', async ({ page }) => {
  test.skip(project() !== 'chromium', 'the built file is the same everywhere')
  await gotoStates(page)
  const read = await page.evaluate(async () => {
    const sheet = [...document.styleSheets].find(s => s.href?.endsWith('/dist/squirrel-select.css'))!
    const text = await (await fetch(sheet.href!)).text()
    return [...new Set([...text.matchAll(/var\(--sqs-([a-z-]+)/g)].map(m => m[1]))].sort()
  })
  expect(read).toEqual(Object.keys(twins).sort())
  expect(Object.keys(twins)).toHaveLength(48)
})

test('every variable reaches its private twin on the select itself, outside the base-select block', async ({ page }) => {
  const style = Object.keys(twins).map((name, i) => `--sqs-${name}: probe-${i}`).join('; ')
  await insert(page, `<select class="sqs" id="t-probe" aria-label="probe" style="${style}"><option>One</option></select>
    <select class="sqs" id="t-plain" aria-label="plain"><option>One</option></select>`)
  const values = await page.evaluate(names => {
    const probe = getComputedStyle(document.getElementById('t-probe')!)
    const plain = getComputedStyle(document.getElementById('t-plain')!)
    return {
      twins: names.map(([, priv]) => probe.getPropertyValue(`--_sqs-${priv}`)),
      missing: [...names.map(([, priv]) => priv)].filter(priv => !plain.getPropertyValue(`--_sqs-${priv}`).trim()),
    }
  }, Object.entries(twins))
  Object.keys(twins).forEach((name, i) => expect(values.twins[i], `--sqs-${name}`).toMatch(new RegExp(`\\bprobe-${i}\\b`)))
  const extra = await page.locator('#t-plain').evaluate((el, names) =>
    names.filter(n => !getComputedStyle(el).getPropertyValue(`--_sqs-${n}`).trim()), listOnly)
  expect([...values.missing, ...extra]).toEqual([])
})

const resolve = (select: Locator, priv: string) => select.evaluate((el, priv) => {
  const probe = el.parentElement!.appendChild(Object.assign(document.createElement('div'), { className: 'sqs' }))
  probe.style.color = `var(--_sqs-${priv})`
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}, priv)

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
    <select class="sqs" id="t-disabled" aria-label="disabled" aria-invalid="true" disabled><option>One</option></select>
    <select class="sqs" id="t-empty" aria-label="empty" disabled style="--sqs-placeholder-text: rgb(6, 6, 6); --sqs-text-disabled: rgb(7, 7, 7)">
      <option value="">Choose</option><option>One</option></select>
    <form id="t-form"><select class="sqs" id="t-user" aria-label="required" required><option value="">Choose</option><option>One</option></select>
      <button>Send</button></form>`)
  const rest = page.locator('#t-rest'), invalid = page.locator('#t-invalid'), disabled = page.locator('#t-disabled')
  const red = await resolve(invalid, 'invalid')
  const hover = async (el: Locator, want: { border: string, ring: RegExp }) => {
    await el.hover()
    await expect.poll(() => look(el).then(l => l.border)).toBe(want.border)
    expect((await look(el)).ring).toMatch(want.ring)
    await page.mouse.move(0, 0)
  }

  expect(await look(rest)).toEqual({ border: await resolve(rest, 'border-color'), ring: 'none' })
  expect((await look(invalid)).border).toBe(red)
  expect((await look(invalid)).ring).toContain(red)
  expect(await look(disabled)).toEqual({ border: await resolve(disabled, 'border-color-disabled'), ring: 'none' })

  await hover(rest, { border: await resolve(rest, 'border-color-hover'), ring: /^none$/ })
  await hover(invalid, { border: red, ring: new RegExp(red.replace(/[()]/g, '\\$&')) })
  await hover(disabled, { border: await resolve(disabled, 'border-color-disabled'), ring: /^none$/ })
  expect(await page.locator('#t-empty').evaluate(el => getComputedStyle(el).color)).toBe('rgb(7, 7, 7)')

  // :user-invalid only starts after a try to send the form
  const user = page.locator('#t-user')
  expect((await look(user)).ring).toBe('none')
  await page.locator('#t-form button').click()
  await expect.poll(() => look(user).then(l => l.border)).toBe(red)
  expect((await look(user)).ring).toContain(red)
  await hover(user, { border: red, ring: new RegExp(red.replace(/[()]/g, '\\$&')) })

  if (!isBaseSelect()) return
  await openPicker(page, rest)
  await expect.poll(() => look(rest).then(l => l.border)).toBe(await resolve(rest, 'border-color-open'))
  await rest.hover()
  await expect.poll(() => look(rest).then(l => l.border)).toBe(await resolve(rest, 'border-color-open'))
  await page.keyboard.press('Escape')
  await openPicker(page, invalid)
  await expect.poll(() => look(invalid).then(l => l.border)).toBe(red)
  await page.keyboard.press('Escape')
  await openPicker(page, user)
  await expect.poll(() => look(user).then(l => l.border)).toBe(red)
  await page.keyboard.press('Escape')
})

test('arrow width 0px removes the arrow and its room, at the end, at the start and in RTL', async ({ page }) => {
  await insert(page, `
    <select class="sqs" id="t-default" aria-label="default"><option>One</option></select>
    <select class="sqs" id="t-off" aria-label="off" style="--sqs-arrow-width: 0px"><option>One</option></select>
    <select class="sqs sqs-arrow-start" id="t-start" aria-label="start" style="--sqs-arrow-width: 0px"><option>One</option></select>
    <select class="sqs" id="t-rtl" aria-label="rtl" dir="rtl" style="--sqs-arrow-width: 0px"><option>One</option></select>
    <select class="sqs" id="t-bare" aria-label="bare" style="--sqs-arrow-width: 0"><option>One</option></select>`)
  const box = (id: string) => page.locator(`#${id}`).evaluate(el => {
    const cs = getComputedStyle(el)
    return { start: cs.paddingInlineStart, end: cs.paddingInlineEnd, size: cs.backgroundSize, image: cs.backgroundImage }
  })
  const def = await box('t-default')
  expect(parseFloat(def.end)).toBeGreaterThan(parseFloat(def.start))
  for (const id of ['t-off', 't-start', 't-rtl']) {
    const b = await box(id)
    expect(b.end, id).toBe(def.start)
    expect(b.start, id).toBe(def.start)
    expect(b.size.split(',')[0], id).toBe('0px 0px')
  }
  // without a unit the width is invalid; the default arrow is dropped instead of filling the field
  expect((await box('t-bare')).image).toBe('none')
})

test('checkmark size 0px removes the checkmark and the gap after it', async ({ page }) => {
  test.skip(!isBaseSelect() || isTouch(), 'needs base-select')
  await insert(page, `<select class="sqs" id="t-check" aria-label="check" style="--sqs-checkmark-size: 0px"><option>One</option><option selected>Two</option></select>
    <select class="sqs" id="t-check-default" aria-label="check default"><option>One</option><option selected>Two</option></select>`)
  const textStart = async (id: string) => {
    const select = page.locator(`#${id}`)
    await openPicker(page, select)
    const x = await select.evaluate(el => {
      const option = (el as HTMLSelectElement).options[1]
      const range = document.createRange()
      range.selectNodeContents(option)
      return range.getBoundingClientRect().left - option.getBoundingClientRect().left
    })
    await page.keyboard.press('Escape')
    return x
  }
  const pad = await page.locator('#t-check').evaluate(el => parseFloat(getComputedStyle((el as HTMLSelectElement).options[1]).paddingInlineStart))
  expect(await textStart('t-check')).toBeCloseTo(pad, 0)
  expect(await textStart('t-check-default')).toBeGreaterThan(pad + 10)
})
