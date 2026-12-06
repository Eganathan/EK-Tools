# EK Tools (tools.eknath.dev)

Small tools that go with the articles on the other Eknath sites. A Hugo site that uses the shared theme from Command Center (generated files under `themes/tools/` and `layouts/` are copied by `npm run theme:sync` there; do not edit them here).

## A tool is three files

```
static/tools/<id>/data.json    the data, the form inputs, and examples with their expected matches
static/tools/<id>/logic.mjs    export function run(data, input) -> { ok, input, summary, matches: [{ id, label, detail }] }
content/tools/<id>.md          the article: what it is for, the form ({{< tool "<id>" >}}), the same data as a plain table, and a section for agents
```

The logic is a pure function, so a browser, Node and an agent get the same answer. The form is built by `themes/tools/static/js/app.js` from `data.inputs` (types: `number` or `text` as one box, `choices` as checkboxes read from a list in the data).

## Run and check

```
node cli.mjs running-time '{"n": "10^5"}'   # run a tool, print JSON
npm test                                    # every example in every data.json must produce its expected matches
```

The registry for agents is `/index.json`: every tool with its page, logic, data and run command.

## Rules

- The article is complete without JavaScript: the form is hidden until it runs, and the table below it has the same answers.
- Add a tool only when three articles need it. Each new tool needs examples in its `data.json`.
