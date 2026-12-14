---
title: "JSON to XML"
description: "Turn JSON into XML, with illegal element names fixed and reported."
area: browser
browser_tool: json-to-xml
group: data
category: Browser tools
tags: [tool, data]
wide: true
---

## What this is for

**Use it** when a system wants XML and you have JSON.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- A key becomes an element. A list repeats its element; a list on its own uses <item>.
- Text is escaped, and you choose the name of the outer element.

## Good to know

- XML names cannot hold spaces or start with a digit. Such keys are changed, and the page says which.
- XML has no null and no types: null becomes an empty element, and numbers become text.
- No attributes are made. Up to 2,000,000 characters.
