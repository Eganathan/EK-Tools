---
title: "Hash identifier"
description: "Paste a hash and see what it could be, from its length, its characters and any prefix."
area: browser
browser_tool: hash-identifier
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** when you find a hash and do not know what made it: a value in a database dump, a line in a config, a string in a log.

**What you paste stays on your device.** Nothing is sent anywhere.

## What it tells you

- For a plain hash, the **types that fit its length**, the likeliest first: 32 hex characters could be MD5, NTLM or MD4; 40 could be SHA-1; 64 could be SHA-256 or SHA3-256, and so on.
- For a password hash with a **prefix**, the type it announces: bcrypt, Argon2, SHA-512-crypt, phpass, MySQL and others.
- Base64 hashes are recognised by length. A **JWT** is told apart from a hash.

## Good to know

- **These are guesses.** The same length fits several functions, and nothing in a hash says what made it. Where the length is shared the tool lists them all.
- A hash cannot be reversed. To compare a guess with it, use the [Hash generator](/tools/hash-generator/), or for a bcrypt hash the [Bcrypt checker](/tools/bcrypt-tool/).

## Try it
