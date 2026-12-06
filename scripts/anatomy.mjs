// Builds the anatomy pictures of the variables page from the real component in Chromium.
// Colors are named with a leader and a label; lengths are drawn as redlines; the places and values
// are measured from the rendered page. Run `npm run docs:anatomy:docker` after a variable is renamed,
// added or restyled, then look at every picture. Writes site/assets/anatomy/*.png and site/docs/_anatomy.html.
// Usage: node scripts/anatomy.mjs [output html]
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const outHtml = process.argv[2] ?? 'site/docs/_anatomy.html'
const imgDir = 'site/assets/anatomy'
const css = readFileSync('dist/squirrel-select.css', 'utf8')
const { variables } = JSON.parse(readFileSync('site/docs/variables.json', 'utf8'))
const byName = Object.fromEntries(variables.map((/** @type {{ name: string }} */ item) => [item.name, item]))

/** Variables that have no single place in a picture, and why. */
const noPlace = {
  '--sqs-accent': 'It is a base color: it feeds the open border, the focus ring and the checkmark, each of which has its own variable above.',
}

const esc = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const sentence = (/** @type {string} */ name) => (byName[name]?.text ?? '').replace(/`/g, '').split(/(?<=\.)\s/)[0]

const BG = { light: '#ffffff', dark: '#1e1859' }

const scene = (/** @type {'light' | 'dark'} */ scheme, /** @type {string} */ body) => `<!doctype html><meta charset="utf-8"><style>${css}
html { color-scheme: ${scheme}; }
body { margin: 0; background: ${BG[scheme]}; font: 16px system-ui, sans-serif; }
#st { padding: 120px 240px 200px; }
#st select { display: block; inline-size: 156px; }
</style><div id="st">${body}</div>
<script>
window.G = {
  r(el) { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } },
  // a length or a color written with the component's own variables, resolved by the browser
  m(el, expr) {
    const old = el.style.outlineOffset
    el.style.outlineOffset = expr
    const value = parseFloat(getComputedStyle(el).outlineOffset)
    el.style.outlineOffset = old
    return value
  },
  c(el, expr) {
    const old = el.style.outlineColor
    el.style.outlineColor = expr
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    cv.fillStyle = getComputedStyle(el).outlineColor
    cv.fillRect(0, 0, 1, 1)
    el.style.outlineColor = old
    const [r, g, b] = cv.getImageData(0, 0, 1, 1).data
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
  },
  text(el) {
    const range = document.createRange()
    range.selectNodeContents(el)
    const b = range.getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  },
  width(select, text, font) {
    const probe = document.createElement('span')
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:' + (font ?? getComputedStyle(select).font)
    probe.textContent = text
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  },
  px(n) { return (Math.round(n * 10) / 10) + 'px' },
}
</script>`

const SPECIES = '<optgroup label="Tree squirrels"><option>Red squirrel</option><option selected>Grey squirrel</option><option disabled>Caucasian squirrel</option></optgroup><optgroup label="Dormice"><option>Hazel dormouse</option></optgroup>'
const closedField = `<select class="sqs" id="s" aria-label="Species">${SPECIES}</select>`
const optionRows = '<select class="sqs" id="s" aria-label="Species"><optgroup label="Tree squirrels"><option>Red squirrel</option><option selected>Grey squirrel</option></optgroup></select>'
const openArrow = `<select class="sqs" id="s" aria-label="Species" style="--sqs-arrow-image-open: conic-gradient(from 135deg at 50% 0, #c2410c 90deg, #0000 0);">${SPECIES}</select>`

/**
 * Page-side geometry in natural pixels. A zone is { v, kind, val, shapes, dot, dir }:
 * kind 'color' (a swatch label), 'measure' (a redline) or 'other'; the dot lies exactly on the part,
 * `dir` is where its leader leaves the picture: up, down or right (so leaders never cross text or each other).
 */
const common = `
  const z = (v, kind, val, shapes, dot, dir = 'r') => ({ v, kind, val, shapes, dot, dir })
  const fieldGeo = () => {
    const s = document.getElementById('s'), cs = getComputedStyle(s), b = G.r(s)
    const bw = parseFloat(cs.borderTopWidth), pl = parseFloat(cs.paddingLeft), pt = parseFloat(cs.paddingTop), radius = parseFloat(cs.borderTopLeftRadius)
    const tw = G.width(s, s.selectedOptions[0].textContent), cx = b.x + bw + pl, cy = b.y + bw + pt, ch = b.h - 2 * bw - 2 * pt
    const aw = 2 * G.m(s, 'var(--_sqs-chev)'), ah = G.m(s, 'var(--_sqs-arrow-h)'), inset = G.m(s, 'var(--_sqs-arrow-inset)'), gap = G.m(s, 'var(--_sqs-gap)')
    const ar = b.x + b.w - bw - inset, ay = b.y + b.h / 2 - ah / 2
    return { s, cs, b, bw, pl, pt, radius, tw, cx, cy, ch, aw, ah, inset, gap, ar, ay, mid: b.y + b.h / 2, fs: parseFloat(cs.fontSize) }
  }
