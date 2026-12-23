# EK Tools (tools.eknath.dev)

Two areas, by how a tool works. **Link tools** take their input from the link (an AI or a person fills it); the rest of this README is about them. **Browser tools** work on a file you choose, on your device, and send nothing anywhere: remove location data, image to PDF, text to PDF, resize and compress images, and a QR code scanner. A browser tool is `content/tools/<id>.md` with `area: browser` and `browser_tool: <id>`, plus `static/browser/<id>/page.mjs` (exports `mount(root)`) and, for anything worth testing, a pure `logic.mjs` beside it. Shared helpers are in `static/browser/_shared/` (`ui.mjs` for the drop zone and canvas helpers, `pdf.mjs` for the PDF writer). Tests: `tests/browser.test.mjs` and `tests/pdf.test.mjs` (the PDF tests use poppler's `pdfinfo`, `pdftotext` and `pdftoppm` when installed).

Tools: percentage calculator, SLO calculator, break-even calculator, contrast checker, palette, checklist, pie chart, bar chart, flow, guided journey, table viewer, decision matrix, timeline, reach matrix, capacity calculator, failure table, state machine, decision table, three-point estimate, a QR code and barcode maker, line chart, tree, sequence diagram, architecture and standard software diagrams, Nassi–Shneiderman diagram, Pretty JSON, site check, email header reader, and the **report**: a message (for example a model's summary at the end of a session) as one page, with the other tools embedded in it.

Small tools that go with the articles on the other Eknath sites. A Hugo site that uses the shared theme from Command Center (generated files under `themes/tools/` and `layouts/` are copied by `npm run theme:sync` there; do not edit them here).

**Standard software diagrams.** `diagram` draws a program flowchart (`style=flowchart`), a UML activity diagram (`style=activity`) and a data flow diagram (`style=dfd`); `sequence` draws a sequence diagram; `nassi-shneiderman` turns pseudocode into a structured diagram. In `diagram`, a line such as `shape decision: Valid?, Paid?` sets a symbol, and the three notations use right-angle arrows with a dot where one box's arrow splits. The routes are worked out in `static/tools/diagram/logic.mjs`, so Node can check them. None of them draws logic gates.

## A link tool has two pages

Its own page, `/<id>/` (the article, a properties table, a sample card with Edit, Preview and Copy, related tools and topics), and a playground, `/<id>/play/` (the tool alone, input open beside the result). The own page comes from `content/tools/<id>.md` with `page_style: playground`; the playground is a small stub, `content/play/<id>.md`, with `tool: <id>` and `url: /<id>/play/`. The stubs are not listed, searched or in the sitemap. A tool's files (`data.json`, `logic.mjs`) stay under `/tools/<id>/`, where a static redirect page sends old `/tools/<id>/` page links (and `/tools/<id>/play/`) to the root address, keeping the `#` data. Links with data (`/<id>/#data=…` or `?name=value`) pass straight on to the playground. `tests/pages.test.mjs` fails if a tool lacks its stub. Samples come from `samples` in the tool's `data.json` (one dropdown), or from `example_link` for a tool with one mode.

## A tool is three files

```
static/tools/<id>/data.json    the data, the inputs, an example link, and examples with their expected results
static/tools/<id>/logic.mjs    export function run(data, input) -> the result below; one file, no imports
content/tools/<id>.md          the article: what it is for, the form ({{< tool "<id>" >}}), how to link, a section for agents
```

The logic is a pure function, so a browser, Node and an agent get the same answer.

```
{ ok, input, summary, matches: [{ id, label, detail }],
  notes: [ ... ],            // what the tool adjusted: duplicates merged, long items shortened, zero values dropped
  slots: { title, description, summary, legend, note },   // only the filled ones
  view:  { type: 'checklist' | 'pie' | 'bars' | 'flow' | 'journey' | 'table' | 'matrix' | 'timeline' | 'reach' | 'facts' | 'report', ... } }   // what the page draws
```

- **Optional text slots** (`title`, `description`, `summary`, `legend`, `note`) work on every tool. An empty slot is left out of the result and draws nothing on the page: no blank heading, no gap.
- **Input is forgiving**: pasted Markdown task lists, one item per line or comma separated, quotes around items with commas, arrows between steps, `1,000` and `40%` in numbers, same name in a different case, long and repeated items. Unusable input gives `ok: false` and a `summary` that says what to fix, never an exception.
- **Link-driven**: every input and slot can be set from the address, and the page keeps the address in step with what you type. A model builds the link and the person opens it. The data goes after `#` (`/pie-chart/#data=Done%3D5`), which stays in the browser and is never sent to a server; `?name=value` also works.
- **Preview mode**: add `mode=present` to a link to show only the result, large, with no header, article or controls. For reports and screenshots.
- **Edit mode**: add `mode=edit` to show only the tool: the result and the "Edit this view" inputs (open), with no article and no site header. For a link someone should be able to change.
- **Result bar**: four outlined buttons. `Download` (PNG, SVG, web page, Markdown file, JSON, print or PDF; Excalidraw on diagrams), `Embed` (copies an iframe for another page), `Preview` (only the result, large; the link carries `mode=present`) and `More` (view-only link, editable link, text as Markdown, the data a model receives, the credit line).
- **Embed**: the Embed button copies an `<iframe>` that shows the result on its own (present mode) in another page. The data stays in the address after `#`, and the credit line goes with it unless `credit=off`.
- **Credit line**: Present and saved images (PNG, SVG, web page, print) carry a small "Made with tools.eknath.dev" line so people who see a shared result can find the tool. `credit=off` in the link, or "Credit line" in the Download menu, leaves it out. It is never shown on the normal page, never repeated inside a report's tools, and never prints the link itself (the data in the link stays private).
- **Layout**: the article is on the left. The tool is on the right: the result is pinned, only the controls under it scroll.
- **Registry**: `/index.json` lists each tool's parameters, an input schema, and an example link in both forms.
- Input types in `data.json`: `number` and `text` (one line), `textarea` (many lines), `select` (a choice from a list in the data, used by the journey) and `choices` (checkboxes read from a list in the data; no tool uses it now).
- Compact links (`#z=`) are read with hard limits (120,000 characters of link, 200 KB when expanded, 30,000 characters per value) in `themes/tools/static/js/compact.mjs`, which has its own tests.
- Text from a link is always shown as plain text; markup in it is never run.

## Reports and sending links from a script

The command-line tool is one file and needs Node 18 or newer. Anywhere, with nothing to install, it fetches the tools from the site; inside a clone it reads `static/tools` and needs no network. It is published at `/cli.mjs` (`static/cli.mjs` is a link to the file in the repository root, so there is one copy).

```
curl -s https://tools.eknath.dev/cli.mjs | node - list                                 # every tool
curl -s https://tools.eknath.dev/cli.mjs | node - pie-chart '{"data":"Done=5, Open=3"}'  # run a tool, print JSON
npx github:Eganathan/EK-Tools pie-chart '{"data":"Done=5, Open=3"}'                    # the same, from the repository
```

Inside a clone:

```
node cli.mjs report summary.md --present --check --base https://tools.eknath.dev   # a link for a Markdown report; --check lists problems
node cli.mjs link pie-chart '{"data":"Done=5, Open=3"}'                            # a link for any tool
node cli.mjs bar-chart '{"data":"A=3, B=5"}'                                       # run a tool, print JSON
```

A report is Markdown. A fenced block named after a tool draws that tool: the first line may add a title, `@name value` lines set the tool's other inputs, and the rest is its main input. Long data is compressed into the link (`#z=`, deflate + base64url) so it fits in a Telegram message or an email; the page reads it back. The data is after `#`, so it never reaches a server.

A tool's `run(data, input, host)` may call `host.run(toolId, input)` to run another tool; the page and `cli.mjs` provide the host. The report uses this. Every tool still runs from its own `logic.mjs`.

## Run and check

```
node cli.mjs pie-chart '{"data": "Done=5, Open=3"}'   # run a tool, print JSON
npm test                                    # every example in every data.json must produce its expected matches
```

The registry for agents is `/index.json`: every tool with its page, logic, data and run command.

## Rules

- The article is complete without JavaScript: the form is hidden until it runs, and the table below it has the same answers.
- Add a tool only when three articles need it. Each new tool needs examples in its `data.json`.
- A new tool follows the [Link Tool Spec](https://qref.eknath.dev/specs/link-tool-spec/) (numbered rules and a checklist) and the [Building a Link Tool](https://qref.eknath.dev/skills/building-a-link-tool/) skill (the order of work). A tool with several modes needs a `samples` entry for each; a list-like input needs a row editor; a page turns on the edit-first layout with `edit_first: true`.
