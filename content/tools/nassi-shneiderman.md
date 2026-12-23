---
title: "Nassi–Shneiderman diagram from pseudocode"
description: "Turn pseudocode into a Nassi–Shneiderman diagram (structogram) that shows the logic of an algorithm as nested blocks, from a link."
tool: nassi-shneiderman
page_style: playground
category: Design and decisions
tags: [tool, design, pseudocode, algorithm, structogram]
---

## What this is for

A **Nassi–Shneiderman diagram**, also called a structogram, shows an algorithm as blocks inside blocks. There are no arrows: a choice splits its block in two, and a loop wraps the steps it repeats.

**Use it** when you want the structure of an algorithm to be plain before or after writing the code.

**Skip it** when the logic jumps between distant steps; draw a [program flowchart](/diagram/) instead.

## What you can write

| Write | It draws |
|:------|:---------|
| Any other line | A step |
| `if ...`, `else if ...`, `else` | A choice with a Yes and a No side |
| `while ...`, `for ...`, `for each ...` | A loop tested at the start |
| `repeat` ... `until ...` | A loop tested at the end |
| `end` | The end of the nearest block |

Braces work too, including `do { ... } while (...)`. If the text has no `end` and no `}`, indentation says where each block stops. A line starting with `//` or `#` is a comment.

The result also gives the pseudocode back, tidied, in the Markdown download. It reads structure only: it does not run or check the code.

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
