import { readFileSync } from 'node:fs'
import { test, expect, project } from './fixtures.ts'

// the variables page is built from site/docs/variables.json; these checks keep it true to the stylesheet
test.beforeEach(() => test.skip(project() !== 'chromium', 'checks the built files and one engine'))

const data = JSON.parse(readFileSync('site/docs/variables.json', 'utf8'))
const names: string[] = data.variables.map((v: { name: string }) => v.name)

test('the data lists exactly the variables the stylesheet reads', () => {
  const css = readFileSync('dist/squirrel-select.css', 'utf8')
  const read = [...new Set([...css.matchAll(/var\((--sqs-[a-z-]+)/g)].map(m => m[1]))].sort()
  expect([...names].sort()).toEqual(read)
})

test('the three steps hold 11, 7 and 30 variables', () => {
  const count = (stage: number) => data.variables.filter((v: { stage: number }) => v.stage === stage).length
  expect([count(1), count(2), count(3)]).toEqual([11, 7, 30])
})

test('every old name points to a name that exists', () => {
  for (const target of Object.values<string>(data.renamed)) expect(names, target).toContain(target)
  for (const old of Object.keys(data.renamed)) expect(names, old).not.toContain(old)
})

test('the page has a card, a table row and a picture pair for each variable', async ({ page }) => {
  await page.goto('docs/variables.html')
  await expect(page.locator('.vcard')).toHaveCount(names.length)
  await expect(page.locator('main table:has(th:text-is("Variable")) tbody tr')).toHaveCount(names.length)
  for (const v of data.variables) {
    if (!v.demo) continue
    // the open list needs a picture; the closed field is a live select with the variable set inline
    if (v.demo.state === 'open') await expect(page.locator(`#${v.name.slice(2)} img`)).toHaveCount(2)
    else await expect(page.locator(`#${v.name.slice(2)} select.sqs`)).toHaveCount(2)
  }
})

test('the filter shows one part and the card copy button names the variable', async ({ page }) => {
  await page.goto('docs/variables.html')
  await page.getByRole('button', { name: /^Open list \(\d+\)$/ }).click()
  const shown = await page.locator('.vcard:visible').evaluateAll(cards => cards.map(card => card.getAttribute('data-part')))
  expect(shown.length).toBeGreaterThan(5)
  expect(new Set(shown)).toEqual(new Set(['list']))
  await expect(page.getByRole('heading', { name: 'Spacing and arrow', level: 2 })).toBeHidden()
  await page.getByRole('button', { name: /^All \(\d+\)$/ }).click()
  await expect(page.locator('.vcard:visible')).toHaveCount(names.length)
  await expect(page.getByRole('button', { name: 'Copy --sqs-text', exact: true })).toBeVisible()
})

test('search finds a variable by name or by what you want, and a link to a hidden card shows it', async ({ page }) => {
  await page.goto('docs/variables.html')
  const visible = () => page.locator('.vcard:visible').evaluateAll(cards => cards.map(card => card.id))
  await page.getByLabel('Search the variables').fill('error')
  await expect.poll(visible).toContain('sqs-invalid')
  expect(await visible()).toContain('sqs-invalid-ring')
  await page.getByLabel('Search the variables').fill('gap')
  await expect.poll(visible).toContain('sqs-list-offset')
  await page.getByLabel('Search the variables').fill('zzzz')
  await expect.poll(visible).toEqual([])
  await page.evaluate(() => { location.hash = 'sqs-radius' })
  await expect(page.locator('#sqs-radius')).toBeVisible()
  await expect(page.getByLabel('Search the variables')).toHaveValue('')
})

async function snippet(page: import('@playwright/test').Page) {
  await page.goto('docs/variables.html')
  return page.locator('main pre code.language-js').innerText()
}

test('the console check finds unknown names, old names, a bare 0 and wrong kinds of value', async ({ page }) => {
  const code = await snippet(page)
  await page.setContent(`<style>
    .a { --sqs-nope: 1px; --sqs-border: red; --sqs-height: 0; --sqs-bg: 1px solid red; --sqs-invalid-ring: 0 0 0 1px red; --sqs-focus-ring: 0 solid red; --sqs-gap: 0px; --sqs-radius: 4px; --sqs-text: light-dark(#111, #eee); --sqs-list-radius: 0; --sqs-font-size: 1; --sqs-arrow-width: .5; --sqs-border-width: 1px solid red; --sqs-list-shadow: red; --sqs-border-colour: red }
    @media screen { .b { --sqs-arrow-size: .5em; --sqs-border-width: 0 0 1px } }
  </style><div class="a"></div><p style="--sqs-arrow-width: 0; --sqs-invalid-ring: 0 0 0 3px rgb(255 0 0 / .5)"></p>`)
  const found: { where: string, variable: string, problem: string }[] = await page.evaluate(code)
  const byName = Object.fromEntries(found.map(f => [f.variable, f.problem]))
  expect(byName['--sqs-nope']).toMatch(/not a SquirrelSelect variable/)
  expect(byName['--sqs-border']).toMatch(/use --sqs-border-color/)
  expect(byName['--sqs-arrow-size']).toMatch(/use --sqs-arrow-width/)
  expect(byName['--sqs-height']).toMatch(/write 0px/)
  expect(byName['--sqs-list-radius']).toMatch(/write 0px/)
  expect(byName['--sqs-arrow-width']).toMatch(/write 0px/)
  expect(byName['--sqs-bg']).toMatch(/not a color/)
  expect(byName['--sqs-invalid-ring']).toMatch(/shape only/)
  expect(byName['--sqs-font-size']).toMatch(/not a length/)
  expect(byName['--sqs-border-width']).toMatch(/not a valid border-width/)
  expect(byName['--sqs-list-shadow']).toMatch(/not a valid box-shadow/)
  expect(byName['--sqs-border-colour']).toMatch(/did you mean --sqs-border-color\?/)
  expect(found.filter(f => f.variable === '--sqs-invalid-ring' && /shape only/.test(f.problem))).toHaveLength(2)
  for (const fine of ['--sqs-gap', '--sqs-radius', '--sqs-text', '--sqs-focus-ring']) expect(byName[fine], fine).toBeUndefined()
})

test('the console check is quiet for correct variables', async ({ page }) => {
  const code = await snippet(page)
  await page.setContent('<style>.a { --sqs-accent: #b0185a; --sqs-border-width: 0 0 1px; --sqs-invalid-ring: inset 0 0 0 2px; --sqs-arrow-width: 0px }</style>')
  expect(await page.evaluate(code)).toEqual([])
})

test.describe('recipes', () => {
  const css = readFileSync('dist/squirrel-select.css', 'utf8')
  const select = '<select class="sqs" id="s"><option>Red squirrel</option><option value="">Please choose</option></select>'
  const style = (rules: string) => `<style>${css}</style><style>${rules}</style>${select}`
  const recipe = (want: string) => data.recipes.find((r: { want: string }) => r.want === want).css as string

  test('no arrow draws a zero-width arrow and gives its space back', async ({ page }) => {
    await page.setContent(style(`.sqs { ${recipe('no arrow')} }`))
    const s = page.locator('#s')
    expect(await s.evaluate(el => getComputedStyle(el).backgroundSize.startsWith('0px'))).toBe(true)
    expect(await s.evaluate(el => getComputedStyle(el).paddingRight === getComputedStyle(el).paddingLeft)).toBe(true)
  })

  test('only a line below the field keeps a bottom border and no corners', async ({ page }) => {
    await page.setContent(style(`.sqs { ${recipe('only a line below the field').replace(/^\.sqs \{|\}$/g, '')} }`))
    const border = await page.locator('#s').evaluate(el => { const c = getComputedStyle(el); return [c.borderTopWidth, c.borderBottomWidth, c.borderTopLeftRadius] })
    expect(border).toEqual(['0px', '1px', '0px'])
  })

  test('a dense form is lower than the default', async ({ page }) => {
    await page.setContent(style(''))
    const normal = await page.locator('#s').evaluate(el => el.getBoundingClientRect().height)
    await page.setContent(style(`.sqs { ${recipe('a dense admin form')} }`))
    expect(await page.locator('#s').evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(normal - 8)
  })

  test('the error color of your own system reaches an invalid field', async ({ page }) => {
    await page.setContent(style(':root { --color-danger: rgb(1, 2, 3) } .sqs { ' + recipe('the error state of my own system') + ' }').replace('<select class="sqs"', '<select class="sqs" aria-invalid="true"'))
    expect(await page.locator('#s').evaluate(el => getComputedStyle(el).borderTopColor)).toBe('rgb(1, 2, 3)')
  })

  test('your own arrow in your own color draws an arrow', async ({ page }) => {
    await page.setContent(style(`.sqs { ${recipe('my own arrow in my own color')} }`))
    expect(await page.locator('#s').evaluate(el => getComputedStyle(el).backgroundImage)).toContain('conic-gradient')
  })
})

test('the anatomy pictures name every variable and only variables that exist', () => {
  const html = readFileSync('site/docs/_anatomy.html', 'utf8')
  const drawn = [...new Set([...html.matchAll(/<code>(--sqs-[a-z-]+)<\/code>/g)].map(m => m[1]))].sort()
  expect(drawn).toEqual([...names].sort())
})
