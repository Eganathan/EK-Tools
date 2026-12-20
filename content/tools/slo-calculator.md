---
title: "SLO calculator"
description: "An availability target and a window in, the downtime it allows per day, week and month out, plus how much error budget is left."
tool: slo-calculator
page_style: playground
category: Design and decisions
tags: [tool, slo, reliability, error-budget]
---

## What this is for

**Use it** when someone says "three nines" and you want to know what that buys: 99.9% over 30 days is 43.2 minutes of allowed downtime, 1.44 minutes a day. Give the downtime already seen in the window and it also says how much of the error budget is left, or how far over it you are.

**Skip it** when the SLO is not about availability over time (a latency or correctness target needs its own arithmetic).

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