`

/** @type {Record<string, string>} */
const geometry = {
  'field-color': `(() => { ${common}
    const f = fieldGeo(), { s, b, bw, pt, tw, cx, aw, ar, gap, mid } = f
    const arrowL = ar - aw
    return { clip: { x: b.x - 14, y: b.y - 20, w: b.w + 28, h: b.h + 40 }, zones: [
      z('--sqs-bg', 'color', G.c(s, 'var(--_sqs-bg)'), [], [(cx + tw + arrowL - gap) / 2, b.y + b.h - bw - pt / 2], 'd'),
      z('--sqs-text', 'color', G.c(s, 'var(--_sqs-text)'), [], [cx + (s.selectedOptions[0].textContent.includes(' ') ? G.width(s, s.selectedOptions[0].textContent.split(' ')[0]) + G.width(s, ' ') / 2 : tw), mid], 'u'),
      z('--sqs-border-color', 'color', G.c(s, 'var(--_sqs-border-color)'), [], [b.x + b.w - bw / 2, mid + 9]),
    ] }
  })()`,
  'field-space': `(() => { ${common}
    const { b, bw, pl, pt, tw, cx, cy, ch, fs } = fieldGeo()
    return { clip: { x: b.x - 14, y: b.y - 22, w: b.w + 28, h: b.h + 44 }, zones: [
      z('--sqs-height', 'measure', G.px(b.h), [{ k: 'dim', x1: b.x - 7, y1: b.y, x2: b.x - 7, y2: b.y + b.h }], [b.x - 7, b.y], 'u'),
      z('--sqs-padding-block', 'measure', G.px(pt), [{ k: 'band', x: b.x + bw, y: b.y + bw, w: b.w - 2 * bw, h: pt }, { k: 'band', x: b.x + bw, y: b.y + b.h - bw - pt, w: b.w - 2 * bw, h: pt }], [b.x + b.w - bw - 5, b.y + bw + pt / 2], 'u'),
      z('--sqs-font-size', 'measure', G.px(fs), [{ k: 'dim', x1: cx + tw + 5, y1: cy, x2: cx + tw + 5, y2: cy + ch }], [cx + tw + 5, cy + 1], 'u'),
      z('--sqs-padding-inline', 'measure', G.px(pl), [{ k: 'band', x: b.x + bw, y: b.y + bw + pt, w: pl, h: b.h - 2 * bw - 2 * pt, a: 0.5 }], [b.x + bw + pl / 2, b.y + b.h - bw - pt - 3], 'd'),
    ] }
  })()`,
  'field-shape': `(() => { ${common}
    const { b, bw, radius, cy, ch, aw, ar, gap } = fieldGeo()
    const arrowL = ar - aw, r = radius, ccx = b.x + b.w - r, ccy = b.y + r
    return { clip: { x: b.x - 14, y: b.y - 20, w: b.w + 28, h: b.h + 40 }, zones: [
      z('--sqs-radius', 'measure', G.px(radius), [{ k: 'sector', cx: ccx, cy: ccy, r }], [ccx + r * Math.SQRT1_2, ccy - r * Math.SQRT1_2]),
      z('--sqs-gap', 'measure', G.px(gap), [{ k: 'band', x: arrowL - gap, y: cy, w: gap, h: ch }], [arrowL - gap / 2, cy + 3], 'u'),
      z('--sqs-border-width', 'measure', G.px(bw), [{ k: 'dim', x1: b.x + b.w - bw, y1: b.y + b.h / 2, x2: b.x + b.w, y2: b.y + b.h / 2, t: 7 }], [b.x + b.w, b.y + b.h / 2]),
    ] }
  })()`,
  'arrow-closed': `(() => { ${common}
    const { s, b, bw, aw, ah, inset, ar, ay } = fieldGeo()
    const L = ar - aw, right = b.x + b.w - bw, cx = ar - aw / 2, half = b.x + b.w - cx + 4
    return { clip: { x: cx - half, y: b.y - 3, w: 2 * half, h: b.h + 6 }, zones: [
      z('--sqs-arrow-image', 'other', 'the chevron', [], [L, ay], 'u'),
      z('--sqs-arrow-height', 'measure', G.px(ah), [{ k: 'dim', x1: L - 6, y1: ay, x2: L - 6, y2: ay + ah, t: 2.5 }], [L - 6, ay + ah], 'd'),
      z('--sqs-arrow-inset', 'measure', G.px(inset), [{ k: 'dim', x1: ar, y1: ay - 5, x2: right, y2: ay - 5, t: 2.5 }], [right, ay - 5], 'r'),
      z('--sqs-arrow-color', 'color', G.c(s, 'var(--_sqs-arrow)'), [], [ar - aw / 4, ay + ah / 2], 'r'),
      z('--sqs-arrow-width', 'measure', G.px(aw), [{ k: 'dim', x1: L, y1: ay + ah + 5, x2: ar, y2: ay + ah + 5, t: 2.5 }], [ar, ay + ah + 5], 'r'),
    ] }
  })()`,
  'arrow-open': `(() => { ${common}
    const { b, aw, ar, ay, ah } = fieldGeo()
    const cx = ar - aw / 2, half = b.x + b.w - cx + 4
    return { clip: { x: cx - half, y: b.y - 3, w: 2 * half, h: b.h + 6 }, zones: [
      z('--sqs-arrow-image-open', 'other', 'example gradient', [], [cx, ay + ah / 2], 'r'),
    ] }
  })()`,
}

/** The open list: field above, list below. */
const listBox = `
  const s = document.getElementById('s'), f = G.r(s)
  const groups = [...s.querySelectorAll('optgroup')].map(G.r)
  const pad = G.m(s, 'var(--_sqs-list-padding)'), lw = G.m(s, 'var(--_sqs-list-border-width)')
  const top = Math.min(...groups.map(g => g.y)), bottom = Math.max(...groups.map(g => g.y + g.h))
  const left = Math.min(...groups.map(g => g.x)), right = Math.max(...groups.map(g => g.x + g.w))
  const L = { x: left - pad - lw, y: top - pad - lw, w: right - left + 2 * (pad + lw), h: bottom - top + 2 * (pad + lw) }
  const rad = G.m(s, 'var(--_sqs-list-radius)'), off = G.m(s, 'var(--_sqs-list-offset)')
  const R = L.x + L.w, B = L.y + L.h
