// Draws the three anatomy pictures of the variables page (site/docs/_anatomy.html).
// Run `npm run docs:anatomy` after a variable is renamed or added, then check the pictures.
import { readFileSync, writeFileSync } from 'node:fs'

/** @param {string} text */
const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

class Figure {
  /** @param {number} width @param {number} height @param {string} label */
  constructor(width, height, label) {
    this.width = width
    this.height = height
    this.label = label
    /** @type {string[]} */
    this.parts = []
    /** @type {[string, string[]][]} */
    this.items = []
  }

  /** @param {string} svg */
  add(svg) { this.parts.push(svg) }

  /** @param {number} x @param {number} y @param {string} text */
  title(x, y, text) { this.add(`<text class="a-h" x="${x}" y="${y}">${esc(text)}</text>`) }

  /**
   * A label at (x, y), on the left ('l', text ends at x) or the right ('r', text starts at x), with a leader to the point.
   * @param {'l' | 'r'} side @param {number} x @param {number} y @param {string} title @param {string[]} names @param {number} px @param {number} py
   * @param {{ via?: [number, number][], dim?: boolean }} [options]
   */
  callout(side, x, y, title, names, px, py, { via = [], dim = false } = {}) {
    this.items.push([title, names])
    const lines = names.flatMap(name => name.split(', '))
    const points = [[x + (side === 'l' ? 6 : -6), y - 5], ...via, [px, py]].map(point => point.join(',')).join(' ')
    this.add(`<polyline class="${dim ? 'a-dim' : 'a-lead'}" points="${points}"/>`)
    this.add(`<circle class="a-dot${dim ? ' a-dot-dim' : ''}" cx="${px}" cy="${py}" r="3.5"/>`)
    const anchor = side === 'l' ? 'end' : 'start'
    this.add(`<text class="a-t" x="${x}" y="${y - 11}" text-anchor="${anchor}">${esc(title)}</text>`)
    for (const [index, name] of lines.entries()) this.add(`<text class="a-v" x="${x}" y="${y + 7 + index * 20}" text-anchor="${anchor}">${esc(name)}</text>`)
  }

  /** The picture, and the same parts as a list for phones and screen readers. @param {string} name */
  html(name) {
    const links = (/** @type {string[]} */ names) => [...new Set(names.flatMap(item => item.split(',').map(part => part.trim())))].sort()
      .map(variable => `<a href="#${variable.slice(2)}"><code>${variable}</code></a>`).join(' ')
    const rows = this.items.map(([title, names]) => `<dt>${esc(title)}</dt><dd>${links(names)}</dd>`).join('')
    return `<div class="anatomy" role="region" tabindex="0" aria-label="${esc(name)}, picture"><svg viewBox="0 0 ${this.width} ${this.height}" role="img" aria-label="${esc(this.label)}">`
      + `<g transform="translate(30 0)">${this.parts.join('')}</g></svg></div>`
      + `<div class="anatomy-list"><h3>${esc(name)}: parts and their variables</h3><dl>${rows}</dl></div>`
  }
}

/** @param {Figure} figure @param {number} x @param {number} y @param {number} width @param {number} height @param {{ text?: string, cls?: string, textClass?: string }} [options] */
function field(figure, x, y, width, height, { text = 'Hazel dormouse', cls = 'a-field', textClass = 'a-text' } = {}) {
  figure.add(`<rect class="${cls}" x="${x}" y="${y}" width="${width}" height="${height}" rx="7"/>`)
  figure.add(`<text class="${textClass}" x="${x + 14}" y="${y + height / 2 + 6}">${esc(text)}</text>`)
  const cx = x + width - 20
  const cy = y + height / 2
  figure.add(`<polyline class="a-arrow" points="${cx - 7},${cy - 4} ${cx},${cy + 3} ${cx + 7},${cy - 4}"/>`)
}

/** @type {string[]} */
const out = []

