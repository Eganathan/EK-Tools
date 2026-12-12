---
title: "Text encryption and decryption"
description: "Encrypt text with a password (AES-256-GCM), or decrypt text this tool made."
area: browser
browser_tool: text-encryption
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to protect a note or a snippet before you send or store it, or to decrypt one a model or a script made in the same format.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **AES-256 in GCM mode,** which also notices a wrong password or a changed text. The key comes from your password with **PBKDF2-SHA-256 and 600,000 rounds**, with a fresh random salt and nonce each time.
- The result is one Base64 text: `EK1`, the salt (16 bytes), the nonce (12), then the ciphertext and its 16-byte tag. Any program can decrypt it; it is checked with OpenSSL in the tests.
- It runs when you press the button, because the password stretching is meant to be slow.

## Good to know

- **If you forget the password, nobody can read the text,** not even us.
- Anyone who has the encrypted text can try passwords for as long as they like, so use a long password.
- Only text is supported here, not files. Hashes cannot be decrypted; encryption can, and needs the password.

## Try it
