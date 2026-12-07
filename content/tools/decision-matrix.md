---
title: "Decision matrix"
description: "Rank options against weighted criteria, with the arithmetic shown."
tool: decision-matrix
category: Design and decisions
tags: [tool, decision]
wide: true
---

## What this is for

**Use it** when you must choose between options and want the reasoning on the page: which criteria matter, by how much, and how each option scores. A model can show its working and you can change a weight.

**Skip it** when the choice is obvious, or the criteria are not known yet: write them down first.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "decision-matrix" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `criteria` | Criteria with weights. Cost 5, Speed 3, Risk 4. Start with - when lower is better: -Cost 5. |
| `options` | Options: one per line, a score for each criterion. For example: Webhook: 8, 6, 4. Scores are 0 to 10 unless you change the scale. |
| `scale` | Highest score (optional). 10 by default. |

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
node cli.mjs decision-matrix '{"criteria": "Speed 3, Quality 5", "options": "A: 8, 4\nB: 5, 9"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
