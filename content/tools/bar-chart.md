---
title: "Bar chart"
description: "Compare many items side by side: bars sorted by size, with a unit and a total."
tool: bar-chart
category: Charts and data
tags: [tool, charts]
---

## What this is for

**Use it** when you want to compare several things on one scale, for example todos per project. It stays readable with many items, where a pie chart does not.

**Skip it** when you only have two or three parts of one whole: a pie chart shows the share better.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "bar-chart" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `data` | Values: one name=number per line. For example: Core=12, Docs=5, Site=8. Commas, percent signs and k/m are fine. |
| `sort` | Sort. value (largest first, the default), name or none. |
| `unit` | Unit (optional). Shown after each value, for example todos or ms. |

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
node cli.mjs bar-chart '{"data": "Core=12, Docs=5, Site=8"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