const closed = new Figure(1040, 430, 'A closed select with its parts named and the variable that sets each one')
closed.title(330, 28, 'Closed field')
field(closed, 330, 80, 330, 56)
closed.callout('l', 300, 62, 'Corners', ['--sqs-radius'], 333, 84)
closed.callout('l', 300, 120, 'Text', ['--sqs-text', '--sqs-font-size'], 338, 115)
closed.callout('l', 300, 190, 'Background', ['--sqs-bg'], 345, 130)
closed.callout('r', 700, 62, 'Border', ['--sqs-border-color', '--sqs-border-width'], 660, 100)
closed.callout('r', 700, 130, 'Arrow', ['--sqs-arrow-width, --sqs-arrow-height', '--sqs-arrow-color, --sqs-arrow-image'], 652, 101)
closed.add('<path class="a-dimline" d="M548 80v14M543 80h10M543 94h10"/>')
closed.callout('r', 700, 235, 'Space above and below', ['--sqs-padding-block'], 548, 94, { via: [[548, 230]], dim: true })
closed.add('<path class="a-dimline" d="M330 152h14M330 147v10M344 147v10"/>')
closed.callout('l', 300, 250, 'Space at the start', ['--sqs-padding-inline'], 337, 152, { via: [[337, 245]], dim: true })
closed.add('<path class="a-dimline" d="M647 152h13M647 147v10M660 147v10"/>')
closed.callout('r', 700, 295, 'Arrow inset', ['--sqs-arrow-inset'], 654, 152, { via: [[654, 290]], dim: true })
closed.add('<path class="a-dimline" d="M617 152h16M617 147v10M633 147v10"/>')
closed.callout('r', 700, 355, 'Gap to the arrow', ['--sqs-gap'], 625, 152, { via: [[625, 350]], dim: true })
closed.add('<path class="a-dimline" d="M319 80V136M314 80h10M314 136h10"/>')
closed.callout('l', 300, 330, 'Height', ['--sqs-height'], 319, 108, { via: [[319, 325]], dim: true })
out.push(closed.html('Closed field'))

const open = new Figure(1040, 620, 'An open list with its parts named and the variable that sets each one')
open.title(330, 28, 'Open list')
field(open, 330, 50, 330, 44, { text: 'Grey squirrel', cls: 'a-field a-open' })
open.add('<path class="a-dimline" d="M690 94v12M685 94h10M685 106h10"/>')
open.callout('r', 715, 95, 'Gap to the field', ['--sqs-list-offset'], 692, 100, { dim: true })
open.add('<rect class="a-list" x="330" y="106" width="330" height="330" rx="10"/>')
open.add('<text class="a-group" x="360" y="142">TREE SQUIRRELS</text>')
open.add('<rect class="a-hover" x="340" y="152" width="310" height="40" rx="6"/>')
open.add('<text class="a-text" x="360" y="178">Red squirrel</text>')
open.add('<rect class="a-sel" x="340" y="198" width="310" height="40" rx="6"/>')
open.add('<polyline class="a-check" points="352,218 358,224 369,212"/>')
open.add('<text class="a-text a-text-sel" x="382" y="224">Grey squirrel</text>')
open.add('<text class="a-text a-dis" x="360" y="270">Caucasian squirrel</text>')
open.add('<text class="a-group" x="360" y="312">DORMICE</text>')
open.add('<text class="a-text" x="360" y="340">Hazel dormouse</text>')
open.add('<text class="a-text" x="360" y="378">Edible dormouse</text>')
open.add('<path class="a-dimline" d="M330 400h10M330 395v10M340 395v10"/>')
open.add('<path class="a-dimline" d="M330 458h330M330 453v10M660 453v10"/>')
open.callout('l', 300, 62, 'Border while open', ['--sqs-border-color-open', '--sqs-accent'], 332, 72)
open.callout('r', 715, 34, 'Arrow while open', ['--sqs-arrow-image-open'], 652, 72)
open.callout('l', 300, 135, 'List background', ['--sqs-list-bg'], 334, 125)
open.callout('l', 300, 185, 'Hovered option', ['--sqs-option-bg-hover'], 345, 172)
open.callout('l', 300, 240, 'Checkmark', ['--sqs-checkmark-color', '--sqs-checkmark-size'], 354, 217)
open.callout('l', 300, 310, 'Group label, disabled option', ['--sqs-muted', '--sqs-text-disabled'], 350, 306)
open.callout('l', 300, 405, 'Space inside the list', ['--sqs-list-padding'], 335, 400, { dim: true })
open.callout('r', 715, 150, 'Option corners', ['--sqs-option-radius'], 650, 158)
open.callout('r', 715, 220, 'Checked option', ['--sqs-option-bg-selected', '--sqs-option-text-selected'], 640, 226)
open.callout('r', 715, 290, 'Option text, height, space', ['--sqs-option-text, --sqs-option-height', '--sqs-option-padding-block', '--sqs-option-padding-inline'], 640, 340)
open.callout('r', 715, 405, 'List border and shadow', ['--sqs-list-border-color', '--sqs-list-border-width, --sqs-list-shadow'], 660, 360)
open.callout('r', 715, 490, 'Corners of the list', ['--sqs-list-radius'], 658, 427)
open.callout('r', 715, 540, 'Size of the list', ['--sqs-list-min-width, --sqs-list-max-width', '--sqs-list-max-height'], 660, 458, { dim: true })
out.push(open.html('Open list'))

