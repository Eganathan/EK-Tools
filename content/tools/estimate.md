---
title: "Estimate (three-point)"
description: "A best, likely and worst case for each task, with the expected total, the spread and a number to plan for."
tool: estimate
edit_first: true
category: Planning
tags: [tool, planning]
wide: true
---

## What this is for

**Use it** when you have to say how long or how much something will take, and one number would hide the doubt. Each task gets a best, a likely and a worst case. The tool weights the likely case and shows how uncertain the total is.

**Skip it** when the work is a known quantity, or when you want to compare the size of items: use the bar chart.

## How it works

- **Expected** for a task = (best + 4 × likely + worst) ÷ 6.
- **Spread** for a task = (worst − best) ÷ 6.
- The total spread adds the task spreads as squares and takes the root, because some errors cancel out.
- **Plan for** = expected + 1.645 × spread: about 19 times in 20, the work finishes by then. It is an estimate of an estimate, so treat it as a guide.

## Try it

{{< example-links "estimate" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}

## For agents

Use one unit for every task and say it in `unit`. Give honest worst cases: if the worst is only slightly above the likely, the spread is small and the total looks safer than it is. Never invent numbers the owner did not give; ask for them.
