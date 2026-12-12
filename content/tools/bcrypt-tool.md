---
title: "Bcrypt hash generator and checker"
description: "Make a bcrypt hash of a password, or check whether a password matches a bcrypt hash."
area: browser
browser_tool: bcrypt-tool
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to make a bcrypt hash for a config file or a test (for example an `htpasswd` line or a seed for a database), or to check whether a password matches a hash you have.

**Your password and the hash stay on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Make a hash:** choose the cost and the form and get a 60-character hash. `$2b$` is the standard form; choose `$2y$` for an Apache `htpasswd` file or PHP, which only know that label (it is the same algorithm). Every hash has its own random salt, so the same password gives a different hash each time.
- **Check a password:** paste a hash (`$2a$`, `$2b$` or `$2y$`) and a password to see whether they match. The salt and the cost are read from the hash.
- A progress bar shows the slow part.

## Good to know

- **The cost is the work factor.** Each step up doubles the time: 10 to 12 is usual today. Costs from 4 to 15 are allowed here; high costs can take many seconds in a browser.
- **Only the first 72 bytes of a password count.** The tool warns you if yours is longer. Longer passwords are often hashed first, which this tool does not do.
- The old `$2x$` form has a known bug and is not supported.
- **A hash is not encryption.** It cannot be decrypted; the check hashes the password you give with the same salt and compares.
- For a quick fingerprint of text or a file, not a password, use the [Hash generator](/tools/hash-generator/).

## Try it
