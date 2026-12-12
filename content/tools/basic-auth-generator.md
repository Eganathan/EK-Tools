---
title: "Basic auth header generator"
description: "Make the HTTP Authorization: Basic header from a user and a password, or read one."
area: browser
browser_tool: basic-auth-generator
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to call an API or test a login that uses HTTP Basic authentication, or to see what is inside a Basic header you were given.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- **Make** the header, the Base64 part alone, and a ready curl command.
- **Read** a header (the whole line, or just the Base64) back into the user name and the password.
- Names and passwords in any script work, as UTF-8.

## Good to know

- **Basic is not encryption.** Anyone who sees the header has the password. Only send it over https.
- A user name cannot contain a colon, because the colon separates it from the password. A password can.
- What you type stays on this device and is not put in the address.

## Try it
