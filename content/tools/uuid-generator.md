---
title: "UUID generator and reader"
description: "Make random, time-ordered or name-based UUIDs, and read the version and time out of any UUID."
area: browser
browser_tool: uuid-generator
group: ids
category: Browser tools
tags: [tool, ids]
wide: true
---

## What this is for

**Use it** to make an id for a database row, a file or a test, to make the same UUID from the same name every time, or to find out what kind of UUID you were given.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **v4** (random, the usual choice), **v7** (random, but ordered by time, which suits database keys), **v1** (time-based), **v5** and **v3** (made from a name and a namespace, so the same name always gives the same UUID), and the **nil** and **max** values.
- Up to 100 at a time, in capitals or without hyphens.
- **Look inside a UUID:** its version, variant and, for v1 and v7, the time it was made.

## Good to know

- v4 and v7 get their random part from the browser's secure generator. v1 uses a random node with the multicast bit set, so it never carries a real MAC address.
- v3 uses MD5 and v5 uses SHA-1: they are for naming, not for secrecy.
- A UUID is an identifier, not a secret: do not use one as a password or a token.

## Try it
