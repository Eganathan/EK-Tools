---
title: "Diagram: flowchart, UML activity, data flow and architecture"
description: "Turn plain text into a program flowchart, a UML activity diagram, a data flow diagram (DFD) or an architecture diagram of program logic and systems, from a link."
tool: diagram
page_style: playground
category: Design and decisions
tags: [tool, diagram, design, flowchart, uml, dfd, control-flow-graph, circuit]
---

## What this is for

**Use it** when you want to show program logic, a workflow, how data moves, or how a system is put together, from plain text. It draws grouped zones, solid or dashed arrows and the standard symbols, and saves as PNG, SVG or an `.excalidraw` file you can edit by hand.

**Skip it** when the order of calls over time matters: use the [sequence diagram](/sequence/). It draws no logic gates and simulates nothing.

## Which diagram

A **notation** is an agreed set of symbols. Pick it as the style, or add `style=` to the link.

| You want to show | Use |
|:-----------------|:----|
| The paths through a piece of code (program flowchart, control flow) | `style=flowchart` |
| A workflow with choices and jobs done side by side (UML activity diagram) | `style=activity` |
| How data moves through a system (data flow diagram, DFD) | `style=dfd` |
| How parts of a system connect (architecture) | `sketch` or `clean` |
| How parts talk to each other over time | [Sequence diagram](/sequence/) |
| The structure of an algorithm, from pseudocode | [Nassi–Shneiderman diagram](/nassi-shneiderman/) |

In the three notations the arrows run only across and down, turn between the boxes, and carry a dot where one box's arrow splits. Inside a report, write `@style flowchart` (or `activity`, `dfd`) as a line of the `diagram` block.

## Symbols

A **symbol** is the outline that says what a box is. Set it on its own line: `shape`, then the word, a colon and the names.

```text
shape io: Read order
shape store: Orders
Start -> Read order
Read order -> Valid?
Valid? -> Orders: yes
Valid? -> Read order: no
Orders -> End
```

| Word | Draws | Used in |
|:-----|:------|:--------|
| `start`, `end` | A rounded terminal; in UML activity a filled circle and a ringed one | Flowchart, activity |
| `process` | A box (the default) | All |
| `decision` | A diamond | Flowchart, activity |
| `io` | A slanted box, for input or output | Flowchart |
| `store` | A cylinder; in a data flow diagram a box open on one side | Flowchart, DFD |
| `entity` | An outside person or system that sends or receives data | DFD |
| `fork`, `join` | A bar where work splits into side-by-side jobs, or waits for them | Activity |

A word that is not in the table draws a box and adds a note.

## What each notation does for you

- **Program flowchart:** a name ending in `?` becomes a decision, and `Start` or `End` becomes a terminal. A `shape` line wins over the name.
- **UML activity:** the same two name rules. A label on the way out of a decision is written as a guard, such as `[yes]`. The start and end circles carry no name.
- **Data flow:** processes are rounded. A note tells you when data goes from one outside party or store to another with no process between them, and when a flow has no name.

In the Excalidraw file a slanted box, a cylinder and an open data store come out as rectangles.

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
