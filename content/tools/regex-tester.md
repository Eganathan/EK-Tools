---
title: "Regex tester"
description: "Try a regular expression on your text: every match, its groups and position, and what a replacement gives."
area: browser
browser_tool: regex-tester
group: web
category: Browser tools
tags: [tool, web, regex]
wide: true
---

## What this is for

**Use it** to check a regular expression against real text before you put it in code.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- Shows every match with its position, and each numbered or named group.
- Shows the text after a replacement: `$1` for a group, `$<name>` for a named one, `$&` for the whole match.
- Takes the flags d, g, i, m, s, u, v and y. Without `g` only the first match is shown.

## Good to know

- This is **JavaScript's** kind of regular expression. PCRE, Python and others differ in small ways.
- A pattern that takes more than 2 seconds is stopped. Nested repeats such as `(a+)+` are the usual cause.
- Text is limited to 200,000 characters, and matching stops at 500 matches.
- For the syntax itself, see the [regex cheatsheet](https://qref.eknath.dev/tools/regex/).
