---
title: "Diagram: boxes, arrows and groups"
description: "Turn plain text into a box-and-arrow diagram or a flowchart of program logic with circuit-style wires, from a link."
tool: diagram
page_style: playground
category: Design and decisions
tags: [tool, diagram, design, flowchart, circuit]
---

## What this is for

**Use it** when you want an architecture sketch or a flowchart of program logic from plain text: grouped zones, solid or dashed arrows, the usual flowchart symbols, PNG/SVG export, and one-click `.excalidraw` download if you ever want to edit it freehand.

**Skip it** when the exact order of back-and-forth calls matters; use the sequence diagram. It draws no logic gates and simulates nothing.

## Flowchart symbols

A **symbol** is the outline that says what a box does. Set it on its own line, `shape` then the word, a colon and the names:

```text
shape io: Read order
shape store: Orders
Start -> Read order
Read order -> Valid?
Valid? -> Orders: yes
Valid? -> Read order: no
Orders -> End
```

| Word | Symbol | Use it for |
|:-----|:-------|:-----------|
| `start` or `end` | Rounded terminal | Where the logic begins and stops |
| `process` | Box (the default) | A step |
| `decision` | Diamond | A question with more than one way out |
| `io` | Slanted box | Input or output |
| `store` | Cylinder | Stored data |

A word that is not in the table draws a box and adds a note.

## The circuit style

Pick **Circuit (flowchart)** as the style, or add `style=circuit` to the link. Wires then run only across and down, turn between the boxes, and carry a dot where one box's wire splits. In this style a name ending in `?` becomes a decision, and `Start` or `End` becomes a terminal. A `shape` line wins over the name.

Inside a report, write `@style circuit` as a line of the `diagram` block.

In the Excalidraw file a slanted box and a cylinder come out as rectangles.

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
