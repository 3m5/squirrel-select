# CSS variables

Every CSS variable SquirrelSelect reads, with its default in light and dark mode and where it takes effect. How to set them: [Theming](theming.html).

"Fully styled" means Chrome, Edge and Safari 27+ with a mouse or trackpad. "Field styled" means Firefox, Safari 17.5 to 26, Chrome and Edge 123 to 134, and touch devices, where the open list comes from the system. See [How it works](how-it-works.html).

## I want to …

<!-- variables:recipes -->

## Each variable

Every card shows the default on the left and the variable turned up on the right.

<!-- variables:cards -->

## Reference table

<!-- variables:table -->

Write lengths with a unit: `0px`, not `0`. Some values have a minimum, such as `24px` for `--sqs-height`, and a bare `0` makes the whole value invalid, so the minimum is lost.

If you change colors, check the contrast in light and dark: text at least 4.5:1 on field and list, border and focus ring at least 3:1 against field and page.

## List boxes

List boxes, selects with `multiple` or a `size` greater than 1, read these variables:

- `--sqs-surface` for the background, not `--sqs-bg`
- `--sqs-text`, `--sqs-muted`, `--sqs-border`, `--sqs-border-hover`, `--sqs-border-width`, `--sqs-invalid`
- `--sqs-list-radius` for the corners, by default `--sqs-radius` capped at `.75em`
- `--sqs-accent` for the bar at checked options and for the focus ring
- `--sqs-selected` and `--sqs-hover` for the rows
- `--sqs-option-padding-block` for the row height
- `--sqs-focus-ring`, `--sqs-focus-offset`, `--sqs-font-size`, `--sqs-list-max-height`

The arrow, height, padding and gap variables only apply to the field. Safari ignores colors and padding on options, so `--sqs-selected`, `--sqs-hover` and `--sqs-option-padding-block` have no effect there.
