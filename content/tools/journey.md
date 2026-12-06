---
title: "Guided journey: one step at a time"
description: "Walk through a method one step at a time: what to do, what to produce, and a check before you move on. Pick a ready journey or write your own."
tool: journey
category: Guides and reports
wide: true
tags: [tool, guide, journey]
---

## What this is for

**Use it** when you are following a method with many steps and want to be walked through it, not read it. The journey shows one step at a time: what to do, what to produce (the output), and a check (the guard) you must pass before you move on. Your notes for each step stay in this browser.

**Skip it** when you only need the facts. The full article for each journey is linked below.

Ready journeys come from the skills on QuickRef:

- **High-Level Design**: from an idea to a design you can defend, in 11 steps.
- **Problem Solving**: from a vague problem to a tested answer, in 10 steps.
- **Writing a Technical Article**: from a source to a page a stranger can follow, in 11 steps.

Or write your own steps, one per line: `Title | Do | Output | Guard`. Separate several things to do with `;`.

## Link to a filled-in view

The place you are at is part of the link, so a model can open a journey at the right step for you. Use `at` for the current step and `done` for the steps already finished. The first link opens the editable journey; the second shows only the current step.

{{< example-links "journey" >}}

| Parameter | What it is |
|---|---|
| `preset` | Which ready journey: `hld`, `problem-solving` or `technical-writing`. Leave it out to use your own steps. |
| `steps` | Your own steps, one per line: `Title \| Do \| Output \| Guard`. Several things to do are separated by `;`. |
| `at` | The step you are on, as a number. Left out, it is the first step not done. |
| `done` | The steps already finished, as numbers separated by commas, for example `1,2,3`. |

Your notes are never part of the link. They stay in your browser.

### Optional text

Every tool also accepts five optional text parameters. Leave any of them out and nothing is drawn for it.

| Parameter | What it is |
|---|---|
| `title` | A heading above the result. |
| `description` | One or two sentences on what the result shows. |
| `summary` | A headline for people. Left out, the tool writes its own. |
| `legend` | How to read it. |
| `note` | A footnote: a source, a date or a caveat. |

## For agents

Build a link with the journey, the step the user is on and what is finished, and give it to them. Or run the logic without a browser:

```bash
node cli.mjs journey '{"preset": "hld", "at": "3", "done": "1,2"}'
```

The result is JSON: `ok`, `summary` (for example "Step 3 of 11: Constraints and reach (2 done, 18%)"), `matches` (every step with its status: `done`, `current` or `todo`) and `view`, which holds each step in full: its question, what to do, the output and the guard. A journey name that does not exist, or no steps at all, gives `ok: false` and a `summary` that says what to fix. Step numbers that are out of range are ignored and listed in `notes`.

## Related

- [High-Level Design](https://qref.eknath.dev/skills/high-level-design/), [Problem Solving](https://qref.eknath.dev/skills/problem-solving/) and [Writing a Technical Article](https://qref.eknath.dev/skills/technical-writing/): the full articles behind each journey.
- [Tools home](/): all the tools.
