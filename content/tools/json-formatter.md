---
title: "JSON formatter and minifier"
description: "Format, minify and check JSON on your device, without rounding long numbers."
area: browser
browser_tool: json-formatter
group: data
category: Browser tools
tags: [tool, data]
wide: true
---

## What this is for

**Use it** to read an API reply or a config file, to shrink one before sending it, or to find why it will not parse.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Format** with 2 spaces, 4 spaces or a tab, or **minify** to one line.
- **Sort keys** to compare two documents.
- A mistake is reported with its line and column.
- Numbers are written exactly as they came in: a long id such as 12345678901234567890 is not rounded.

## Good to know

- A key repeated in one object is kept and pointed out.
- Comments and trailing commas are not JSON, so they are reported, not removed.
- Up to 2,000,000 characters, nested up to 400 levels.
- To look at JSON as a tree, use [Pretty JSON](/tools/prettyjson/), which keeps the text in the link: do not use it for secrets.
