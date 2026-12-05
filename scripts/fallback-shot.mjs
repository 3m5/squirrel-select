import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { firefox } from '@playwright/test'

// The open list of the fallback script in Firefox, for docs/fallback.html: cut around the label and the list, at 2x so it stays sharp at half size
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }
const server = createServer((request, response) => {
  try {
    const path = normalize(decodeURIComponent((request.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '')
    const body = readFileSync(join(process.cwd(), path.startsWith('/dist/') ? path : join('site', path)))
    response.writeHead(200, { 'content-type': types[/** @type {keyof typeof types} */ (extname(path))] ?? 'application/octet-stream' })
    response.end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(0)
const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())

/** @typedef {{ x: number, y: number, width: number, height: number }} Box */

const browser = await firefox.launch()
for (const scheme of /** @type {const} */ (['light', 'dark'])) {
  const context = await browser.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme })
  const page = await context.newPage()
  await page.goto(`http://localhost:${port}/examples/fallback.html`)
  await page.evaluate(() => document.fonts.ready)
  const list = page.locator('.sqs-fb-list')
  for (let tries = 0; tries < 20 && !(await list.isVisible()); tries++) {
    await page.mouse.click(1, 1)
    await page.locator('#f-country').click()
    await page.waitForTimeout(250)
  }
  await page.mouse.move(600, 600)
  await page.waitForTimeout(300)
  const label = /** @type {Box} */ (await page.locator('label[for="f-country"]').boundingBox())
  const field = /** @type {Box} */ (await page.locator('#f-country').boundingBox())
  const open = /** @type {Box} */ (await list.boundingBox())
  const x = Math.floor(Math.min(label.x, field.x, open.x)) - 8
  const y = Math.floor(label.y) - 8
  const width = Math.ceil(Math.max(field.x + field.width, open.x + open.width)) + 8 - x
  const height = Math.ceil(open.y + open.height) + 1 - y
  writeFileSync(`site/assets/fallback-country-${scheme}.png`, await page.screenshot({ clip: { x, y, width, height } }))
  console.log(scheme, width, height)
  await context.close()
}
await browser.close()
server.close()