`
geometry['list-color'] = `(() => { ${common} ${listBox}
  return { clip: { x: Math.min(L.x, f.x) - 14, y: f.y - 8, w: Math.max(L.w, f.w) + 34, h: B - f.y + 40 }, zones: [
    z('--sqs-list-border-color', 'color', G.c(s, 'var(--_sqs-list-border-color)'), [], [R - lw / 2, L.y + L.h * 0.25]),
    z('--sqs-list-bg', 'color', G.c(s, 'var(--_sqs-list-bg)'), [], [R - lw - 2, L.y + L.h * 0.55]),
    z('--sqs-list-shadow', 'other', 'soft drop shadow', [], [R + 5, B - 12]),
  ] }
})()`
geometry['list-space'] = `(() => { ${common} ${listBox}
  return { clip: { x: Math.min(L.x, f.x) - 14, y: f.y - 8, w: Math.max(L.w, f.w) + 34, h: B - f.y + 24 }, zones: [
    z('--sqs-list-offset', 'measure', G.px(off), [{ k: 'band', x: L.x, y: f.y + f.h, w: L.w, h: L.y - f.y - f.h }], [R - 12, L.y - off / 2], 'u'),
    z('--sqs-list-radius', 'measure', G.px(rad), [{ k: 'sector', cx: R - rad, cy: L.y + rad, r: rad }], [R - rad + rad * Math.SQRT1_2, L.y + rad - rad * Math.SQRT1_2]),
    z('--sqs-list-border-width', 'measure', G.px(lw), [{ k: 'dim', x1: R - lw, y1: L.y + L.h * 0.5, x2: R, y2: L.y + L.h * 0.5, t: 7 }], [R, L.y + L.h * 0.5]),
    z('--sqs-list-padding', 'measure', G.px(pad), [{ k: 'band', x: R - lw - pad, y: L.y + lw, w: pad, h: L.h - 2 * lw }, { k: 'band', x: L.x + lw, y: L.y + lw, w: pad, h: L.h - 2 * lw }, { k: 'band', x: L.x + lw, y: L.y + lw, w: L.w - 2 * lw, h: pad }, { k: 'band', x: L.x + lw, y: B - lw - pad, w: L.w - 2 * lw, h: pad }], [R - lw - pad / 2, L.y + L.h * 0.78]),
  ] }
})()`
geometry.limits = `(() => { ${common} ${listBox}
  const minW = G.m(s, 'var(--_sqs-list-min-width)'), maxW = G.m(s, 'var(--_sqs-list-max-width)'), maxH = G.m(s, 'var(--_sqs-list-max-height)')
  const wide = Math.max(maxW, L.w)
  return { clip: { x: L.x - 50, y: f.y - 8, w: wide + 70, h: Math.max(maxH, L.h) + (L.y - f.y) + 24 }, zones: [
    z('--sqs-list-max-height', 'measure', G.px(maxH), [{ k: 'dim', x1: L.x - 34, y1: L.y, x2: L.x - 34, y2: L.y + maxH, t: 5 }], [L.x - 34, L.y + maxH], 'd'),
    z('--sqs-list-max-width', 'measure', G.px(maxW), [{ k: 'dim', x1: L.x, y1: B + 14, x2: L.x + maxW, y2: B + 14, t: 5 }], [L.x + maxW, B + 14]),
    z('--sqs-list-min-width', 'measure', G.px(minW) + ' (default)', [{ k: 'dim', x1: L.x, y1: B + 30, x2: L.x + minW, y2: B + 30, t: 5 }], [L.x + minW, B + 30], 'd'),
  ] }
})()`

/** Two rows of the list, enlarged. */
const rowsCommon = `${common}
  const s = document.getElementById('s')
  const rows = [...s.querySelectorAll('option')].map(o => ({ r: G.r(o), t: G.text(o) }))
  const [hov, sel] = rows
  const g0 = G.r(s.querySelector('optgroup'))
  const rad = G.m(s, 'var(--_sqs-option-radius)'), pb = G.m(s, 'var(--_sqs-option-pad-block)'), pi = G.m(s, 'var(--_sqs-option-pad-inline)')
  const cm = G.m(s, 'var(--_sqs-checkmark-size)'), pad = G.m(s, 'var(--_sqs-list-padding)'), lw = G.m(s, 'var(--_sqs-list-border-width)')
  const cmx = sel.r.x + pi, cmy = sel.r.y + sel.r.h / 2 - cm / 2
  const R = hov.r.x + hov.r.w, Lx = hov.r.x, mid = row => row.r.y + row.r.h / 2
  const B = sel.r.y + sel.r.h + pad + lw
