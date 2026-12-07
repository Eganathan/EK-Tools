---
title: "Scorecard: headline numbers at a glance"
description: "Turn a handful of key numbers and status pills into a scorecard strip, from a link."
tool: stats
category: Charts and data
tags: [tool, status, report]
---

## What this is for

**Use it** at the top of a status update or session report when three to six headline numbers tell the story faster than prose.

**Skip it** when you have many rows and columns of data; use the table viewer.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "stats" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `metrics` | One metric per line as `Label \| Value \| Status \| Note` (or `Label = Value [ok\|warn\|danger]`). Status and note are optional. |

Without JavaScript, read each `Label | Value` line in the `metrics` parameter of the link.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Amber needs review". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user (see [/llms.txt](/llms.txt) for compressed links). Or run the logic without a browser:

```bash
node cli.mjs stats '{"metrics": "Tests | 178/178 | ok\nWarnings | 2 | warn"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
