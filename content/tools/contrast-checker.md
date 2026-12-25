---
title: "Contrast checker"
description: "Two hex colours in, the WCAG contrast ratio out, with AA and AAA pass or fail for normal and large text and which way to move the colour to fix it."
tool: contrast-checker
page_style: playground
category: Design and decisions
tags: [tool, colour, design, accessibility, wcag]
---

## What this is for

**Use it** before shipping text on a background: give the text colour and the background colour as hex and get the WCAG contrast ratio, AA and AAA pass or fail for normal and large text, and, when it fails, which way to move the text colour and the nearest shade that passes AA. The classic near miss is `#777777` on white: 4.48:1, just under the 4.5:1 AA needs; `#767676` passes.

The result shows the pair as it will actually look — heading, body and small text in your colours — with the nearest passing shade previewed beside it, so you judge with your eyes first and the ratio second.

**Skip it** for judging colour harmony; the palette tool is for that. This one only answers "can people read it".

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