`
geometry['options-color'] = `(() => { ${rowsCommon}
  const gl = G.width(s, 'Tree squirrels', '600 ' + (parseFloat(getComputedStyle(s).fontSize) * 0.8125) + 'px ' + getComputedStyle(s).fontFamily)
  const lab = { x: g0.x + 8, y: g0.y + 2, h: hov.r.y - g0.y - 2 }
  return { clip: { x: Lx - 14, y: g0.y - 6, w: hov.r.w + 28, h: B + 18 - (g0.y - 6) }, zones: [
    z('--sqs-muted', 'color', G.c(s, 'var(--_sqs-muted)'), [], [lab.x + gl + 3, lab.y + lab.h / 2 - 3]),
    z('--sqs-option-text', 'color', G.c(s, 'var(--_sqs-option-text)'), [], [hov.t.x + hov.t.w + 3, mid(hov)]),
    z('--sqs-option-bg-hover', 'color', G.c(s, 'var(--_sqs-option-bg-hover)'), [], [R - 5, hov.r.y + hov.r.h - 5]),
    z('--sqs-option-text-selected', 'color', G.c(s, 'var(--_sqs-option-text-selected)'), [], [sel.t.x + sel.t.w + 3, mid(sel)]),
    z('--sqs-option-bg-selected', 'color', G.c(s, 'var(--_sqs-option-bg-selected)'), [], [R - 5, sel.r.y + sel.r.h - 5]),
    z('--sqs-checkmark-color', 'color', G.c(s, 'var(--_sqs-checkmark-color)'), [], [cmx + cm * 0.406, cmy + cm * 0.734], 'd'),
  ] }
})()`
geometry['options-space'] = `(() => { ${rowsCommon}
  return { clip: { x: Lx - 24, y: g0.y - 6, w: hov.r.w + 38, h: B + 24 - (g0.y - 6) }, zones: [
    z('--sqs-option-radius', 'measure', G.px(rad), [{ k: 'sector', cx: R - rad, cy: hov.r.y + rad, r: rad }], [R - rad + rad * Math.SQRT1_2, hov.r.y + rad - rad * Math.SQRT1_2]),
    z('--sqs-option-padding-block', 'measure', G.px(pb), [{ k: 'band', x: Lx, y: hov.r.y, w: hov.r.w, h: pb }, { k: 'band', x: Lx, y: hov.r.y + hov.r.h - pb, w: hov.r.w, h: pb }], [R - 8, hov.r.y + pb / 2 + 1], 'u'),
    z('--sqs-checkmark-size', 'measure', G.px(cm), [{ k: 'dim', x1: cmx, y1: cmy + cm + 4, x2: cmx + cm, y2: cmy + cm + 4, t: 3 }], [cmx + cm, cmy + cm + 4], 'd'),
    z('--sqs-option-padding-inline', 'measure', G.px(pi), [{ k: 'band', x: Lx, y: hov.r.y + pb, w: pi, h: hov.r.h - 2 * pb }], [Lx + pi / 2, hov.r.y + pb + 2], 'u'),
    z('--sqs-option-height', 'measure', G.px(sel.r.h), [{ k: 'dim', x1: Lx - 15, y1: sel.r.y, x2: Lx - 15, y2: sel.r.y + sel.r.h, t: 4 }], [Lx - 15, sel.r.y + sel.r.h], 'u'),
  ] }
})()`

// the six states of the closed field: the real field and, below it, the variables of that state
const stateTiles = [
  { name: 'Hover', body: closedField, state: 'hover', rows: [['--sqs-border-color-hover', 'border', 'G.c(s, \'var(--_sqs-border-color-hover)\')']] },
  { name: 'Focus', body: closedField, state: 'focus', rows: [['--sqs-focus-ring', 'ring', 'G.c(s, \'var(--_sqs-accent)\')'], ['--sqs-focus-offset', 'distance', 'G.px(parseFloat(getComputedStyle(s).outlineOffset))']] },
  { name: 'Open', body: closedField, state: 'open', rows: [['--sqs-border-color-open', 'border', 'G.c(s, \'var(--_sqs-border-color-open)\')']] },
  { name: 'Error', body: '<select class="sqs" id="s" aria-label="Required" aria-invalid="true"><option value="">Please choose …</option><option>Red squirrel</option></select>', rows: [['--sqs-invalid', 'border and ring', 'G.c(s, \'var(--_sqs-invalid)\')'], ['--sqs-invalid-ring', 'ring shape', '\'inset 0 0 0 1px\'']] },
  { name: 'Disabled', body: '<select class="sqs" id="s" aria-label="Locked" disabled><option>Grey squirrel</option></select>', rows: [['--sqs-border-color-disabled', 'border', 'G.c(s, \'var(--_sqs-border-color-disabled)\')'], ['--sqs-bg-disabled', 'background', 'G.c(s, \'var(--_sqs-bg-disabled)\')'], ['--sqs-text-disabled', 'text', 'G.c(s, \'var(--_sqs-text-disabled)\')']] },
  { name: 'Nothing chosen', body: '<select class="sqs" id="s" aria-label="Optional"><option value="" selected>Please choose …</option><option>Red squirrel</option></select>', rows: [['--sqs-placeholder-text', 'text', 'G.c(s, \'var(--_sqs-placeholder)\')']] },
]

/**
 * @typedef {{ v: string, kind: 'color' | 'measure' | 'other', val: string, shapes: any[], dot: number[], dir: 'u' | 'd' | 'r' }} Zone
 * @typedef {{ name?: string, body: string, state?: string, geo: string, scale: number, lanes?: number[] }} Tile
 */
/** @type {{ id: string, title: string, intro: string, alt: string, tiles: Tile[] }[]} */
const figures = [
  {
    id: 'field-color', title: 'Field: colors', intro: 'The field itself is untouched. Each line ends on the part that the color paints.',
    alt: 'A closed select field showing Grey squirrel. Lines lead from the field, its text and its border to labels with the variable name and the current color.',
    tiles: [{ body: closedField, geo: 'field-color', scale: 2.4 }],
  },
  {
    id: 'field-space', title: 'Field: space and size', intro: 'Tinted areas and dimension lines show lengths, with the current value at the name.',
    alt: 'A closed select field with its height, the space above and below the text, the text size and the space at the start marked in orange, each with its variable and current value.',
    tiles: [{ body: closedField, geo: 'field-space', scale: 2.4 }],
  },
  {
    id: 'field-shape', title: 'Field: corners, border and gap', intro: 'The gap keeps text and arrow apart. Corners and border follow the same redline.',
    alt: 'A closed select field with the corner radius, the gap between the text and the arrow and the border width marked in orange, each with its variable and current value.',
    tiles: [{ body: closedField, geo: 'field-shape', scale: 2.4 }],
  },
  {
    id: 'arrow', title: 'The arrow', intro: 'The arrow drawn at five times its size. While the list is open it can be a different arrow.',
    alt: 'The arrow of a closed select field at five times its size, with its height, width and distance from the edge as dimension lines and its color and image as labels. Below it the arrow while the list is open, set to an example arrow that points up.',
    tiles: [
      { name: 'Closed', body: closedField, geo: 'arrow-closed', scale: 5, lanes: [1, 1] },
      { name: 'Open, with an example arrow set', body: `${openArrow}<style>#s::picker(select) { opacity: 0; }</style>`, state: 'open', geo: 'arrow-open', scale: 5, lanes: [1, 1] },
    ],
  },
  { id: 'states', title: 'Field: states', intro: 'The real field in each state, and the variables that set it.', alt: '', tiles: [] },
  {
    id: 'list-color', title: 'Open list: colors', intro: 'The list is a box under the field.',
    alt: 'The open list under its field. Lines lead from the border and the background of the list and from its shadow to labels with the variable name and the current value.',
    tiles: [{ body: closedField, state: 'open', geo: 'list-color', scale: 2 }],
  },
  {
    id: 'list-space', title: 'Open list: space and shape', intro: 'The gap to the field, the corners, the border and the space inside the list.',
    alt: 'The open list under its field with the gap to the field, the corner radius, the border width and the space between the border and the options marked in orange, each with its variable and current value.',
    tiles: [{ body: closedField, state: 'open', geo: 'list-space', scale: 2 }],
  },
  {
    id: 'limits', title: 'Open list: size limits', intro: 'The list grows with its options up to these limits. Each line is as long as the limit allows.',
    alt: 'The open list with three dimension lines drawn at the length of its limits: the maximum width, the minimum width and the maximum height.',
    tiles: [{ body: closedField, state: 'open', geo: 'limits', scale: 0.8 }],
  },
  {
    id: 'options-color', title: 'Options: colors', intro: 'Two rows and a group label of the list, enlarged: one row under the pointer, one checked.',
    alt: 'Two option rows of the open list under a group label, enlarged: the first under the pointer, the second checked. Lines lead from the group label, the text and background of both rows and the checkmark to labels with the variable name and the current color.',
    tiles: [{ body: optionRows, state: 'open', geo: 'options-color', scale: 2 }],
  },
  {
    id: 'options-space', title: 'Options: space and shape', intro: 'The same rows: their corners, the space inside them, the checkmark size and the row height.',
    alt: 'The same two option rows with the corner radius, the space inside a row, the checkmark size and the row height marked in orange, each with its variable and current value.',
    tiles: [{ body: optionRows, state: 'open', geo: 'options-space', scale: 2 }],
  },
]

