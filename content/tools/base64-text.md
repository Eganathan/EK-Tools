---
title: "Base64 encoder and decoder"
description: "Turn text into Base64 and back, in the standard or the URL-safe form."
area: browser
browser_tool: base64-text
group: text
category: Browser tools
tags: [tool, text]
wide: true
---

## What this is for

**Use it** to put text into a form that is safe in an email, a config file or a URL, or to read a Base64 string you were given (a token part, a data value, an Authorization header).

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Text to Base64** and **Base64 to text**, with text read and written as UTF-8 so any script works.
- The **URL-safe form** (- and _ instead of + and /, no = at the end), as used in JWTs and links.
- Decoding accepts both forms, spaces and line breaks, and missing = padding.

## Good to know

- **Base64 is not encryption.** Anyone can decode it: never use it to hide a password.
- If the bytes are not text (an image, a zip), the tool shows them in hex and says so. To turn a whole file into Base64 use a file tool.
- Base64 makes data about a third bigger.

## Try it
