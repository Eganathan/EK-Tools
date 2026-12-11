---
title: "Sequence diagram: calls in order"
description: "Turn ordered actor-to-actor calls and replies into a sequence diagram, from a link."
tool: sequence
edit_first: true
category: Design and decisions
tags: [tool, sequence, design]
---

## What this is for

**Use it** when the order of calls between two to eight actors matters—such as an auth handshake, webhook flow, or retry sequence.

**Skip it** when you only have one chain of steps without named actors; use the flow tool.

## Try it

{{< example-links "sequence" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}
