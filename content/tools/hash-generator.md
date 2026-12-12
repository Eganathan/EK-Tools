---
title: "Hash generator and checker"
description: "Get the MD5, SHA-1, SHA-2 and SHA-3 hashes, CRC-32 and NTLM of text or a file, with HMAC and a box to check a hash you were given."
area: browser
browser_tool: hash-generator
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to get the hash of some text or a file, to check that a download is what its publisher says it is, or to compare two files without opening them.

**Your text, your files and your keys stay on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What you get

- **MD5, SHA-1, SHA-224, SHA-256, SHA-384, SHA-512, SHA3-224, SHA3-256, SHA3-384 and SHA3-512**, all at once, as you type.
- **CRC-32** (a checksum used in zip files) and **NTLM** (the Windows password hash, for text).
- **HMAC** of every one of them, when you give a key.
- **Check a hash you were given:** paste it and the matching row lights up, or you are told it matches nothing.

## Good to know

- **A hash cannot be decrypted.** It is a one-way fingerprint. Sites that offer to "decrypt" one only look it up in a list of texts they already know, which would mean sending your hash to them. To test a guess, type it above and compare.
- **MD5 and SHA-1 are broken for security.** They are fine to compare files, but do not use them to protect passwords or sign anything. For passwords use a slow salted hash such as [bcrypt](/tools/bcrypt-tool/).
- Files up to 100 MB are supported. The same text always gives the same hash; one changed character changes all of it.
- Text is read as UTF-8. A line break at the end of the text is part of the text, and changes the hash.

## Try it
