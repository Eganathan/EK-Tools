---
title: "Diagram: boxes, arrows and groups"
description: "Turn plain-text connections and groups into a sketch-style box-and-arrow diagram with Excalidraw export, from a link."
tool: diagram
category: Design and decisions
tags: [tool, diagram, design]
wide: true
---

## What this is for

**Use it** when you want an architecture or system sketch from plain text—with grouped zones, solid or dashed arrows, PNG/SVG export, and one-click `.excalidraw` download if you ever want to edit it freehand.

**Skip it** when the exact order of back-and-forth calls matters; use the sequence diagram.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "diagram" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `spec` | One connection or group per line: `A -> B: label`, `A --> B: async`, `A <-> B: sync`, or `group Zone: A, B`. Chained lines like `A -> B -> C` work too. |
| `direction` | `lr` (left to right, default) or `td` (top down). |
| `style` | `sketch` (hand-drawn look, default) or `clean`. |

Without JavaScript, read the `spec` lines directly: `group` lines name the zones and `->` lines show the connections.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it, so there is no empty heading or gap.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it, for example "Dashed arrows are async jobs". |
| `note` | A footnote: a source, a date or a caveat. |

Text is cut to a sensible length (100 to 300 characters) and shown as plain text, so markup in it is never run.

## For agents

Build the link above with your own values and give it to the user (see [/llms.txt](/llms.txt) for compressed links). Or run the logic without a browser:

```bash
node cli.mjs diagram '{"spec": "group Edge: Browser, CDN\nBrowser -> CDN -> API: HTTPS"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
