// the list is a sibling of the select, so variables set on the select itself would never reach it;
// copy every computed --_sqs-* value instead, so the core's names stay the only contract
const inherited = ['color-scheme', 'direction', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch',
  'font-variant', 'font-feature-settings', 'font-variation-settings', 'letter-spacing', 'word-spacing', 'text-transform']

export function copyTokens (select: HTMLSelectElement, box: HTMLElement) {
  const style = getComputedStyle(select)
  let found = false
  for (const name of style) {
    if (!name.startsWith('--_sqs-')) continue
    box.style.setProperty(name, style.getPropertyValue(name))
    found = true
  }
  for (const name of inherited) box.style.setProperty(name, style.getPropertyValue(name))
  // computed line-height comes back in px; as a factor it scales with the smaller group labels, as it does when inherited
  const factor = parseFloat(style.lineHeight) / parseFloat(style.fontSize)
  box.style.lineHeight = Number.isNaN(factor) ? style.lineHeight : String(factor)
  return found
}
