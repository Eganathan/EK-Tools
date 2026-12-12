---
title: "URL encoder and decoder"
description: "Percent-encode text for a web address, or decode %20-style text back."
area: browser
browser_tool: url-encoder
group: text
category: Browser tools
tags: [tool, text]
wide: true
---

## What this is for

**Use it** to put a value into a link safely (a search term, a name with spaces or accents, another link) or to read an encoded link.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **A part of a link** (a value or a path piece): everything except letters, digits and - _ . ! ~ * ' ( ) is encoded, so & = / ? # and spaces are safe.
- **A whole link:** the characters a link needs (: / ? # & =) are kept.
- Decoding explains a broken % sequence.

## Good to know

- A **+** in a form value means a space, and is read that way when decoding a part of a link.
- Accents and other scripts are written as UTF-8 bytes (é becomes %C3%A9).
- Encoding a whole link twice breaks it: encode only once.

## Try it
