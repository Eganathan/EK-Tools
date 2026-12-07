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

## Try it

{{< example-links "palette" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
