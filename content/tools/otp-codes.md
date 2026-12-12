---
title: "One-time code (TOTP) generator"
description: "Work out the six-digit codes an authenticator app shows, from a secret, and check a code you were given."
area: browser
browser_tool: otp-codes
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to test a login that uses one-time codes, to check a code against its secret, or to see what an authenticator app would show.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- Give the **Base32 secret** (from the setup screen) and see the **code now**, the one **before** and the one **next**, and how many seconds are left.
- **Check a code** you were given: it is matched against this period, the one before and the one after, which is how servers allow for a small clock difference.
- Choose the algorithm (SHA-1, SHA-256, SHA-512), the digits (6 to 8) and the seconds per code. Fill in an issuer and an account to get the **otpauth:// link** an authenticator app takes.

## Good to know

- **Treat the secret like a password.** Anyone with it can make your codes. It stays on this device, and it is not put in the address.
- It follows RFC 4226 and RFC 6238, and is checked against their published test values.
- Do not use this instead of your authenticator app for real logins: the point of the app is that the secret lives on a separate device.

## Try it
