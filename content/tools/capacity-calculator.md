---
title: "Capacity calculator"
description: "From users and what they do, work out requests per second, bandwidth and storage, with every formula shown."
tool: capacity-calculator
category: Design and decisions
tags: [tool, design]
wide: true
---

## What this is for

**Use it** when you are sizing a design (HLD step 4) and want numbers you can check, not a feeling. Every line shows how it was worked out.

**Skip it** when you need exact numbers: this is an estimate to see the order of size.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "capacity-calculator" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `users` | Users. For example 50k, 1.5m or 10^5. |
| `per_user_day` | Requests per user per day. For example 20. |
| `peak` | Peak factor (optional). How much busier the busiest moment is than the average. 3 by default. |
| `payload_kb` | KB per request (optional). 2 by default. |
| `retention_days` | Days the data is kept (optional). 30 by default. |
| `replicas` | Copies kept (optional). 1 by default. |

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Blue is done". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user. Or run the logic without a browser:

```bash
node cli.mjs capacity-calculator '{"users": "50k", "per_user_day": "20"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