/** @type {Map<string, string>} */
const stored = new Map()

/** Opens the scene in the state of the tile and measures it with `geo`, in both color schemes. */
async function shoot(/** @type {import('@playwright/test').Browser} */ browser, /** @type {{ body: string, state?: string }} */ tile, /** @type {string} */ file, /** @type {string} */ geo, /** @type {number} */ scale) {
  /** @type {any} */
  let measured
  /** @type {Record<string, Buffer>} */
  const shots = {}
  for (const scheme of /** @type {const} */ (['light', 'dark'])) {
    const context = await browser.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: Math.min(16, Math.max(2, Math.ceil(2 * scale))), colorScheme: scheme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.setContent(scene(scheme, tile.body))
    const select = page.locator('#s')
    if (tile.state === 'open') {
      await select.click()
      // the pointer rests on the first option, so one row shows its hover color
      await page.locator('option').first().hover()
    } else if (tile.state === 'hover') {
      await select.hover()
    } else if (tile.state === 'focus') {
      await page.keyboard.press('Tab')
    } else {
      await page.mouse.move(2, 2)
    }
    await page.waitForTimeout(300)
    const result = await page.evaluate(geo)
    const c = result.clip
    const clip = { x: Math.floor(c.x), y: Math.floor(c.y), width: Math.ceil(c.w), height: Math.ceil(c.h) }
    shots[scheme] = await page.screenshot({ clip })
    measured ??= { ...result, clip }
    await context.close()
  }
  const key = createHash('sha1').update(shots.light).update(shots.dark).digest('hex')
  if (!stored.has(key)) {
    stored.set(key, file)
    for (const scheme of ['light', 'dark']) writeFileSync(`${imgDir}/${file}-${scheme}.png`, shots[scheme])
  }
  measured.file = stored.get(key)
  return measured
}

