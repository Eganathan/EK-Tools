---
title: "How the links work"
description: "Every tool is filled in from its address. How a link carries your data, the two ways to show less of the page, the optional text every tool takes, and how a script or an AI model builds a link or runs a tool."
---

## A link holds the whole tool

Put the values in the address after `#`, for example `…/tools/pie-chart/#data=Done%3D5%0APending%3D3`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too.

Every tool page lists its own parameters. Each tool also takes the ones below.

## Show less of the page

| Add to the link | What you see | Use it for |
|---|---|---|
| `mode=present` | Only the result, large (the **Preview** button) | Viewing, screenshots, reports |
| `mode=edit` | Only the tool: the result and its inputs, none of the article | A link someone should be able to change |
| `credit=off` | No "Made with tools.eknath.dev" line on the result | Images and decks that should carry no extra line |

In the page, **More** has a **View-only link** (`mode=present`) and an **Editable link** (`mode=edit`), and **Embed** copies an iframe of the view-only result.

## Optional text

Leave any of these out and nothing is drawn for it, so there is no empty heading or gap. Text is cut to a sensible length and shown as plain text, so markup in it is never run.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result |
| `description` | One or two sentences on what the result shows |
| `summary` | A headline for people. Left out, the tool writes its own |
| `legend` | How to read it, for example "Blue is done" |
| `note` | A footnote: a source, a date or a caveat |

## Long links

When the part after `#` is long, compress it with raw deflate and put the result after `#z=` (the page enforces 120,000 characters in the link, 200 KB when expanded and 30,000 characters in one value). The agent guide, [`/llms.txt`](/llms.txt), has the Python and Node code.

## From a script or an AI model {#from-a-script}

You do not need this repository. Build a link with your values and give it to the person.

To run a tool without a browser:

```bash
node cli.mjs pie-chart '{"data": "Done=5, Pending=3, Blocked=1"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. `node cli.mjs link <tool> '<json>'` prints a link, and `node cli.mjs report summary.md --present` turns a Markdown report into one link.

- [`/llms.txt`](/llms.txt) is the single-page guide for agents: every tool, its parameters, an example link, and how to combine tools into one page.
- [`/index.json`](/index.json) is the registry: every tool with its parameters, as JSON.
