---
title: "Report Canvas"
description: "A message as a page: Markdown with checklists, charts, tables and the other tools inside it."
tool: report
category: Guides and reports
tags: [tool, report]
wide: true
---

## What this is for

**Use it** when a model or a script finishes work and sends you a summary, a decision or a status. Instead of plain text in Telegram or email, it sends one link, and you open a clear page with text, checklists, charts and tables together.

**Skip it** when you only need one chart or one checklist: use that tool directly.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## Combine several tools into one page

Report Canvas is the one place where the tools work together. A person, or an AI model, writes one Markdown message and puts any of the tools inside it. The result is a single page and a single link, so a status update can hold a checklist, a chart and a diagram together, in an order you choose. Nothing is installed and no account is needed.

**The steps for a model:**

1. Write the message in Markdown. Headings and sentences carry the story.
2. Where a tool would show a point better than words, add a fenced block named after the tool. Put the tool's main input in the body. Put its other inputs on lines that start with `@name value`. Text after the tool name on the first line is the block's title.
3. Turn the Markdown into a link (see "For agents" below), add `mode=present`, and hand the link over.

**The tools you can put in:**

{{< embed-table >}}

**A worked example.** This is a complete report. It has a checklist, a pie chart and a diagram, written for a team:

`````markdown
# Sprint 14: status for the team

We shipped the login rewrite and are one item short of the release.

```checklist Release checklist
[x] Login rewrite merged
[x] Migration tested
[ ] Load test signed off
```

```pie-chart Work by state
Done=12
In review=3
Blocked=1
```

```diagram How a request flows
group Edge: Browser, CDN
group Core: API, DB
Browser -> CDN: HTTPS
CDN -> API: /api
API -> DB: SQL
```

> Blocked item: the load-test environment. Owner: Sam.
`````

Use a tool by itself when you only need one thing: its own page has an editor. Use Report Canvas when the point is the whole message.

## Writing a report

Write ordinary Markdown: headings, paragraphs, lists, quotes, links, tables and code. To put a tool in, start a fenced block with the tool's name and an optional title:

````markdown
```bar-chart Todos per project
@unit todos
Core=12
Docs=5
```
````

Lines that start with `@name value` set the tool's other inputs (a legend, a sort, a unit). Everything else in the block is the tool's main input. A code block with any other name, such as `bash`, stays ordinary code.

The tools you can put in: `checklist`, `pie-chart`, `bar-chart`, `flow`, `journey`, `table-viewer`, `decision-matrix`, `timeline`, `reach-matrix`, `failure-table`, `capacity-calculator`, `stats`, `compare`, `lookup`, `sequence`, `diagram`, `palette`, `percentage`. A block that cannot be drawn shows what to fix and does not stop the rest of the report.

## Sending a report from a script

A report with its tools in the link is long. Long links break in chat apps, so the link can be compressed: the data after `#z=` is the same parameters, deflated and encoded. Build one on the command line, with no browser and no network:

```bash
node cli.mjs report summary.md --present --base https://tools.eknath.dev
```

It prints one short link. Send that link to Telegram or email. The data after `#` stays in the recipient's browser and is never sent to a server; the page needs no account. To add this to a Claude Code automation, run the command at the end of a session, for example from a hook, and post the link.


## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "report" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `report` | Report: Markdown with tools in fenced blocks. Start a block with ```checklist, ```pie-chart, ```bar-chart and so on. Lines that start with @name set other inputs. |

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

You do not need this repository to use the tools. Build a URL with your values after `#` and hand it to the user:

- **Short link:** `https://tools.eknath.dev/tools/report/#report=<url-encoded-markdown>&mode=present`
- **Compressed link (`#z=`):** When the query string is 1,500 characters or longer, compress the URL-encoded string with raw deflate (no zlib header) and encode it as base64url without `=` padding:

```python
import base64, urllib.parse, zlib
c = zlib.compressobj(9, zlib.DEFLATED, -15)
q = urllib.parse.urlencode({"report": md}).encode()
z = base64.urlsafe_b64encode(c.compress(q) + c.flush()).decode().rstrip("=")
url = f"https://tools.eknath.dev/tools/report/#z={z}&mode=present"
```

```js
import { deflateRawSync } from 'node:zlib';
const q = new URLSearchParams({ report: md }).toString();
const z = deflateRawSync(Buffer.from(q)).toString('base64url');
const url = `https://tools.eknath.dev/tools/report/#z=${z}&mode=present`;
```

See [/llms.txt](/llms.txt) for a single-page agent guide across all tools, or [/index.json](/index.json) for JSON schemas.

If you have this repository checked out locally, you can also run the logic without a browser:

```bash
node cli.mjs report '{"report": "# Done\n\n```checklist\n[x] Tools live\n[ ] Report tool\n```"}'
```

The result is JSON: `ok`, `summary`, `matches` (a list of `{id, label, detail}`), `notes` (what the tool adjusted), `slots` and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix. Every example in the data file is checked by `npm test`.

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
