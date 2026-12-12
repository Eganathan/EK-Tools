---
title: "Unicode character inspector"
description: "See the code point, the bytes and the kind of every character in a text."
area: browser
browser_tool: unicode-text
group: text
category: Browser tools
tags: [tool, text]
wide: true
---

## What this is for

**Use it** to find out why text looks wrong: an invisible character, a look-alike letter, an emoji that counts as two, or a combining accent.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- For each character: its **code point** (U+1F600), **UTF-8 bytes**, **UTF-16 units**, and its **kind** (letter, digit, symbol, combining mark, space, invisible format character).
- Ways to write the whole text as a **JavaScript** escape or **HTML** numbers.
- **Code points to text:** write `U+1F600`, `1F600` or `\u{1F600}`.

## Good to know

- Names of characters (such as "grinning face") need a large table and are not included.
- One "character" you see may be several code points: a letter and its accent, or an emoji with a skin tone.

## Try it
