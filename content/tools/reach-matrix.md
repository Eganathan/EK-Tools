---
title: "Reach matrix"
description: "Which parts can really talk to each other: proven, impossible or unproven."
tool: reach-matrix
category: Design and decisions
tags: [tool, design]
wide: true
---

## What this is for

**Use it** when you are designing something with several parts (HLD step 2) and need to know which connections are proven. A design that needs an unproven connection is a guess.

**Skip it** when there is only one part.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "reach-matrix" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `parts` | Parts. Separated by commas or one per line: Build server, Chat, Cloud function. |
| `links` | Links: A -> B | yes, no or unproven | how. One per line. A link nobody has proven is a guess. |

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
node cli.mjs reach-matrix '{"parts": "A, B", "links": "A -> B | yes | tested"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
