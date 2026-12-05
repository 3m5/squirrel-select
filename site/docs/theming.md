# Theming

Change the look with CSS variables, or with your own rules. Both work without `!important`, because the whole stylesheet lives in the cascade layer `squirrel`.

Every variable, with a picture, its default and where it works, is in [CSS variables](variables.html). Tasks such as "a line below the field" or "a list as wide as the field" are solved there under [I want to …](variables.html#i-want-to).

## Where to set variables

Set them on the select, or on any ancestor. The stylesheet only reads them and never declares them, so a value on a parent always arrives.

```css
.filters { --sqs-accent: light-dark(#b0185a, #ff8cc6); --sqs-radius: 999px; }
```

```html
<select class="sqs" style="--sqs-font-size: .875rem">…</select>
```

For dark mode, give both values with `light-dark()` and declare `color-scheme` on your page:

```css
:root { color-scheme: light dark; }
.filters { --sqs-accent: light-dark(#a3165a, #ff8cc6); }
```

Without `color-scheme`, the select stays light, even if the operating system is dark.

## Sizes

There are no size classes. Change `--sqs-font-size`, and height, spacing, corners and arrow scale with it. Three steps that work well:

| Step | `--sqs-font-size` | Text with a 16px root |
|---|---|---|
| Small | `.875rem` | 14px |
| Medium | `1rem`, the default | 16px |
| Large | `1.125rem` | 18px |

Set the value where the step applies, for example on a toolbar:

```css
.toolbar { --sqs-font-size: .875rem; }
```

On touch devices the text never gets smaller than 16px and the field never lower than 44px. In list boxes, each row is at least 44px high in Chrome and Firefox. Below 16px, iOS zooms into the page when the field gets focus.

## List boxes

List boxes read fewer variables, listed in [CSS variables](variables.html#list-boxes). `multiple` with `size="1"` stays native: it gets no styling, not even the 16px text on touch devices.

## Your own rules

Any rule outside a cascade layer beats the stylesheet, whatever its specificity:

```css
.sqs { font-weight: 600; }
```

Keep two things: the focus outline, and the native look in forced colors. Do not remove `outline` on focus, and do not set `forced-color-adjust: none` on the select.

Rules for the open list only work with `base-select`, and in the fallback script they do not work at all. Whatever has a variable should use the variable. For the rest, wrap the rule in `@supports` and never put it in a selector list with other selectors. Firefox does not know `::picker(select)` and would drop the whole rule. List boxes never use `base-select`, so these rules do not reach them.

```css
@supports (appearance: base-select) {
  .sqs::picker(select) { scrollbar-width: thin; }
}
```

## Arrow

The arrow is drawn with CSS gradients, so it follows `--sqs-arrow-color` and dark mode. In forced colors the native arrow takes over, always at the end.

**Size.** `--sqs-arrow-width` sets the width; the height is half of it. Between `.5em` and `1em` works best. `--sqs-arrow-inset` sets the distance from the edge, by default the same as `--sqs-padding-inline`. `--sqs-arrow-width: 0px` hides the arrow and gives its space back.

**Space at the end.** The field keeps room for the arrow, so long text is cut off before it and never runs under it. The padding at the end is the sum of three values:

```text
padding at the end = --sqs-arrow-inset + arrow width + --sqs-gap
```

With the defaults that is `.75em + .625em + .5em`, 30px at a font size of 16px. A larger arrow or inset makes it grow. The arrow width is rounded to an even number of pixels, so a `9px` arrow takes up 10px.

`--sqs-padding-inline` only sets the start. To match an exact padding at the end, for example from an existing design, change `--sqs-gap`. For 40px with a 17px inset and a 10px arrow:

```css
.sqs {
  --sqs-arrow-inset: 17px;
  --sqs-arrow-width: 10px;
  --sqs-gap: 13px; /* 17px + 10px + 13px = 40px */
}
```

`--sqs-gap` is also the space between checkmark or icon and text in the open list. With `sqs-arrow-start`, the same sum applies at the start and `--sqs-padding-inline` sets the end.

**Side.** The arrow belongs at the end of the field, which is on the left under `dir="rtl"`. For special cases, such as a compact "Sort" select in a toolbar, the class `sqs-arrow-start` moves it to the start:

```html
<select class="sqs sqs-arrow-start">…</select>
```

**Vertical position.** The arrow sits in the middle of the field. To move it, set `background-position-y`, for example 13px above the bottom edge:

```css
.sqs { background-position-y: bottom 13px; }
```

Right to left and `sqs-arrow-start` keep working, because they only change the horizontal position.

**Your own arrow.** One variable replaces the chevron:

```css
.sqs { --sqs-arrow-image: url("arrow.svg"); }
```

- The image fills a box as wide as `--sqs-arrow-width` and half as high, or as high as `--sqs-arrow-height`. An SVG with a `viewBox` fits itself in. For icons from an icon set, crop the `viewBox` to the arrow.
- An image file keeps its own colors. It does not follow `--sqs-arrow-color` or dark mode, so check its contrast against the field in both: at least 3:1.
- `none` hides the arrow. An invalid value, such as a color, shows no arrow either.

To follow `--sqs-arrow-color` and dark mode, draw the arrow with gradients instead. The gradient reads the color where you write it, so the recipes set `--sqs-arrow-color` themselves, on the same element, and that line is the one place to change the color. Do not copy the default color into the gradient: it would no longer follow `--sqs-muted`. The recipes below use the same soft edge as the standard arrow: the line fades over about one device pixel instead of stopping hard, which keeps it smooth on every screen.

A filled triangle:

```css
.sqs {
  --sqs-arrow-width: .5em;
  --sqs-arrow-color: light-dark(#596370, #a3adb8);
  --sqs-arrow-image: conic-gradient(from -45deg at 50% 100%, var(--sqs-arrow-color) 90deg, #0000 0);
}
```

Two chevrons, up and down. They need two positions, so this one also sets `background-position`, and it keeps the arrow at the end:

```css
.sqs {
  --sqs-arrow-width: .5em;
  --sqs-arrow-color: light-dark(#596370, #a3adb8);
  --sqs-arrow-image:
    linear-gradient(135deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px)),
    linear-gradient(-135deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px)),
    linear-gradient(45deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px)),
    linear-gradient(-45deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px));
  background-position:
    right var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% - .21875em), right var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% - .21875em),
    right var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% + .21875em), right var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% + .21875em);
}
.sqs:dir(rtl) {
  background-position:
    left var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% - .21875em), left var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% - .21875em),
    left var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% + .21875em), left var(--sqs-arrow-inset, var(--sqs-padding-inline, .75em)) top calc(50% + .21875em);
}
```

**Another arrow while open.** `--sqs-arrow-image-open` takes the same values, here a chevron pointing up. This needs `base-select`, so touch devices and older browsers keep the closed arrow:

```css
.sqs {
  --sqs-arrow-color: light-dark(#596370, #a3adb8);
  --sqs-arrow-image-open:
    linear-gradient(135deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px)),
    linear-gradient(-135deg, #0000 calc(100% / 3 - 1.05px), var(--sqs-arrow-color) calc(100% / 3 - .55px) calc(100% / 3 + .55px), #0000 calc(100% / 3 + 1.05px));
}
```

**A tall arrow.** For an image that is not twice as wide as high, such as 9px × 25px, set both sides:

```css
.sqs {
  --sqs-arrow-width: 9px;
  --sqs-arrow-height: 25px;
  --sqs-arrow-image: url("arrow-tall.svg");
}
```

The width is rounded to an even number of pixels, here 10px; an SVG with a `viewBox` stays centered in it. Keep the image lower than the field. The chevron and the recipes above are drawn for a box twice as wide as high and get distorted with another height.

## No bold for the checked option

The checked option is bold in the open list. A rule of your own turns that off, in Chrome and Edge with `base-select` only; the fallback script does not read it. Keep the background and the checkmark, so the checked option still stands out:

```css
.sqs option:checked { font-weight: normal; }
```

## Long text

Long option text ends with "…" in the closed field. In Chrome and Edge with `base-select` this needs `<selectedcontent>`, otherwise the text is cut off without an ellipsis. Safari adds the ellipsis even without it. Put it first inside the select:

```html
<select class="sqs">
  <button><selectedcontent></selectedcontent></button>
  <option>A very long option text …</option>
</select>
```

For icons and hints in options, see [Icons and hints in options](icons-and-hints.html).

## Right to left

Nothing to do. Under `dir="rtl"` the arrow moves to the left automatically, and in list boxes the bar at checked options moves to the right.