const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10

/** Spreads label positions so that they keep a distance, in the order of their wanted positions. */
function spread(/** @type {number[]} */ wanted, /** @type {number} */ gap, /** @type {number} */ min, /** @type {number} */ max) {
  const order = wanted.map((y, i) => i).sort((a, b) => wanted[a] - wanted[b] || a - b)
  const y = order.map(i => Math.max(wanted[i], min))
  for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + gap)
  for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], i === y.length - 1 ? max : y[i + 1] - gap)
  /** @type {number[]} */
  const out = []
  for (const [k, i] of order.entries()) out[i] = y[k]
  return out
}

/** The shapes of a zone in display pixels. */
function shapesSvg(/** @type {any[]} */ shapes, /** @type {(x: number, y: number) => number[]} */ at, /** @type {number} */ scale) {
  return shapes.map(s => {
    switch (s.k) {
    case 'band': {
      const [x, y] = at(s.x, s.y)
      return `<rect class="s-band"${s.a ? ` style="--a:${s.a}"` : ''} x="${f1(x)}" y="${f1(y)}" width="${f1(s.w * scale)}" height="${f1(s.h * scale)}"/>`
    }
    case 'sector': {
      const [x, y] = at(s.cx, s.cy)
      const r = s.r * scale
      return `<path class="s-band" d="M${f1(x)} ${f1(y)}V${f1(y - r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x + r)} ${f1(y)}Z"/><path class="s-dim" d="M${f1(x)} ${f1(y - r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x + r)} ${f1(y)}"/>`
    }
    case 'dim': {
      const [x1, y1] = at(s.x1, s.y1)
      const [x2, y2] = at(s.x2, s.y2)
      const t = (s.t ?? 5) * Math.min(scale, 2)
      const horizontal = Math.abs(y1 - y2) < 0.01
      const ticks = horizontal ? `M${f1(x1)} ${f1(y1 - t)}v${f1(2 * t)}M${f1(x2)} ${f1(y2 - t)}v${f1(2 * t)}` : `M${f1(x1 - t)} ${f1(y1)}h${f1(2 * t)}M${f1(x2 - t)} ${f1(y2)}h${f1(2 * t)}`
      return `<path class="s-dim" d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}${ticks}"/>`
    }
    default: throw new Error(`unknown shape ${s.k}`)
    }
  }).join('')
}

