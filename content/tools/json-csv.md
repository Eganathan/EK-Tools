---
title: "JSON to CSV and CSV to JSON"
description: "Turn a list of JSON objects into a spreadsheet file, or a CSV file back into JSON."
area: browser
browser_tool: json-csv
group: data
category: Browser tools
tags: [tool, data]
wide: true
---

## What this is for

**Use it** to open an API reply in a spreadsheet, or to turn a spreadsheet export into data for code.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **JSON to CSV:** one row for each item. An object inside an object becomes columns such as address.city; a list stays in one cell.
- **CSV to JSON:** the first line gives the names. Commas, semicolons and tabs are recognised.
- Fields with commas, quotes and line breaks are quoted the standard way (RFC 4180).

## Good to know

- A CSV cell starting with =, +, - or @ can run as a formula in a spreadsheet. Tick the box if the data is not yours.
- With values read as numbers, 007 stays text because it is not a JSON number. Untick the box to keep everything as text.
- CSV has no types, so turning JSON into CSV and back does not always give the same JSON.
- Up to 2,000,000 characters.
