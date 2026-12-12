---
title: "Text to binary, hex and decimal"
description: "See the bytes of text in binary, hex, decimal or octal, and turn bytes back into text."
area: browser
browser_tool: text-binary
group: text
category: Browser tools
tags: [tool, text]
wide: true
---

## What this is for

**Use it** to look at what a string really is as bytes, to read a binary or hex dump, or to learn how text is stored.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Text to bytes** in binary (8 digits each), hex, decimal or octal.
- **Bytes to text** from the same: separated by spaces or commas, with or without 0x, or one long run that is cut into bytes.
- Text is UTF-8, so é is two bytes and an emoji is four.

## Good to know

- A byte is 0 to 255. Larger numbers are refused, and bytes that are not valid UTF-8 text are reported.

## Try it
