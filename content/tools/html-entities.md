---
title: "HTML entity escape and unescape"
description: "Make text safe for HTML, or turn &amp; and &#169; back into characters."
area: browser
browser_tool: html-entities
group: text
category: Browser tools
tags: [tool, text]
wide: true
---

## What this is for

**Use it** to show code or user text on a web page without it being read as HTML, or to read text full of &amp; and &lt;.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Escape:** & < > " and ' become entities, so the text shows as written.
- **Escape and number everything non-ASCII:** é becomes &#233; for systems that only take plain ASCII.
- **Unescape:** numeric entities (&#169; and &#xA9;) and the common named ones (a few hundred, such as &copy; and &eacute;).

## Good to know

- HTML has over 2,000 named entities; only the common ones are known here. An unknown name is left as written and counted.
- Escaping is the first defence against injecting HTML, but it depends on where the text goes: a link, a script and an attribute need different care.

## Try it
