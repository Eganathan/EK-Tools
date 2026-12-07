---
title: "Sequence diagram: calls in order"
description: "Turn ordered actor-to-actor calls and replies into a sequence diagram, from a link."
tool: sequence
category: Design and decisions
tags: [tool, sequence, design]
---

## What this is for

**Use it** when the order of calls between two to eight actors matters—such as an auth handshake, webhook flow, or retry sequence.

**Skip it** when you only have one chain of steps without named actors; use the flow tool.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "sequence" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `messages` | One message per line as `From -> To: label`. Use `-->` for dashed replies. |

Without JavaScript, read the `messages` lines in order from top to bottom.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Solid arrows are calls; dashed arrows are replies". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user (see [/llms.txt](/llms.txt) for compressed links). Or run the logic without a browser:

```bash
node cli.mjs sequence '{"messages": "Browser -> API: POST /login\nAPI -> DB: SELECT user\nDB --> API: row\nAPI --> Browser: 200 OK"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
