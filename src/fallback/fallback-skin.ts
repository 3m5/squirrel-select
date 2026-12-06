import { adoptListStyles, buildList, commit, showList } from '../addon/list.ts'
import { copyTokens } from '../addon/tokens.ts'

// the select stays the object for focus, keyboard, screen readers and touch; only a real mouse click shows this list
const fine = matchMedia('(hover: hover) and (pointer: fine)')
const dark = matchMedia('(prefers-color-scheme: dark)')
// keys that open or change a closed select carry on in the native picker
const handover = new Set(['ArrowDown', 'ArrowUp', ' ', 'F4', 'PageUp', 'PageDown', 'Home', 'End'])
// Enter would submit the form in WebKit, Escape would close an open <dialog>
const swallow = new Set(['Enter', 'Escape'])
// a modifier alone changes nothing; Control also stops screen reader speech
const modifiers = new Set(['Shift', 'Control', 'Alt', 'Meta'])
let current: { select: HTMLSelectElement, box: HTMLElement, done: () => void } | null = null
let mouse: EventTarget | null = null
let warned = false

function field (select: HTMLSelectElement) {
  return fine.matches && !select.disabled && select.size <= 1 &&
    select.matches('.sqs:not([multiple], [data-sqs-search])') && getComputedStyle(select).appearance === 'none'
}

function close () {
  if (!current) return
  current.done()
  current.select.removeAttribute('data-sqs-open')
  current.box.remove()
  current = null
}

function open (select: HTMLSelectElement, press: MouseEvent) {
  const box = document.createElement('div')
  box.className = 'sqs-fb'
  if (!copyTokens(select, box)) {
    if (!warned) console.warn('squirrel-select: the fallback needs squirrel-select.css of the same version')
    warned = true
    return false
  }
  adoptListStyles()
  const list = buildList(select)
  const choose = (e: Event) => {
    const item = (e.target as Element).closest<HTMLElement>('.sqs-fb-option:not([aria-disabled])')
    const { button, clientX, clientY } = e as MouseEvent
    // the release of the opening click can land on the list when it covers the field; only a drag counts
    if (!item || button || (e.type === 'mouseup' && Math.hypot(clientX - press.clientX, clientY - press.clientY) < 4)) return
    if (select.isConnected) commit(select, Number(item.dataset.index))
    close()
  }
  list.addEventListener('mousedown', e => e.preventDefault())
  // mouseup also takes a press on the field that is dragged onto an option, as the native list does
  list.addEventListener('mouseup', choose)
  list.addEventListener('click', choose)
  box.append(list)
  select.after(box)
  select.setAttribute('data-sqs-open', '')
  const undo = showList(select, list)
  // the list is a copy: if the options change, the select leaves the page or the form resets, the copy is wrong
  const watch = new MutationObserver(close)
  watch.observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'label', 'value', 'selected', 'multiple', 'size'] })
  if (select.parentNode) watch.observe(select.parentNode, { childList: true })
  select.form?.addEventListener('reset', close)
  // the copied values follow a theme switch on the root or the body, or of the system; deeper changes wait for the next open,
  // since watching the whole document costs every page change a full copy
  const refresh = () => copyTokens(select, box)
  const theme = new MutationObserver(refresh)
  for (const el of [document.documentElement, document.body]) if (el) theme.observe(el, { attributes: true })
  dark.addEventListener('change', refresh)
  current = {
    select,
    box,
    done () {
      watch.disconnect()
      theme.disconnect()
      dark.removeEventListener('change', refresh)
      select.form?.removeEventListener('reset', close)
      undo()
    },
  }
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
  if (open(select, e)) e.preventDefault()
}, true)

document.addEventListener('keydown', e => {
  if (!current || modifiers.has(e.key)) return
  const { select } = current
  const key = e.altKey && e.key === 'ArrowDown' ? 'ArrowDown' : e.key
  close()
  if (swallow.has(key)) e.preventDefault()
  // without showPicker on the select (Safari) the key goes on and the browser opens its own list
  else if (e.target === select && handover.has(key) && typeof select.showPicker === 'function') {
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
