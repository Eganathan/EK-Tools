---
title: "QR code and barcode"
description: "Make a QR code, Code 128, Code 39, EAN-13, EAN-8, UPC-A or ITF barcode from a link, with the check digit worked out, and save it as PNG or SVG."
tool: barcode
# People look for "QR code", so the page is at /qr/. The tool keeps its name, barcode, in data and links.
url: /qr/
page_style: playground
category: Design and decisions
tags: [tool, qr, barcode, label, generator]
---

## What this is for

**Use it** when you need a code to print or share: a web address as a QR code, a product number as a barcode, or a check digit for a number you have.

**Skip it** when the code must meet a retailer's or carrier's print specification. This tool draws the bars correctly but does not set the print size, the guard bar heights or the human-readable layout those rules ask for.

## Pick a type

Each type takes a different kind of input:

| Type | Takes | Use it for |
|---|---|---|
| QR code | any text | web addresses, Wi-Fi details, notes |
| Code 128 | up to 250 ASCII characters | order and asset numbers |
| Code 39 | up to 60 of 0-9, A-Z, space, `- . $ / + %` | older industrial scanners |
| EAN-13, EAN-8, UPC-A | digits, with or without the check digit | retail product numbers |
| ITF | digits, up to 80 | cartons (ITF-14) |
| Check digit only | digits | working out or checking a GTIN or SSCC number |

For Wi-Fi, encode this text as a QR code, with your own name and password: `WIFI:T:WPA;S:network-name;P:password;;`. The password is then in the link and in the image, so share both with care.

## Save the image

The Download menu saves a PNG or an SVG that holds only the code, black on white. Test a printed code with a real scanner before relying on it, especially when it is small.

## Inputs

{{< tool-inputs >}}

## From the command line

The result holds the image as SVG in `view.svg`, so a script or an agent can write it to a file.

{{< tool-cli >}}
