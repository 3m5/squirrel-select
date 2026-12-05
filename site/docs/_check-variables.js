(() => {
  const known = new Set(__KNOWN__)
  const renamed = __RENAMED__
  const colors = new Set(__COLORS__)
  const lengths = new Set(__LENGTHS__)
  const found = []
  const check = (where, name, value) => {
    value = value.trim()
    const say = problem => found.push({ where, variable: name, value, problem })
    if (!known.has(name)) say(renamed[name] ? `renamed in 1.0, use ${renamed[name]}` : 'not a SquirrelSelect variable')
    else if (colors.has(name) && !CSS.supports('color', value)) say('not a color (a shorthand such as "1px solid red" does not belong here)')
    else if (lengths.has(name) && value.split(/\s+/).includes('0')) say('a length needs a unit, write 0px')
    else if (name === '--sqs-invalid-ring' && value.split(/\s+/).some(part => CSS.supports('color', part) && !/^[\d.-]/.test(part) && part !== 'inset')) say('takes a shape only, the color is --sqs-invalid')
  }
  const walk = (rules, where) => {
    for (const rule of rules) {
      if (rule.style) for (const name of rule.style) if (name.startsWith('--sqs-')) check(rule.selectorText ?? where, name, rule.style.getPropertyValue(name))
      if (rule.cssRules) walk(rule.cssRules, where)
    }
  }
  for (const sheet of document.styleSheets) {
    try { walk(sheet.cssRules, sheet.href ?? 'style element') } catch { /* a stylesheet from another origin cannot be read */ }
  }
  for (const element of document.querySelectorAll('[style*="--sqs-"]')) {
    for (const name of element.style) if (name.startsWith('--sqs-')) check(`${element.localName} style attribute`, name, element.style.getPropertyValue(name))
  }
  found.length ? console.table(found) : console.log('SquirrelSelect: no problems found in the variables')
  return found
})()
