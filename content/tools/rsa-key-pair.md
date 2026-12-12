---
title: "RSA key pair generator"
description: "Make an RSA key pair (2048, 3072 or 4096 bits) as PEM, with an SSH public key and its fingerprint."
area: browser
browser_tool: rsa-key-pair
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to make a key pair for signing tokens, for a test or a demo, or for an SSH login.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- The **public key** (PEM, "BEGIN PUBLIC KEY") and the **private key** (PEM, PKCS#8, "BEGIN PRIVATE KEY").
- For signing keys, the **SSH public key** line (`ssh-rsa …`) and its **SHA-256 fingerprint**, which `ssh-keygen` reads and confirms in the tests.
- Choose signing (for RS256 tokens, SSH and certificates) or encrypting (RSA-OAEP).

## Good to know

- The key is made by your browser's secure generator and shown only here. **For a key that protects something valuable,** such as a server or a signing identity, many people prefer `ssh-keygen` or `openssl` on their own machine, with a passphrase.
- The private key is not encrypted by a passphrase here.
- 4096 bits can take several seconds to make.

## Try it