/** One svg for one tile. Leaders leave the picture upward, downward or to the right, in lanes, and end at labels (wide) or numbers (narrow). */
function tileSvg(/** @type {any} */ m, /** @type {number} */ scale, /** @type {Record<string, number>} */ numbers, /** @type {boolean} */ wide, /** @type {number[]} */ lanes = [0, 0]) {
  const { clip, zones } = m
  const sw = clip.width * scale
  const sh = clip.height * scale
  const gap = wide ? 40 : 40
  /** @type {Zone[]} */
  const ups = zones.filter((/** @type {Zone} */ zone) => zone.dir === 'u').sort((/** @type {Zone} */ a, /** @type {Zone} */ b) => a.dot[0] - b.dot[0])
  /** @type {Zone[]} */
  const downs = zones.filter((/** @type {Zone} */ zone) => zone.dir === 'd').sort((/** @type {Zone} */ a, /** @type {Zone} */ b) => b.dot[0] - a.dot[0])
  /** @type {Zone[]} */
  const sides = zones.filter((/** @type {Zone} */ zone) => zone.dir === 'r')
  const padTop = Math.max(ups.length, lanes[0]) * gap
  const padBottom = Math.max(downs.length, lanes[1]) * gap
  const body = Math.max(sh, sides.length * gap)
  const y0 = padTop + (body - sh) / 2
  const th = padTop + body + padBottom
  const column = Math.ceil(Math.max(...zones.map((/** @type {Zone} */ zone) => Math.max(zone.v.length * 7.6, Math.min(zone.val.length, 26) * 6.4))) + 56)
  const tw = sw + (wide ? column : 34)
  const at = (/** @type {number} */ x, /** @type {number} */ y) => [(x - clip.x) * scale, (y - clip.y) * scale + y0]
  const lx = sw + (wide ? 24 : 17)
  /** @type {Map<Zone, number>} */
  const ys = new Map()
  for (const [k, zone] of ups.entries()) ys.set(zone, (k + 0.5) * gap)
  for (const [k, zone] of downs.entries()) ys.set(zone, padTop + body + (k + 0.5) * gap)
  const spreadY = spread(sides.map(zone => at(zone.dot[0], zone.dot[1])[1]), gap, padTop + gap / 2, padTop + body - gap / 2)
  for (const [k, zone] of sides.entries()) ys.set(zone, spreadY[k])
  const groups = zones.map((/** @type {Zone} */ zone) => {
    const dot = at(zone.dot[0], zone.dot[1])
    const y = ys.get(zone) ?? 0
    const points = zone.dir === 'r' ? [dot, [sw + 6, dot[1]], [lx - 8, y]] : [dot, [dot[0], y], [lx - 8, y]]
    const line = points.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ')
    const shapes = zone.kind === 'measure' ? shapesSvg(zone.shapes, at, scale) : ''
    let tag
    if (wide) {
      const mark = zone.kind === 'color'
        ? `<circle class="sw" cx="7" cy="0" r="7" fill="${zone.val}"/>`
        : '<rect class="bar" x="0" y="-13" width="3" height="26" rx="1.5"/>'
      const value = zone.val.length > 26 ? `${zone.val.slice(0, 24)}…` : zone.val
      tag = `<g class="lab" transform="translate(${f1(lx)} ${f1(y)})">${mark}<text class="nm" x="20" y="-3">${esc(zone.v)}</text><text class="vl" x="20" y="12">${esc(value)}</text></g>`
    } else {
      tag = `<g class="num" transform="translate(${f1(lx)} ${f1(y)})"><g class="ni"><circle r="10"/><text dominant-baseline="central" text-anchor="middle">${numbers[zone.v]}</text></g></g>`
    }
    return `<g class="z k-${zone.kind === 'measure' ? 'measure' : 'plain'}" data-v="${zone.v}">${shapes}<polyline class="lead" points="${line}"/><circle class="dot" cx="${f1(dot[0])}" cy="${f1(dot[1])}" r="3"/>${tag}</g>`
  }).join('')
  return { svg: `<svg class="${wide ? 'w' : 'n'}" viewBox="0 0 ${f1(tw)} ${f1(th)}" aria-hidden="true" focusable="false">${groups}</svg>`, th, y0, sw, tw }
}

const key = (/** @type {Set<string>} */ kinds) => `<p class="anat-key">${kinds.has('measure') ? '<span><i class="kb"></i>Orange shows lengths and spaces.</span>' : ''}${kinds.has('color') ? '<span><i class="kc"></i>Grey lines lead to colors.</span>' : ''}</p>`

rmSync(imgDir, { recursive: true, force: true })
mkdirSync(imgDir, { recursive: true })
const browser = await chromium.launch()
/** @type {string[]} */
const html = []
/** @type {Set<string>} */
const placed = new Set()
let count = 0

