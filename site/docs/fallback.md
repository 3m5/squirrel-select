# Fallback script for Firefox

An optional script styles the open list in Firefox and other browsers without `base-select`. The stylesheet needs no JavaScript.

The script loads only where the browser has anchor positioning and popovers. It reacts to a mouse click, and the keyboard opens the system list. Tested: Firefox on Linux. Built for, not yet tested: Chrome and Edge 125 to 134, Safari 26, Firefox on Windows and macOS. Not loaded, so the system list stays: Chrome and Edge 123 to 124, Safari 17.5 to 25, Firefox before 147. Without the script, the stylesheet is complete and those browsers show their own list.

<picture>
<source srcset="../assets/fallback-country-dark.png" media="(prefers-color-scheme: dark)" width="290" height="327">
<img src="../assets/fallback-country-light.png" width="290" height="327" alt="Firefox with the script: the open list is styled like in Chrome, with groups, a checkmark and a dimmed disabled option" decoding="async">
</picture>

The open list in Firefox with the script, taken in Firefox with `npm run docs:fallback-shot:docker`. It uses the same [CSS variables](variables.html) as the list in Chrome. The lines between groups are `<hr>` elements and follow `--sqs-list-border-color`. Without the script, Firefox shows its system list.

## Add it

One line, after the stylesheet. With npm:

```js
import '@3m5-de/squirrel-select/fallback'
```

Or from a CDN. Pin the exact version, the same as for the stylesheet:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@3m5-de/squirrel-select@1.0.0/dist/fallback.js"></script>
```

There are no options and no functions to call. Load the stylesheet and the script from the same version. The script copies the look of the list from the stylesheet by internal names that can change between versions, so with mixed versions the list silently loses its look.

## What it costs

- **Every visitor** loads a small loader, about 0.4 kB gzipped.
- **Only browsers that need it** load the rest, about 3 kB gzipped with its styles, and only on a device with a mouse. Chrome, Edge and Safari 27 with `base-select` load the loader and nothing more. Phones never load the rest.
- **Bundlers** without code splitting put the rest into every bundle, so everyone downloads about 3 kB instead of 0.4 kB. Use the CDN line, or a bundler that splits code at dynamic `import()`.

## What it does

- A click with the mouse on a select opens the styled list under the field, or above it when there is no room. Choosing sets the value and fires `input` and `change`, as the native list does.
- The real `<select>` stays the one you focus and type into. The arrow keys and Space hand over to the native list, even while the styled one is open; whether it opens at once in every browser is not tested. Escape closes only the list, also inside a dialog, and Enter does not submit the form.
- For screen readers the styled list is a named listbox. Touch, keyboard, screen readers and voice control get the native list, as before.
- It styles the list with the same variables as Chrome does. Variables set on the select or on any parent arrive, and the text styles of the select are taken over.
- In forced colors, such as Windows contrast themes, the stylesheet steps back to the native select, and so does the script.

## What it does not do

- **Touch.** On phones and tablets without a mouse, the native picker stays, on purpose.
- **Your own rules on the list.** Rules on `option`, `optgroup`, `::picker(select)`, `::checkmark` and `:open` do not reach the styled list. Only the `--sqs-` variables and the text styles of the select do. Rules on `*`, such as `box-sizing`, reach it like the list in Chrome. The classes the script uses itself are internal, do not style them.
- **Shadow DOM.** Selects inside a shadow root keep the native list.
- **Neighbors.** Selectors such as `select + .hint` do not match while the list is open.
- **Error state after a choice.** After a choice in the styled list, Firefox does not mark the field `:user-invalid` or `:user-valid`, not even after the field loses focus, until someone types or submits. Use `aria-invalid="true"` where the error must show at once.
- **Scrolling.** If the page or a container around the field scrolls, the list closes, also when the field itself stands still, for example in a fixed header. Scrolling inside the list works.
- **Chrome and Edge 125 to 134.** A click on the label of the select opens the native list there.
- **No stylesheet.** Without the stylesheet nothing happens, and there is no warning. A warning appears in the console only when the select has `appearance: none` but the values from the stylesheet are missing, for example with an old version of it.

While it is open, the script writes `anchor-name` and `data-sqs-open` on the select. It gives a label without an `id` an `id` for `aria-labelledby`.

## Security policy

The script runs under `script-src 'self'` and `style-src 'self'`; it needs no inline script and no inline style. The checkmark is a small SVG as a `data:` URL, as in the stylesheet in Chrome. A policy with `default-src 'self'` blocks it and needs `img-src 'self' data:`.

## What we have not tested

Safari 26 and its menu behavior, Chrome and Edge 125 to 134, Firefox on Windows and macOS, and real assistive technology. The automated tests of the script run in Firefox on Linux. In Chromium and WebKit, which have `base-select`, they only check that the script stays out of the way. See [Browser support](browser-support.html).
