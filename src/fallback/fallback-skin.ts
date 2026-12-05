import { adoptListStyles, buildList, commit, showList } from '../addon/list.ts'
import { copyTokens } from '../addon/tokens.ts'

// the select stays the object for focus, keyboard, screen readers and touch; only a real mouse click shows this list
const fine = matchMedia('(hover: hover) and (pointer: fine)')
// keys that open or change a closed select carry on in the native picker
const handover = new Set(['ArrowDown', 'ArrowUp', ' ', 'F4', 'PageUp', 'PageDown', 'Home', 'End'])
// Enter would submit the form in WebKit, Escape would close an open <dialog>
const swallow = new Set(['Enter', 'Escape'])
let current: { select: HTMLSelectElement, box: HTMLElement } | null = null
let mouse: EventTarget | null = null
let warned = false

function field (select: HTMLSelectElement) {
  return fine.matches && !select.disabled && select.size <= 1 &&
    select.matches('.sqs:not([multiple], [data-sqs-search])') && getComputedStyle(select).appearance === 'none'
}

function close () {
  if (!current) return
  current.select.removeAttribute('data-sqs-open')
  current.box.remove()
  current = null
}

function open (select: HTMLSelectElement) {
  const box = document.createElement('div')
  box.className = 'sqs-fb'
  if (!copyTokens(select, box)) {
    if (!warned) console.warn('squirrel-select: the fallback needs squirrel-select.css of the same version')
    warned = true
    return false
  }
  adoptListStyles()
  const list = buildList(select)
  list.addEventListener('mousedown', e => e.preventDefault())
  list.addEventListener('click', e => {
    const item = (e.target as Element).closest<HTMLElement>('.sqs-fb-option:not([aria-disabled])')
    if (!item) return
    commit(select, Number(item.dataset.index))
    close()
  })
  box.append(list)
  select.after(box)
  select.setAttribute('data-sqs-open', '')
  showList(select, list)
  current = { select, box }
  return true
}

// only a mouse pointerdown right before counts; touch and assistive technology send a mousedown without it
document.addEventListener('pointerdown', e => {
  mouse = e.pointerType === 'mouse' && e.button === 0 ? e.target : null
}, true)

document.addEventListener('mousedown', e => {
  const target = e.target as Element
  const select = target.closest?.('select')
  const fromMouse = mouse === target && e.button === 0
  mouse = null
  if (current && !current.box.contains(target)) {
    const same = current.select === select
    close()
    if (same && fromMouse) return e.preventDefault()
  }
  if (!select || !fromMouse || !field(select)) return
  select.focus({ preventScroll: true, focusVisible: false })
  if (open(select)) e.preventDefault()
}, true)

document.addEventListener('keydown', e => {
  if (!current) return
  const { select } = current
  const key = e.altKey && e.key === 'ArrowDown' ? 'ArrowDown' : e.key
  close()
  if (swallow.has(key)) e.preventDefault()
  else if (e.target === select && handover.has(key)) {
    e.preventDefault()
    try { select.showPicker() } catch { /* the select stays focused and usable */ }
  }
}, true)

// close only when the field moves: the page or a container around the select scrolls
document.addEventListener('scroll', e => {
  const target = e.target === document ? document.documentElement : e.target as Element
  if (current && !current.box.contains(target) && target.contains(current.select)) close()
}, true)

document.addEventListener('focusout', e => {
  if (current && e.target === current.select) close()
}, true)
