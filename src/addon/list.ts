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

function labelledBy (select: HTMLSelectElement, id: string) {
  return [...select.labels].map((label, k) => (label.id ||= `${id}-label${k}`)).join(' ') ||
    select.getAttribute('aria-labelledby')
}

// a listbox that mirrors the select; nothing in it takes focus, the select keeps focus and keyboard
export function buildList (select: HTMLSelectElement) {
  const id = select.id || `sqs-fb-${++count}`
  const list = document.createElement('div')
  list.className = 'sqs-fb-list'
  list.id = `${id}-fb-list`
  list.popover = 'manual'
  list.setAttribute('role', 'listbox')
  const names = labelledBy(select, id)
  const label = select.getAttribute('aria-label')
  if (names) list.setAttribute('aria-labelledby', names)
  else if (label) list.setAttribute('aria-label', label)

  let group: HTMLOptGroupElement | null = null
  let parent: HTMLElement = list
  for (const [i, option] of [...select.options].entries()) {
    if (option.hidden) continue
    const g = option.parentElement instanceof HTMLOptGroupElement ? option.parentElement : null
    if (g !== group) {
      parent = list
      if (g) {
        parent = document.createElement('div')
        parent.setAttribute('role', 'group')
        const head = document.createElement('div')
        head.className = 'sqs-fb-group'
        head.id = `${list.id}-g${i}`
        head.textContent = g.label
        parent.setAttribute('aria-labelledby', head.id)
        parent.append(head)
        list.append(parent)
      }
      group = g
    }
    const item = document.createElement('div')
    item.className = 'sqs-fb-option'
    item.setAttribute('role', 'option')
    item.dataset.index = String(i)
    item.setAttribute('aria-selected', String(option.selected))
    if (option.disabled || g?.disabled) item.setAttribute('aria-disabled', 'true')
    if (option.value === '') item.dataset.empty = ''
    // Firefox keeps icons and hints of an option in the DOM, so they can be copied
    item.append(...[...option.childNodes].map(n => n.cloneNode(true)))
    parent.append(item)
  }
  return list
}

// the anchor name goes through the CSSOM, which a style-src CSP allows, unlike style attributes
export function showList (select: HTMLSelectElement, list: HTMLElement) {
  const name = select.style.getPropertyValue('anchor-name') || `--sqs-fb-${++count}`
  select.style.setProperty('anchor-name', name)
  list.style.setProperty('position-anchor', name)
  list.showPopover()
  // scroll only the list; scrollIntoView could move the page
  const chosen = list.querySelector<HTMLElement>('[aria-selected="true"]')
  if (chosen) list.scrollTop = chosen.offsetTop - (list.clientHeight - chosen.offsetHeight) / 2
}

export function commit (select: HTMLSelectElement, index: number) {
  if (select.selectedIndex === index) return
  select.selectedIndex = index
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
}
