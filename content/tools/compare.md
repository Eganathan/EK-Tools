---
title: "Comparison: options side by side"
description: "Compare two to five options—or before and after—across attributes, from a link."
tool: compare
category: Design and decisions
tags: [tool, comparison, decision]
---

## What this is for

**Use it** when you want to compare options in words—such as Before vs After or Local CLI vs URL sharing—and optionally mark one as preferred.

**Skip it** when you want weighted numeric scoring across criteria; use the decision matrix.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "compare" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `rows` | First line names the aspect column and 2 to 5 options (`Aspect \| Option A \| Option B`). Remaining lines are one aspect per line. |
| `highlight` | Optional option name or number (`1`, `2`, ...) to mark as preferred. |

Without JavaScript, the `rows` value in the link is a plain comparison table.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Highlighted card is our choice". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user (see [/llms.txt](/llms.txt) for compressed links). Or run the logic without a browser:

```bash
node cli.mjs compare '{"rows": "Aspect | Before | After\nSetup | Manual | One link", "highlight": "After"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
