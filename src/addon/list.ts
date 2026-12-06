declare const SQS_LIST_CSS: string

let count = 0
let sheet: CSSStyleSheet | undefined

// adopted instead of a <link>, so there is no second file to resolve and no inline style for a CSP to block
export function adoptListStyles () {
  if (sheet) return
  sheet = new CSSStyleSheet()
  sheet.replaceSync(SQS_LIST_CSS)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
}

// same order as the accessible name of the select: aria-labelledby, aria-label, labels, title
function name (select: HTMLSelectElement, list: HTMLElement, id: string) {
  const by = select.getAttribute('aria-labelledby')
  const label = select.getAttribute('aria-label')
  const labels = [...select.labels].map((l, k) => (l.id ||= `${id}-label${k}`)).join(' ')
  if (by || (!label && labels)) list.setAttribute('aria-labelledby', by || labels)
  else if (label || select.title) list.setAttribute('aria-label', label || select.title)
}

// a listbox that mirrors the select; nothing in it takes focus, the select keeps focus and keyboard
export function buildList (select: HTMLSelectElement) {
  const id = select.id || `sqs-fb-${++count}`
  const list = document.createElement('div')
  list.className = 'sqs-fb-list'
  list.id = `${id}-fb-list`
  list.popover = 'manual'
  list.setAttribute('role', 'listbox')
  name(select, list, id)

  let group: HTMLOptGroupElement | null = null
  let parent: HTMLElement = list
  for (const option of select.querySelectorAll<HTMLOptionElement | HTMLHRElement>('option, hr')) {
    if (option.hidden) continue
    const g = option.parentElement instanceof HTMLOptGroupElement ? option.parentElement : null
    if (g !== group) {
      parent = list
      if (g) {
        parent = document.createElement('div')
        parent.setAttribute('role', 'group')
        const head = document.createElement('div')
        head.className = 'sqs-fb-group'
        head.id = `${list.id}-g${list.children.length}`
        head.textContent = g.label
        parent.setAttribute('aria-labelledby', head.id)
        parent.append(head)
        list.append(parent)
      }
      group = g
    }
    // ARIA allows only options and groups in a listbox, so the line is decoration, as the native one is to Firefox
    if (option instanceof HTMLHRElement) {
      parent.append(Object.assign(document.createElement('div'), { className: 'sqs-fb-separator', ariaHidden: 'true' }))
      continue
    }
    const item = document.createElement('div')
    item.className = 'sqs-fb-option'
    item.setAttribute('role', 'option')
    item.dataset.index = String(option.index)
    item.setAttribute('aria-selected', String(option.selected))
    if (option.disabled || g?.disabled) item.setAttribute('aria-disabled', 'true')
    if (option.value === '') item.dataset.empty = ''
    for (const a of ['dir', 'lang']) if (option.hasAttribute(a)) item.setAttribute(a, option.getAttribute(a)!)
    // Firefox keeps icons and hints of an option in the DOM, so they can be copied; a label attribute wins, as in native lists
    if (option.hasAttribute('label')) item.textContent = option.label
    else item.append(...[...option.childNodes].map(n => n.cloneNode(true)))
    for (const el of item.querySelectorAll('[id]')) el.removeAttribute('id')
    parent.append(item)
  }
  return list
}

// the anchor name goes through the CSSOM, which a style-src CSP allows, unlike style attributes;
// anchor-name is a list, so a name the page gave the select stays; returns a function that undoes it
export function showList (select: HTMLSelectElement, list: HTMLElement) {
  const own = `--sqs-fb-${++count}`
  const before = select.style.getPropertyValue('anchor-name')
  const names = getComputedStyle(select).getPropertyValue('anchor-name')
  select.style.setProperty('anchor-name', names === 'none' ? own : `${names}, ${own}`)
  list.style.setProperty('position-anchor', own)
  list.showPopover()
  // scroll only the list; scrollIntoView could move the page
  const chosen = list.querySelector<HTMLElement>('[aria-selected="true"]')
  if (chosen) list.scrollTop = chosen.offsetTop - (list.clientHeight - chosen.offsetHeight) / 2
  return () => {
    if (before) select.style.setProperty('anchor-name', before)
    else select.style.removeProperty('anchor-name')
    if (!select.getAttribute('style')) select.removeAttribute('style')
  }
}

export function commit (select: HTMLSelectElement, index: number) {
  if (select.selectedIndex === index) return
  select.selectedIndex = index
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
}
