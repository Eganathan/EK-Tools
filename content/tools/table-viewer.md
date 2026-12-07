---
title: "Table viewer"
description: "Paste a Markdown or CSV table, then sort, filter and total it."
tool: table-viewer
category: Charts and data
tags: [tool, table]
wide: true
---

## What this is for

**Use it** when you have a list or a table, from a model, a spreadsheet or Keel, and you want to explore it: sort a column, filter rows, add up a number column.

**Skip it** when the data is long and lives in a tracker: use the tracker.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "table-viewer" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `table` | Table: paste Markdown or CSV. The first row is the column names. Markdown tables with | and CSV or TSV both work. |
| `sort` | Sort by (optional). A column name or number. Start with - for high to low: -Todos. |
| `filter` | Filter (optional). Only rows that contain this text. |
| `total` | Totals (optional). Column names separated by commas, or * for every number column. |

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
node cli.mjs table-viewer '{"table": "Project,State,Todos\nCore,open,12\nDocs,done,5\nSite,open,8"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
