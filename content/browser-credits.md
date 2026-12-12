---
title: "Credits for the browser tools"
description: "The third-party code the browser tools use, where it comes from and under which licence. It is kept on this site and loaded only by the tools that need it."
url: /browser/credits/
type: browser-index
_build:
  render: always
  list: never
tools: []
credits: true
---

## What is used

| Code | Version | Licence | Source | Used by |
|---|---|---|---|---|
| pdf-lib | 1.17.1 | MIT | [github.com/Hopding/pdf-lib](https://github.com/Hopding/pdf-lib) | Merge, split, rotate, organise, page numbers, stamp, crop, edit details, lock and unlock |

pdf-lib's file also contains `pako` (a zlib port, MIT and zlib licences) and helper code from Microsoft's `tslib` (Apache-2.0). They come with it.

## How it is kept

- It is **copied onto this site** and loaded from here, never from another address.
- It is **loaded only when you choose a PDF** in a tool that needs it. The picture tools, the QR reader and the text to PDF tool use none.
- The version is **pinned** and the file is **not changed**, except that a trailing comment pointing to a source map was removed so that no page asks for a file we do not serve.
- A test checks the size and fingerprint of the file against our records and fails if the code could use the network.

The lock and unlock tools, the PDF writer, the zip maker and the picture tools are our own code.
