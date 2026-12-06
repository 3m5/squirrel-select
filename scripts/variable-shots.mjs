import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { chromium } from '@playwright/test'

const out = 'site/assets/variables'
const css = readFileSync('dist/squirrel-select.css', 'utf8')
const { variables } = JSON.parse(readFileSync('site/docs/variables.json', 'utf8'))

const scene = `<!doctype html><meta charset="utf-8"><style>${css}
html { color-scheme: light; }
body { margin: 0; background: #f4f5f7; font: 16px system-ui, sans-serif; }
#stage { box-sizing: border-box; padding: 16px; }
#stage select { inline-size: 190px; }
</style>
<div id="stage">
<select class="sqs" id="s" aria-label="Species">
<optgroup label="Tree squirrels"><option>Red squirrel</option><option selected>Grey squirrel</option><option disabled>Caucasian squirrel</option></optgroup>
<optgroup label="Dormice"><option>Hazel dormouse, also called the common dormouse</option><option>Edible dormouse</option></optgroup>
</select>
<select class="sqs" id="inv" aria-label="Required" aria-invalid="true"><option value="">Please choose …</option><option>Red squirrel</option></select>
<select class="sqs" id="ph" aria-label="Optional"><option value="" selected>Please choose …</option><option>Red squirrel</option></select>
<select class="sqs" id="dis" aria-label="Locked" disabled><option>Grey squirrel</option></select>
</div>`


const COLORS = 128
const FLAT = 48

/** Median cut: the palette that fits the pixels best. @param {Map<number, number>} counts @param {number} size */
function palette(counts, size) {
  /** @type {{ colors: number[], }[]} */
  let boxes = [{ colors: [...counts.keys()] }]
  const channel = (/** @type {number} */ c, /** @type {number} */ i) => (c >> (16 - 8 * i)) & 255
  const span = (/** @type {number[]} */ colors, /** @type {number} */ i) => Math.max(...colors.map(c => channel(c, i))) - Math.min(...colors.map(c => channel(c, i)))
  while (boxes.length < size) {
    const candidates = boxes.filter(box => box.colors.length > 1)
    if (!candidates.length) break
    const box = candidates.reduce((a, b) => Math.max(...[0, 1, 2].map(i => span(a.colors, i))) >= Math.max(...[0, 1, 2].map(i => span(b.colors, i))) ? a : b)
    const axis = [0, 1, 2].reduce((a, b) => span(box.colors, a) >= span(box.colors, b) ? a : b)
    const sorted = box.colors.toSorted((a, b) => channel(a, axis) - channel(b, axis))
    let total = 0
    for (const color of sorted) total += counts.get(color) ?? 0
    let run = 0
    let cut = 1
    for (const [index, color] of sorted.entries()) {
      run += counts.get(color) ?? 0
      if (run >= total / 2) { cut = Math.min(Math.max(index + 1, 1), sorted.length - 1); break }
    }
    boxes = boxes.filter(other => other !== box).concat({ colors: sorted.slice(0, cut) }, { colors: sorted.slice(cut) })
  }
  return boxes.map(box => {
    let weight = 0
    const sum = [0, 0, 0]
    for (const color of box.colors) {
      const n = counts.get(color) ?? 0
      weight += n
      for (const i of [0, 1, 2]) sum[i] += channel(color, i) * n
    }
    return sum.map(value => Math.round(value / weight))
  })
}

/** @param {Buffer} type @param {Buffer} data */
function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length)
  type.copy(head, 4)
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([type, data])))
  return Buffer.concat([head, data, tail])
}

