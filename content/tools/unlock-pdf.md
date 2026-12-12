---
title: "Unlock a PDF"
description: "Remove the password from a PDF you can already open, and save a copy without it."
area: browser
browser_tool: unlock-pdf
group: pdf
category: Browser tools
tags: [tool, pdf]
wide: true
---

## What this is for

**Use it** when you have a PDF and its password and are tired of typing it: a statement that asks every time, or a file whose restrictions (no printing, no copying) get in the way.

**Your PDF and your password stay on your device.** Nothing is sent anywhere.

## What it does

- Opens the PDF with **the password you give**, and saves a copy with no lock.
- If the PDF opens without a password but is **restricted**, leave the password box empty.
- **It does not guess or crack passwords.** A wrong password is refused.

## What it cannot do

- **Only modern locks are supported:** AES 128-bit and AES 256-bit, which is what current programs write. Older locks (RC4, and the 40-bit kind) are refused with a message that says so.
- PDFs that need a certificate to open are not supported.
- A PDF that stores its structure in compressed object streams while locked may not open here yet.

## Good to know

- Only unlock files that are yours, or that you have the right to open.
- The unlocked copy is not protected any more. Store it somewhere safe or lock it again with [Lock a PDF](/tools/lock-pdf/).

## Try it
