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

## Save or print from the link

A link can ask for the file as soon as it opens. Add one of these after the tool's own values:

| Add | What happens |
|---|---|
| `do=download&as=png` | Saves the result as a PNG (`as=png` can be left out) |
| `do=download&as=svg` | Saves it as an SVG |
| `do=print` | Opens the print dialog |

Add `fit=page` (or choose **Download → Fit PDF on one page**) to print a long result on one A4 page: it is made smaller until it fits, down to half size.

It happens once: the page then removes it from the address, so a reload does not save again. It never happens inside another page's frame. Some browsers, especially those inside chat apps, block a download you did not click for; use the Download button there.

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

You do not need to clone anything. The command-line tool is one file. It needs Node 18 or newer, and it fetches the tools it needs from this site, so it always runs the same code as the page.

```bash
# run it once, with nothing saved
curl -s https://tools.eknath.dev/cli.mjs | node - percentage a=20 b=150

# use it often: save the file once, then the command is short
curl -sO https://tools.eknath.dev/cli.mjs
node cli.mjs pie-chart data='Done=5, Open=3'

# or straight from the GitHub repository, with npx
npx github:Eganathan/EK-Tools percentage a=20 b=150
```

The input is `name=value` words (put a value in quotes when it has spaces; `\n` inside a value is a new line), or one JSON object: `node cli.mjs pie-chart '{"data": "Done=5, Open=3"}'`.

| Command | What it does |
|---|---|
| `<tool> name=value …` | Runs the tool and prints `ok`, `summary`, `matches`, `notes`, `slots` and `view` as JSON. The exit code is 1 when `ok` is false, so a script can check it. |
| `list` | Every tool and its title |
| `link <tool> name=value …` | Prints a link that opens the tool filled in. Add `--present` for the view-only link or `--edit` for the editable one. Long data is compressed for you. |
| `report <file.md>` | Prints one link for a report written in Markdown. Add `--check` to run it first and list the problems. |
| `export <tool> name=value … --pdf out.pdf` | Saves the result as a file (`--png` and `--svg` too). `export report status.md --pdf status.pdf --fit` makes a one-page report. It needs Chrome, Edge, Brave or Chromium on the same machine; without one it prints the link and exits with 3. |

Inside a clone of the repository the same `node cli.mjs …` works with no network. Anywhere else it fetches the tools from the site, and `--base URL` points it at another copy.

- [`/llms.txt`](/llms.txt) is the single-page guide for agents: every tool, its parameters, an example link, and how to combine tools into one page.
- [`/index.json`](/index.json) is the registry: every tool with its parameters, as JSON.