/** Writes the screenshot as a palette PNG. @param {import('@playwright/test').Page} page @param {Buffer} shot @param {string} file */
async function writeIndexed(page, shot, file) {
  const raw = await page.evaluate(async base64 => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    context?.drawImage(bitmap, 0, 0)
    const { data } = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? { data: new Uint8ClampedArray() }
    let binary = ''
    for (let i = 0; i < data.length; i += 4) binary += String.fromCharCode(data[i], data[i + 1], data[i + 2])
    return { width: bitmap.width, height: bitmap.height, base64: btoa(binary) }
  }, shot.toString('base64'))
  const rgb = Buffer.from(raw.base64, 'base64')
  const counts = new Map()
  for (let i = 0; i < rgb.length; i += 3) {
    const key = (rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  // flat areas keep their exact colors; the soft rest (shadows, antialiasing) gets its own palette and is dithered, so shadows show no steps
  const flat = [...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, FLAT).map(([key]) => key)
  const flatKeys = new Set(flat)
  const rest = new Map([...counts].filter(([key]) => !flatKeys.has(key)))
  const colors = flat.map(key => [key >> 16, (key >> 8) & 255, key & 255]).concat(rest.size ? palette(rest, COLORS - FLAT) : [])
  const nearest = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => {
    let best = 0
    let distance = Infinity
    for (const [index, color] of colors.entries()) {
      const d = (color[0] - r) ** 2 + (color[1] - g) ** 2 + (color[2] - b) ** 2
      if (d < distance) { distance = d; best = index }
    }
    return best
  }
  const flatIndex = new Map(flat.map((key, index) => [key, index]))
  const rows = Buffer.alloc((raw.width + 1) * raw.height)
  // Floyd-Steinberg error diffusion, rows kept as float triples
  let current = new Float32Array((raw.width + 2) * 3)
  let below = new Float32Array((raw.width + 2) * 3)
  for (let y = 0; y < raw.height; y++) {
    below.fill(0)
    for (let x = 0; x < raw.width; x++) {
      const i = (y * raw.width + x) * 3
      const key = (rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]
      const exact = flatIndex.get(key)
      if (exact !== undefined) { rows[y * (raw.width + 1) + 1 + x] = exact; continue }
      const at = (x + 1) * 3
      const want = [0, 1, 2].map(c => Math.min(255, Math.max(0, rgb[i + c] + current[at + c])))
      const index = nearest(want[0], want[1], want[2])
      rows[y * (raw.width + 1) + 1 + x] = index
      for (const c of [0, 1, 2]) {
        const error = want[c] - colors[index][c]
        current[at + 3 + c] += error * 7 / 16
        below[at - 3 + c] += error * 3 / 16
        below[at + c] += error * 5 / 16
        below[at + 3 + c] += error / 16
      }
    }
    ;[current, below] = [below, current]
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(raw.width, 0)
  header.writeUInt32BE(raw.height, 4)
  header.set([8, 3, 0, 0, 0], 8)
  writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk(Buffer.from('IHDR'), header),
    chunk(Buffer.from('PLTE'), Buffer.from(colors.flat())),
    chunk(Buffer.from('IDAT'), deflateSync(rows, { level: 9 })),
    chunk(Buffer.from('IEND'), Buffer.alloc(0)),
  ]))
}

/** @type {Record<string, string>} */
const target = { invalid: 'inv', placeholder: 'ph', disabled: 'dis' }

/** @param {import('@playwright/test').Page} page @param {string} file @param {{ state: string, crop?: number, wide?: number }} demo @param {Record<string, string>} vars */
async function shoot(page, file, demo, vars) {
  await page.setContent(scene)
  const id = target[demo.state] ?? 's'
  await page.evaluate(([vars, id]) => {
    const stage = document.getElementById('stage')
    for (const [key, value] of Object.entries(vars)) stage?.style.setProperty(key, value)
    for (const select of document.querySelectorAll('select')) if (select.id !== id) select.remove()
  }, [vars, id])
  const select = page.locator(`#${id}`)
  const open = demo.state === 'open'
  if (open) {
    await select.click()
    await page.locator('option').first().hover()
  } else if (demo.state === 'hover-field') {
    await select.hover()
  } else if (demo.state === 'focus') {
    await page.keyboard.press('Tab')
  }
  await page.waitForTimeout(250)
  let height = Math.ceil((await page.locator('#stage').boundingBox())?.height ?? 80)
  if (open) {
    const bottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('option')].map(option => option.getBoundingClientRect().bottom)))
    height = Math.min(Math.ceil(bottom) + 28, demo.crop ?? 560)
  }
  await writeIndexed(page, await page.screenshot({ clip: { x: 0, y: 0, width: demo.wide ?? 360, height } }), file)
  if (open) await page.keyboard.press('Escape')
}

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 560, height: 600 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
const page = await context.newPage()
const only = process.argv[2]
for (const item of variables) {
  if (item.demo?.state !== 'open' || (only && item.name !== only)) continue
  const stem = `${out}/${item.name.slice(2)}`
  // the option under the keyboard focus would show a ring that is not what the card is about
  /** @type {Record<string, string>} */
  const quiet = item.name.startsWith('--sqs-focus') ? {} : { '--sqs-focus-ring': 'none' }
  await shoot(page, `${stem}-default.png`, item.demo, quiet)
  await shoot(page, `${stem}-set.png`, item.demo, { ...quiet, [item.name]: item.demo.value, ...item.demo.also })
  console.log(item.name)
}
await browser.close()
