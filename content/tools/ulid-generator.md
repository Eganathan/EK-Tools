---
title: "ULID generator and reader"
description: "Make ULIDs, the 26-character identifiers that sort by time, and read when one was made."
area: browser
browser_tool: ulid-generator
group: ids
category: Browser tools
tags: [tool, ids]
wide: true
---

## What this is for

**Use it** to make ids that sort in the order they were created, and are shorter and easier to read than UUIDs.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- A ULID is a **48-bit time in milliseconds** followed by **80 random bits**, written in Crockford's Base32 (no I, L, O or U).
- Several made in the same millisecond still **sort in order**: each is the one before plus one.
- **Look inside a ULID:** the time it was made, in milliseconds and as a date.

## Good to know

- A ULID shows when it was made. If that is private, use a v4 UUID instead.
- The letters I and L are read as 1, and O as 0, as the specification says.

## Try it
