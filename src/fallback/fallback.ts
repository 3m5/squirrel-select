// loads the skin only where the select cannot be styled open, but popover and anchor positioning exist
const key = Symbol.for('squirrel-select/fallback')
const doc = typeof document === 'undefined' ? undefined : document as Document & { [key]?: true }

if (doc && !doc[key] && typeof CSS !== 'undefined' && !CSS.supports('appearance', 'base-select') &&
    CSS.supports('position-anchor: --a') && 'showPopover' in HTMLElement.prototype) {
  doc[key] = true
  const fine = matchMedia('(hover: hover) and (pointer: fine)')
  const load = () => fine.matches && import('./fallback-skin.js')
  if (!load()) fine.addEventListener('change', load, { once: true })
}

export {}
