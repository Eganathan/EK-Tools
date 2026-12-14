---
title: "SQL formatter"
description: "Lay out a query clause by clause, with subqueries indented. Your SQL stays on your device."
area: browser
browser_tool: sql-formatter
group: data
category: Browser tools
tags: [tool, data]
wide: true
---

## What this is for

**Use it** to read a long query from a log or an ORM, or to tidy one before a review.

**What you type stays on your device.** Nothing is sent anywhere, and nothing goes in the address.

## What it does

- A clause on each line, one selected column per line, subqueries and CASE indented.
- Keywords in upper case, lower case or as written.
- The result is checked against what you gave: only spaces, line breaks and keyword case can change.

## Good to know

- It does **not** check that the SQL is correct or safe to run.
- A string ending in a backslash before its quote means different things to different databases, so such a query is left alone.
- Stored procedures are not laid out well.
- Up to 2,000,000 characters.
