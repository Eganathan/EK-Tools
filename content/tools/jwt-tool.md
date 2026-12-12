---
title: "JWT reader, checker and maker"
description: "Read a JSON Web Token, check its signature with a secret or a public key, or make one."
area: browser
browser_tool: jwt-tool
group: security
category: Browser tools
tags: [tool, security]
wide: true
---

## What this is for

**Use it** to see what is inside a token a service gave you, to check whether its signature is valid, or to make a test token.

**The token and the secret stay on your device.** They are not sent, saved or put in the address, which matters because tokens often work like passwords.

## What it does

- **Reads** the header and the payload, and turns `exp`, `iat` and `nbf` into dates, saying whether the token has expired or is not valid yet.
- **Checks the signature** for HS256, HS384 and HS512 (with a shared secret), and RS, PS and ES algorithms (with a public key as PEM or JWK).
- **Makes** a token with HS256, HS384 or HS512 from a payload and a secret.
- **Warns** about unsigned tokens (`alg: none`), a header that points to where its key is, and a public key used as an HS secret.

## Good to know

- **Reading is not trusting.** Anyone can write a token that says anything. Only a valid signature from a key you trust means something, and your server must check it.
- Encrypted tokens (JWE, five parts) cannot be read without their key, and are not supported here.
- RSA keys in the older "BEGIN RSA PUBLIC KEY" form and certificates are not accepted: use the "BEGIN PUBLIC KEY" form or a JWK.
- Do not paste a live production token into any online tool you do not control. This one runs on your device, but a token you share is still yours to protect.

## Try it
