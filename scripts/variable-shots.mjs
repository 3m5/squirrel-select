import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = 'site/assets/variables'
const css = readFileSync('dist/squirrel-select.css', 'utf8')
const { variables } = JSON.parse(readFileSync('site/docs/variables.json', 'utf8'))

const scene = `<!doctype html><meta charset="utf-8"><style>${css}
html { color-scheme: light; }
body { margin: 0; background: #f4f5f7; font: 16px system-ui, sans-serif; }
#stage { box-sizing: border-box; inline-size: 300px; padding: 16px; }
</style>
<div id="stage"><select class="sqs" id="s" aria-label="Species">
<optgroup label="Tree squirrels"><option>Red squirrel</option><option selected>Grey squirrel</option><option disabled>Caucasian squirrel</option></optgroup>
<optgroup label="Dormice"><option>Hazel dormouse</option><option>Edible dormouse</option><option>Forest dormouse</option></optgroup>
</select><select class="sqs" id="inv" aria-label="Required" aria-invalid="true" style="display: none"><option value="">Please choose …</option><option>Red squirrel</option></select></div>`

/** @param {import('@playwright/test').Page} page @param {import('node:fs').PathLike} file @param {string | null} state @param {Record<string, string>} vars */
async function shoot(page, file, state, vars) {
  await page.setContent(scene)
  await page.evaluate(vars => {
    const stage = document.getElementById('stage')
    for (const [key, value] of Object.entries(vars)) stage?.style.setProperty(key, value)
  }, vars)
  const select = page.locator(state === 'invalid' ? '#inv' : '#s')
  if (state === 'invalid') await page.evaluate(() => { document.getElementById('s')?.setAttribute('style', 'display: none'); document.getElementById('inv')?.removeAttribute('style') })
  else await page.evaluate(() => document.getElementById('inv')?.remove())
  const open = state === 'open'
  if (open) {
    await select.click()
    await page.locator('option').first().hover()
  } else if (state === 'hover-field') {
    await select.hover()
  } else if (state === 'focus') {
    await page.keyboard.press('Tab')
  }
  await page.waitForTimeout(250)
  const box = await page.locator('#stage').boundingBox()
  if (!box) throw new Error('no stage')
  const height = open ? 372 : Math.max(box.height, 96)
  await page.screenshot({ path: String(file), clip: { x: 0, y: 0, width: 300, height } })
  if (open) await page.keyboard.press('Escape')
}

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 400, height: 420 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
const page = await context.newPage()
const only = process.argv[2]
for (const item of variables) {
  if (!item.demo || (only && item.name !== only)) continue
  const stem = `${out}/${item.name.slice(2)}`
  await shoot(page, `${stem}-default.png`, item.demo.state, {})
  await shoot(page, `${stem}-set.png`, item.demo.state, { [item.name]: item.demo.value, ...item.demo.also })
  console.log(item.name)
}
await browser.close()