for (const figure of figures) {
  if (figure.id === 'states') {
    /** @type {string[]} */
    const tiles = []
    for (const [index, tile] of stateTiles.entries()) {
      const geo = `(() => { ${common}
        const s = document.getElementById('s'), b = G.r(s)
        return { clip: { x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 }, zones: [], rows: [${tile.rows.map(([v, what, expr]) => `[${JSON.stringify(v)}, ${JSON.stringify(what)}, ${expr}]`).join(', ')}] }
      })()`
      const m = await shoot(browser, tile.state === 'open' ? { ...tile, body: `${tile.body}<style>#s::picker(select) { opacity: 0; }</style>` } : tile, `state-${index + 1}`, geo, 1.5)
      const rows = m.rows.map((/** @type {string[]} */ [v, what, val]) => {
        if (!byName[v]) throw new Error(`not in variables.json: ${v}`)
        if (placed.has(v)) throw new Error(`placed twice: ${v}`)
        placed.add(v)
        count++
        const swatch = /^#[0-9a-f]{6}$/.test(val) ? `<span class="sw" style="background:${val}"></span>` : '<span class="sw none"></span>'
        return `<li>${swatch}<span class="t"><a href="#${v.slice(2)}"><code>${v}</code></a><span class="d">${esc(what)} · ${esc(val)}</span></span></li>`
      }).join('')
      const { width, height } = m.clip
      tiles.push(`<div class="st-tile"><h4>${esc(tile.name)}</h4><picture><source srcset="../assets/anatomy/${m.file}-dark.png" media="(prefers-color-scheme: dark)" width="${width}" height="${height}"><img src="../assets/anatomy/${m.file}-light.png" alt="The field, ${esc(tile.name.toLowerCase())}" width="${width}" height="${height}" loading="lazy" decoding="async"></picture><ul class="st-rows">${rows}</ul></div>`)
    }
    html.push(`<figure class="anat anat-states" id="anatomy-states" aria-labelledby="anatomy-states-h"><figcaption><h3 id="anatomy-states-h">${esc(figure.title)}</h3><p>${esc(figure.intro)}</p></figcaption><div class="st-grid">${tiles.join('')}</div></figure>`)
    continue
  }
  /** @type {string[]} */
  const tileHtml = []
  /** @type {string[]} */
  const items = []
  /** @type {Set<string>} */
  const kindSet = new Set()
  let number = 0
  for (const [index, tile] of figure.tiles.entries()) {
    const m = await shoot(browser, tile, `${figure.id}-${index + 1}`, geometry[tile.geo], tile.scale)
    m.zones = [
      ...m.zones.filter((/** @type {Zone} */ zone) => zone.dir === 'u').sort((/** @type {Zone} */ a, /** @type {Zone} */ b) => a.dot[0] - b.dot[0]),
      ...m.zones.filter((/** @type {Zone} */ zone) => zone.dir === 'r').sort((/** @type {Zone} */ a, /** @type {Zone} */ b) => a.dot[1] - b.dot[1]),
      ...m.zones.filter((/** @type {Zone} */ zone) => zone.dir === 'd').sort((/** @type {Zone} */ a, /** @type {Zone} */ b) => b.dot[0] - a.dot[0]),
    ]
    const numbers = /** @type {Record<string, number>} */ ({})
    for (const zone of m.zones) {
      if (!byName[zone.v]) throw new Error(`not in variables.json: ${zone.v}`)
      if (placed.has(zone.v)) throw new Error(`placed twice: ${zone.v}`)
      placed.add(zone.v)
      numbers[zone.v] = ++number
      kindSet.add(zone.kind === 'measure' ? 'measure' : 'color')
      count++
      items.push(`<li data-v="${zone.v}"><span class="n">${number}</span><a href="#${zone.v.slice(2)}"><code>${zone.v}</code></a><span class="d">${esc(sentence(zone.v))}</span></li>`)
    }
    const wide = tileSvg(m, tile.scale, numbers, true, tile.lanes)
    const narrow = tileSvg(m, tile.scale, numbers, false, tile.lanes)
    const style = `--sw:${f1(wide.sw)};--tw:${f1(wide.tw)};--thw:${f1(wide.th)};--y0w:${f1(wide.y0)};--twn:${f1(narrow.tw)};--thn:${f1(narrow.th)};--y0n:${f1(narrow.y0)}`
    const { width, height } = m.clip
    tileHtml.push(`<div class="anat-tile" style="${style}">${tile.name ? `<p class="anat-name">${esc(tile.name)}</p>` : ''}<div class="anat-box"><picture><source srcset="../assets/anatomy/${m.file}-dark.png" media="(prefers-color-scheme: dark)" width="${width}" height="${height}"><img src="../assets/anatomy/${m.file}-light.png" alt="" width="${width}" height="${height}" loading="lazy" decoding="async"></picture>${wide.svg}${narrow.svg}</div></div>`)
  }
  html.push(`<figure class="anat${figure.id === 'arrow' ? ' anat-pair' : ''}" id="anatomy-${figure.id}" aria-labelledby="anatomy-${figure.id}-h"><figcaption><h3 id="anatomy-${figure.id}-h">${esc(figure.title)}</h3><p>${esc(figure.intro)}</p>${key(kindSet)}</figcaption>`
    + `<div class="anat-tiles" role="img" aria-label="${esc(figure.alt)}">${tileHtml.join('')}</div><ul class="anat-legend">${items.join('')}</ul></figure>`)
}
await browser.close()

const missing = variables.map((/** @type {{ name: string }} */ item) => item.name).filter((/** @type {string} */ name) => !placed.has(name) && !(name in noPlace))
const extra = Object.keys(noPlace).filter(name => placed.has(name) || !byName[name])
if (missing.length || extra.length) {
  console.error([...missing.map((/** @type {string} */ name) => `no place and no reason: ${name}`), ...extra.map(name => `listed as placeless but wrong: ${name}`)].join('\n'))
  process.exit(1)
}
html.push(`<div class="anat-noplace"><h3>Without a place in the pictures</h3><ul>${Object.entries(noPlace).map(([name, why]) => `<li><a href="#${name.slice(2)}"><code>${name}</code></a> ${esc(why)}</li>`).join('')}</ul></div>`)
writeFileSync(outHtml, `${html.join('\n')}\n`)
console.log(`${count} places, ${Object.keys(noPlace).length} without a place, ${outHtml}`)
