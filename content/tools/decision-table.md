---
title: "Decision table"
description: "Yes/no conditions and the outcome for each combination, with the combinations no rule covers and the rules that disagree flagged."
tool: decision-table
edit_first: true
category: Design and decisions
tags: [tool, design, testing]
wide: true
---

## What this is for

**Use it** when an outcome depends on several yes/no conditions and you want to be sure every combination is decided: business rules, permissions, test cases for a rule with many inputs.

**Skip it** when you are choosing between options with scores: use the decision matrix. When conditions are not yes or no, split them first (for example "amount over 100" is a yes or no).

## What it checks

- **Missing:** a combination that no rule covers is added as a row with no outcome and flagged.
- **Conflict:** two rules that cover the same combination with different outcomes are flagged.
- **Either:** a `-` means either answer, so one rule can stand for several combinations.

## Try it

{{< example-links "decision-table" >}}

## Inputs

{{< tool-inputs >}}

## From the command line

{{< tool-cli >}}

## For agents

The first line names the conditions and then the outcome, separated by `|`. Each next line has `Y`, `N` or `-` for every condition and then the outcome. Use at most six conditions (64 combinations). Every flagged row is a decision the owner has not made: ask, do not guess.
