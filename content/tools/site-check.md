---
title: "Site check"
description: "A domain’s public details in plain words: DNS records, email protection, registrar and expiry."
tool: site-check
edit_first: true
category: Charts and data
tags: [tool, web]
---

## What this is for

**Use it** to see whether a domain points where it should, whether people can fake email from it, and when its registration runs out.

**Nothing is sent until you press Look up.** Then the domain name goes to Google and Cloudflare (for DNS) and to rdap.org, which passes the request to the domain’s registry (for registration). They see your internet address.

**What a web page cannot see:** another site's page, headers or certificate. The command line can: it also reports the title, description, preview image, headers and certificate.

## Try it

{{< example-links "site-check" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