const states = new Figure(900, 420, 'Six states of the closed field, each with the variables that set it')
states.title(40, 28, 'States')
/** @type {[string, string[], string, string, string][]} */
const cells = [
  ['Hover', ['--sqs-border-color-hover'], 'a-field a-hover-f', 'Hazel dormouse', ''],
  ['Focus', ['--sqs-focus-ring', '--sqs-focus-offset'], 'a-field a-focus', 'Hazel dormouse', ''],
  ['Open', ['--sqs-border-color-open'], 'a-field a-open', 'Hazel dormouse', ''],
  ['Error', ['--sqs-invalid', '--sqs-invalid-ring'], 'a-field a-invalid', 'Please choose …', ' a-ph'],
  ['Disabled', ['--sqs-bg-disabled', '--sqs-text-disabled', '--sqs-border-color-disabled'], 'a-field a-disabled', 'Hazel dormouse', ' a-dis'],
  ['Nothing chosen', ['--sqs-placeholder-text'], 'a-field', 'Please choose …', ' a-ph'],
]
for (const [index, [name, names, cls, text, textClass]] of cells.entries()) {
  const x = 40 + (index % 3) * 290
  const y = 70 + Math.floor(index / 3) * 170
  if (name === 'Focus') states.add(`<rect class="a-ring" x="${x - 5}" y="${y - 5}" width="250" height="62" rx="11"/>`)
  field(states, x, y, 240, 52, { text, cls, textClass: `a-text${textClass}` })
  states.add(`<text class="a-t" x="${x}" y="${y + 82}">${esc(name)}</text>`)
  for (const [line, variable] of names.entries()) states.add(`<text class="a-v" x="${x}" y="${y + 100 + line * 17}">${esc(variable)}</text>`)
  states.items.push([name, names])
}
out.push(states.html('States'))

const html = `${out.join('\n')}\n`
const known = JSON.parse(readFileSync('site/docs/variables.json', 'utf8')).variables.map((/** @type {{ name: string }} */ item) => item.name)
const drawn = new Set([...html.matchAll(/<code>(--sqs-[a-z-]+)<\/code>/g)].map(match => match[1]))
const problems = [...drawn].filter(name => !known.includes(name)).map(name => `drawn but not in variables.json: ${name}`)
  .concat(known.filter((/** @type {string} */ name) => !drawn.has(name)).map((/** @type {string} */ name) => `in variables.json but not drawn: ${name}`))
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
writeFileSync('site/docs/_anatomy.html', html)
