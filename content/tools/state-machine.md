---
title: "State machine"
description: "The states of a thing and the moves between them, drawn, with unreachable states, dead ends and conflicting moves flagged."
tool: state-machine
edit_first: true
category: Design and decisions
tags: [tool, design]
wide: true
---

## What this is for

**Use it** when something has a life cycle (an order, a share, a sync, a sign-in) and you want to check that it makes sense: every state can be reached, every state that is not final has a way out, and one event never leads to two places.

**Skip it** when the order of steps is all there is and nothing can go back or branch: use the flow tool. For who calls whom over time, use the sequence tool.

## What it checks

- **Unreachable:** nothing leads to the state from the start.
- **Dead end:** a state with no way out that you did not mark as final.
- **Conflict:** the same event in the same state leads to two different states.

## Try it

{{< example-links "state-machine" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}

## For agents

Write one move per line as `From -> To: event`. Give the start state and the final states when you know them: without final states, every state with no way out counts as final, so a missing exit cannot be found. The drawing comes from the diagram tool; the findings are in the summary.
