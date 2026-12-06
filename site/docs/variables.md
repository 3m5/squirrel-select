# CSS variables

SquirrelSelect has 48 CSS variables. Eleven are enough for most designs, and every other one follows from them until you set it. How to set them: [Theming](theming.html).

Each variable lists where it works. "Styled list" means Chrome, Edge and Safari 27 or later, where the open list is drawn by the browser from your variables. "Fallback script" means the browsers without `base-select` with a mouse, once you add the [optional script](fallback.html). Tested: Firefox on Linux. Built for, not yet tested: Chrome and Edge 125 to 134, Safari 26, Firefox on Windows and macOS. Not loaded, so the system list stays: Chrome and Edge 123 to 124, Safari 17.5 to 25, Firefox before 147. "System list" means the list the browser draws on its own: without the script, and on touch devices. The field looks the same in all three ways; the columns differ only in the open list and in the open and hover states. Firefox's system list takes only the font size from the page. See [How it works](how-it-works.html).

## How the names work

Names read as part, property, state: `list-border-color`, `option-bg-hover`, `border-color-open`.

- **Colors:** `text`, `bg` and everything ending in `-color` are colors. Everything else is a size, an image or a shape.
- **No part means the base value.** `border-color`, `border-width`, `radius` and `text` start the field, and the list and the options take them over as long as they have no name of their own. `list-border-color` changes the list only, `option-text` the options only. Only `bg` is for the field alone, because the list has `list-bg`.
- **Lengths take a unit:** write `0px`, never `0`. Where the stylesheet calculates with a length, a bare `0` makes the whole value invalid and the default is lost; the check at the end of this page finds it.

What follows from what:

| If you set | these follow, until you set them |
|---|---|
| `text` | `option-text`, then `option-text-selected` |
| `border-color` | `border-color-hover`, `border-color-disabled`, `list-border-color` |
| `border-width` | `list-border-width` |
| `radius` | `list-radius` (at most `.75em`), then `option-radius` |
| `muted` | `placeholder-text`, `text-disabled`, `arrow-color` |
| `accent` | `border-color-open`, `checkmark-color`, `option-bg-selected` |
| `padding-inline` | `arrow-inset` |
| `arrow-width` | `arrow-height` (half of it) |
| `arrow-image` | `arrow-image-open` |
| `font-size` | all spacing, the height and the corners, because they are in `em` |

## Where each variable sits

Dimensions are drawn in orange. Under each picture, and on a phone instead of it, the same parts come as a list whose names link to the cards.

<!-- variables:anatomy -->

## I want to …

<!-- variables:recipes -->

## Each variable

Every card shows the default on the left and the variable turned up on the right. Variables of the closed field are live selects, so they follow your light or dark mode; the open list is shown in pictures from Chrome. Search by name or by what you want, or filter by part:

<!-- variables:filter -->

## Start here

Eleven variables: brand, text, borders, size and the list background. Most designs need nothing else.

<!-- variables:cards:1 -->

## Spacing and arrow

Seven variables for how roomy the field is and for the arrow.

<!-- variables:cards:2 -->

## When you need it

The other 30: states, your own arrow, and every detail of the open list.

<!-- variables:cards:3 -->

## Reference table

### Start here

<!-- variables:table:1 -->

### Spacing and arrow

<!-- variables:table:2 -->

### When you need it

<!-- variables:table:3 -->

## Rules and traps

- **Contrast.** If you change colors, check light and dark: text at least 4.5:1 on field and list, border and focus ring at least 3:1 against field and page.
- **Focus.** `--sqs-focus-ring: none` also removes the mark from the options in the list. Keep a visible ring.
- **Error ring.** `--sqs-invalid-ring` is a shape only, such as `inset 0 0 0 2px`. The color is always `--sqs-invalid`. A color in it makes the value invalid.
- **Border width with several values.** `--sqs-border-width: 0 0 1px` is also used by the list. Set `--sqs-list-border-width` to give the list another border.
- **Disabled on a colored page.** `--sqs-bg-disabled` mixes a little text color into `--sqs-bg`. If the field is transparent, set `--sqs-bg-disabled` too.
- **A cue besides color.** The checked option shows a checkmark and a background. If you hide the checkmark with `--sqs-checkmark-size: 0px`, keep the background and make it clearly visible.
- **Group labels.** `--sqs-option-padding-inline` moves the options, not the labels of `optgroup`s.
- **Arrow size.** The arrow width is rounded to an even number of pixels. A larger arrow or inset also makes the space at the end grow, see [Arrow](theming.html#arrow).

## List boxes

List boxes, selects with `multiple` or a `size` greater than 1, are always drawn by the stylesheet in every browser. They read these variables:

<!-- variables:listboxes -->

The arrow, height, padding and gap variables only apply to the field. Safari ignores colors and padding on options in list boxes, so the option colors and `--sqs-option-padding-block` have no effect there.

## Check your variables

A typo in a variable name does nothing and shows no error. Paste this into the console of your page. It lists every `--sqs-` variable it finds in your stylesheets and style attributes that is unknown, was renamed in 1.0, has a bare `0` as a length, or has the wrong kind of value in a color variable or in `--sqs-invalid-ring`. It cannot read stylesheets from other origins.

<!-- variables:check -->
