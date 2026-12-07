---
title: "Range lookup: match a number to its bracket"
description: "Enter a number like 50k or 10^5 and highlight the matching threshold row, from a link."
tool: lookup
category: Charts and data
tags: [tool, lookup, planning]
---

## What this is for

**Use it** when a reference table maps numeric thresholds to answers—such as time-complexity bounds by input size, rate-limit tiers, or sizing brackets.

**Skip it** when you want to filter arbitrary text rows; use the table viewer.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "lookup" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `ranges` | One threshold per line as `Max \| Answer \| Note`. Supports `1,000`, `50k`, `10^5`, `1e5`, and `>` for anything higher. |
| `value` | Optional number to match against the brackets (`50k`, `10^5`, `42`). |

Without JavaScript, find the first row in `ranges` whose `Max` is greater than or equal to `value`.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Highlighted row is the slowest complexity that fits". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user (see [/llms.txt](/llms.txt) for compressed links). Or run the logic without a browser:

```bash
node cli.mjs lookup '{"ranges": "100 | O(n^2)\n10^5 | O(n log n)\n> | O(n)", "value": "50k"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
