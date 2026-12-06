import { test, expect, gotoStates, project } from './fixtures.ts'

// WCAG 1.4.3 (4.5:1 text) and 1.4.11 (3:1 borders, arrow, focus); "page" is the page background of the fixture
const pairs: [string, string, number][] = [
  ['text', 'bg', 4.5], ['text', 'list-bg', 4.5], ['text', 'option-bg-hover', 4.5], ['text', 'option-bg-selected', 4.5], ['text', 'option-bg-selected-hover', 4.5],
  ['muted', 'bg', 4.5], ['muted', 'list-bg', 4.5], ['muted', 'option-bg-selected', 4.5], ['muted', 'option-bg-hover', 4.5],
  ['border-color', 'bg', 3], ['border-color', 'page', 3], ['arrow', 'bg', 3], ['accent', 'bg', 3], ['accent', 'page', 3],
  ['accent', 'list-bg', 3], ['accent', 'option-bg-hover', 3], ['accent', 'option-bg-selected', 3], ['accent', 'option-bg-selected-hover', 3],
  ['invalid', 'bg', 3], ['invalid', 'page', 3],
]
const tokens = [...new Set(pairs.flatMap(([fg, bg]) => [fg, bg]))].filter(t => t !== 'page')
const scopes = ['#fall-default', '#fall-look-moss', '#fall-look-steel', '#fall-look-coral']

const luminance = (c: number[]) => c.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// resolves light-dark() and color-mix() to sRGB by painting one canvas pixel
function toRgb(color: string) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]
}

// without a fine pointer Chromium shows its system list, which takes the option colors from the page
const touchToo = ['the selected option keeps 4.5:1 with a strong selection']

test.beforeEach(async ({ page }, { title }) => {
  test.skip(project() !== 'chromium' && !(project() === 'chromium-touch' && touchToo.includes(title)), 'colours do not depend on the engine')
  await page.addInitScript(`window.toRgb = ${toRgb}`)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`token pairs meet WCAG contrast, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await gotoStates(page)
    const measured = await page.evaluate(({ scopes, tokens }) => scopes.map(scope => {
      const rgb = (window as unknown as { toRgb: typeof toRgb }).toRgb
      const probe = document.querySelector(scope)!.appendChild(document.createElement('div'))
      probe.className = 'sqs'
      const colors: Record<string, number[]> = { page: rgb(getComputedStyle(document.body).backgroundColor) }
      for (const t of tokens) {
        probe.style.color = `var(--_sqs-${t})`
        colors[t] = rgb(getComputedStyle(probe).color)
      }
      probe.remove()
      return colors
    }), { scopes, tokens })
    const failures = measured.flatMap((colors, i) => pairs
      .filter(([fg, bg, min]) => ratio(colors[fg], colors[bg]) < min)
      .map(([fg, bg, min]) => `${scopes[i]}: ${fg} on ${bg} ${ratio(colors[fg], colors[bg]).toFixed(2)} < ${min}`))
    expect(failures).toEqual([])
  })
}

test('placeholder option, selected and keyboard focused, keeps 4.5:1', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await gotoStates(page)
    await page.locator('#s-placeholder').focus()
    await page.keyboard.press('Enter')
    const option = page.locator('#s-placeholder option:focus-visible')
    await expect(option).toHaveText('Choose a species …')
    const [fg, bg] = await option.evaluate(el => {
      const rgb = (window as unknown as { toRgb: typeof toRgb }).toRgb
      return [rgb(getComputedStyle(el).color), rgb(getComputedStyle(el).backgroundColor)]
    })
    expect(ratio(fg, bg), colorScheme).toBeGreaterThanOrEqual(4.5)
  }
})

test('the selected option keeps 4.5:1 with a strong selection', async ({ page }) => {
  await gotoStates(page)
  const strong = '--sqs-option-bg-selected: #2754c5; --sqs-option-text-selected: #fff'
  const options = '<option>Berlin</option><option selected>Dresden</option><option>Hamburg</option>'
  const measured = await page.evaluate(html => {
    const rgb = (window as unknown as { toRgb: typeof toRgb }).toRgb
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = html
    return [...box.querySelectorAll('select')].map(select => {
      const style = getComputedStyle(select.selectedOptions[0])
      return [select.getAttribute('aria-label')!, rgb(style.color), rgb(style.backgroundColor)] as const
    })
  }, [
    `<select class="sqs" aria-label="field" style="${strong}">${options}</select>`,
    `<select class="sqs" aria-label="list box" multiple size="3" style="${strong}">${options}</select>`,
    `<select class="sqs" aria-label="placeholder" style="${strong}"><option value="">Choose a city</option>${options.replace(' selected', '')}</select>`,
  ].join(''))
  for (const [name, fg, bg] of measured) expect(ratio(fg, bg), name).toBeGreaterThanOrEqual(4.5)
})
