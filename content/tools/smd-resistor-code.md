---
title: "SMD resistor code calculator"
description: "Read the number printed on a surface-mount resistor, or find the code to print for a value: 3-digit, 4-digit, R and EIA-96."
area: browser
browser_tool: smd-resistor-code
group: electronics
category: Browser tools
tags: [tool, electronics]
wide: true
---

## What this is for

**Use it** to read the tiny code on a surface-mount (SMD) chip resistor, or to know what code to look for when you need a particular value.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Printed code to value:** `472` is 4.7 kΩ, `4701` is 4.7 kΩ with more precision, `4R7` is 4.7 Ω, `R47` is 0.47 Ω, and `01C` is 10 kΩ in the EIA-96 scheme.
- **Value to printed codes:** every code that can write the value, with the usual tolerance of each scheme, and a drawing of the chip.
- **EIA-96** uses a number from 01 to 96 for one of the 96 values of the E96 series, then a letter for the multiplier (A ×1, B ×10, C ×100, D ×1000, X ×0.1, Y ×0.01, Z ×0.001).

## Good to know

- A **3-digit code** is two digits and a power of ten (472 = 47 × 10² Ω). A **4-digit code** is three digits and a power of ten (4701 = 470 × 10¹ Ω).
- `47R` is read here as EIA-96 (a 301 × 0.01 = 3.01 Ω). In older notation it meant 47 Ω, so if the chip is an old one the other reading may be right. The tool tells you when this applies.
- The tolerance is not printed on the chip: the schemes only suggest a usual one (about ±5% for 3 digits, ±1% for 4 digits and EIA-96). Check the data sheet.
- Very small chips (0402 and smaller) are often not marked at all, and a few makers use their own codes.
- `000` or `0` is a zero-ohm link.

## Try it
