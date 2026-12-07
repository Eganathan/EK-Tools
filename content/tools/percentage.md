---
title: "Percentage calculator"
description: "Two numbers in, every common percentage answer out: what is A% of B, A is what % of B, change, increase, decrease and difference, with the working shown."
tool: percentage
category: Charts and data
tags: [tool, calculator, percentage, maths]
wide: true
---

## What this is for

**Use it** when you have two numbers and want to know the percentage: a discount, a tip, a tax, a raise, how much a number grew, or what share one number is of another. Type A and B and every common question is answered at once, with the working shown so you can check it.

**Skip it** when you need compound growth over many periods or a loan; use a finance calculator.

The page is filled in from its address, so a person or an AI model can build the link and you only have to open it.

## The questions it answers

| Question | A and B mean | Working |
|---|---|---|
| What is A% of B? | A is the percent, B the number | A ÷ 100 × B |
| A is what % of B? | A is the part, B the whole | A ÷ B × 100 |
| A is B% of what number? | A is the part, B the percent | A ÷ (B ÷ 100) |
| Percentage change from A to B | A is before, B is after | (B − A) ÷ \|A\| × 100 |
| A increased by B% | A is the start, B the percent | A × (1 + B ÷ 100) |
| A decreased by B% | A is the start, B the percent | A × (1 − B ÷ 100) |
| Percentage difference between A and B | two values, neither is "the original" | \|A − B\| ÷ ((A + B) ÷ 2) × 100 |

When a question has no answer (for example, a percentage of 0), the page says why instead of showing a wrong number.

## Link to a filled-in view

Put the values in the address after `#`. The part after `#` stays in your browser and is never sent to a server, so it is the right place for private data. `?` works too. Two links to the same example:

{{< example-links "percentage" >}}

Add `mode=present` to any link to show only the result (view only), or `mode=edit` to show only the tool: the result and its inputs, with none of this article.

| Parameter | What it is |
|---|---|
| `a` | A: the first number. In "What is 20% of 150?", A is 20. Commas, a % sign and k, m or b (2.5k) are fine. |
| `b` | B: the second number. In "What is 20% of 150?", B is 150. |
| `mode` | Question to show first. One of `of`, `whatpercent`, `ofwhat`, `change`, `increase`, `decrease`, `difference`. Left empty, `of`. Every question is answered below; this one is shown large on top. |
| `decimals` | Decimal places: a whole number from 0 to 8. Left empty, 2. |

Without JavaScript, the `a` and `b` values in the link are the two numbers, and the answers are worked out from them by the page script.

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
node cli.mjs percentage '{"a": "20", "b": "150", "mode": "change"}'
```

The result is JSON: `ok`, `summary` (the answer to the question you chose), `matches` (one `{id, label, detail}` for each of the seven questions) and `view`, the data the page draws. A value that cannot be used gives `ok: false` and a `summary` that says what to fix.

In a report, use a block named `percentage`: the first number goes in the body and the rest on `@` lines.

````markdown
```percentage Discount
20
@b 150
@mode of
```
````

## Related

- [Tools home](/): all the tools, and the registry that lists their parameters.
