---
title: "Diff: what changed between two texts"
description: "Show what changed between an old and a new text, line by line, with the changed places marked."
tool: diff
page_style: playground
category: Design and decisions
tags: [tool, design]
---

## What this is for

**Use it** to show exactly what changed between two versions of a config, a piece of code, an API response or a paragraph, so a reader sees the change and not two long texts.

**Skip it** for a long history of changes or for files on disk: use `git diff`. Skip it for a side-by-side in words: use compare.

## Inputs

{{< tool-inputs >}}

Two long texts make a long link. A link over 1,500 characters is compressed for you (see [how the links work](/how-links-work/)). If you write the link by hand and the texts are long, show only the changed part and a few lines around it.

## From the command line

{{< tool-cli >}}
