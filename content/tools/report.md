---
title: "Report Canvas"
description: "A message as a page: Markdown with checklists, charts, tables and the other tools inside it."
tool: report
edit_first: true
category: Guides and reports
tags: [tool, report]
wide: true
---

## What this is for

**Use it** when a model or a script finishes work and sends you a summary, a decision or a status. Instead of plain text in Telegram or email, it sends one link, and you open a clear page with text, checklists, charts and tables together.

**Skip it** when you only need one chart or one checklist: use that tool directly.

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


## Sending a report from a script

A report with its tools in the link is long. Long links break in chat apps, so the link can be compressed: the data after `#z=` is the same parameters, deflated and encoded. Build one on the command line, with no browser (it needs Node 18 or newer, and fetches the tools from this site):

```bash
curl -s https://tools.eknath.dev/cli.mjs | node - report summary.md --present --check
```

It prints one short link. Send that link to Telegram or email. The data after `#` stays in the recipient's browser and is never sent to a server; the page needs no account. To add this to a Claude Code automation, run the command at the end of a session, for example from a hook, and post the link.

For the code that compresses a long link, see the agent guide, [/llms.txt](/llms.txt).

## Try it

{{< example-links "report" >}}

## Inputs

{{< tool-inputs >}}
