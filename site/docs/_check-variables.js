(() => {
  const known = new Set(__KNOWN__)
  const renamed = __RENAMED__
  const colors = new Set(__COLORS__)
  const lengths = new Set(__LENGTHS__)
  const forms = { '--sqs-border-width': 'border-width', '--sqs-list-border-width': 'border-width', '--sqs-padding-block': 'padding-block', '--sqs-list-shadow': 'box-shadow', '--sqs-arrow-image': 'background-image', '--sqs-arrow-image-open': 'background-image' }
  const found = []
  const distance = (a, b) => {
    let row = [...Array(b.length + 1).keys()]
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      row = next
    }
    return row[b.length]
  }
  const closest = name => [...known].map(other => [other, distance(name, other)]).sort((a, b) => a[1] - b[1])[0]
  const bareZero = part => /^[-+]?(\d+\.?\d*|\.\d+)$/.test(part) && Number(part) === 0
  const check = (where, name, value) => {
    value = value.trim()
    const say = problem => found.push({ where, variable: name, value, problem })
    if (!known.has(name)) {
      const [near, steps] = closest(name)
      say(renamed[name] ? `renamed in 1.0, use ${renamed[name]}` : `not a SquirrelSelect variable${steps <= 3 ? `, did you mean ${near}?` : ''}`)
    } else if (/\bvar\(/.test(value)) return
    else if (colors.has(name) && !CSS.supports('color', value)) say('not a color (a shorthand such as "1px solid red" does not belong here)')
    else if (lengths.has(name) && value.split(/\s+/).some(bareZero)) say('a length needs a unit, write 0px')
    else if (lengths.has(name) && value !== 'none' && !CSS.supports('margin-left', value)) say('not a length, it needs a unit such as 10px or .5em')
    else if (forms[name] && value !== 'none' && !CSS.supports(forms[name], value)) say(`not a valid ${forms[name]} value`)
    else if (name === '--sqs-invalid-ring' && CSS.supports('box-shadow', value) && !CSS.supports('box-shadow', `${value} red`)) say('takes a shape only, the color is --sqs-invalid')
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
