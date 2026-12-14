---
title: "XML formatter"
description: "Format, minify and check that XML is well formed, on your device."
area: browser
browser_tool: xml-formatter
group: data
category: Browser tools
tags: [tool, data]
wide: true
---

## What this is for

**Use it** to read a feed, a config file or a service reply, or to find the tag that does not close.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Format** or **minify**.
- A mistake is reported with its line and column.
- An element that holds text is copied exactly, so no space appears inside a sentence.

## Good to know

- It checks that XML is **well formed**. It does not check it against a schema or a DTD.
- Entities a DOCTYPE defines are accepted by name and not expanded. Nothing outside the text is ever fetched.
- Up to 2,000,000 characters, nested up to 400 levels.
