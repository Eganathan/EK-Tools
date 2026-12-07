---
title: "Palette from one colour"
description: "Pick one colour and get a Material-style palette: tonal ramps, partner colours, harmonies and light and dark role colours with contrast checks, from a link."
tool: palette
category: Design and decisions
tags: [tool, colour, design, palette]
---

## What this is for

**Use it** when you have one colour, a brand colour or a colour you like, and want the colours that go with it: lighter and darker tones, a secondary and a tertiary partner, neutrals for backgrounds and text, and the usual harmonies. It works like the Material Design theme builder: one colour in, a whole palette out.

**Skip it** when you need to match an exact existing design system; use that system's own palette.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it. Click a swatch to copy its hex value.

## What you get

- **Tonal palettes.** Five ramps (primary, secondary, tertiary, neutral, neutral variant), each in 13 tones from 0 (black) to 100 (white). A tone is lightness, so tone 40 on tone 100 is always readable text.
- **Harmonies.** Complementary, analogous, triadic and split complementary colours with the same lightness and strength as yours.
- **Light and dark roles.** The colours a screen needs (primary, containers, surface) in a light and a dark set, each with the text colour that goes on it and the contrast ratio (WCAG 2: 4.5 is AA, 7 is AAA).
- **CSS variables** you can paste into a stylesheet.

**A note on accuracy.** Material's own tools measure hue and chroma with a model called CAM16. This tool uses OKLCH, which is close but not the same, so a hex value can differ a little from Material Theme Builder. Tone is true lightness (CIE L*).

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "palette" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `color` | Colour: #RRGGBB, rgb(…), hsl(…) or a name. For example: #3F51B5, rgb(63, 81, 181), hsl(231, 48%, 48%) or blue. Pick one colour and the tool builds the rest. |

Without JavaScript, the `color` value in the link is the only input: the palette is worked out from it by the page script.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Blue is done". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user. Or run the logic without a browser:

```bash
node cli.mjs palette '{"color": "#3F51B5"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`, one for each light and dark role colour) and `view`, which holds the source colour, the five ramps, the harmonies, the roles and a block of CSS variables. A value that cannot be used gives `ok: false` and a `summary` that says what to fix.

In a report, use a block named `palette` and put the colour in the body:

````markdown
```palette Brand colour
#3F51B5
```
````

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
