---
title: "Remove location data"
description: "Take the hidden details out of a photo before you share it: where it was taken, the camera and the time. Done on your device; the picture is never uploaded."
area: browser
# Hidden for now: not in the home page, the lists or the search, but the page itself still works. Remove the next three lines to show the Browser tools area.
_build:
  list: never
  render: always
browser_tool: remove-location-data
category: Browser tools
tags: [tool, privacy, images]
wide: true
---

## What this is for

**Use it** before you send or post a photo. Phone photos often carry the place they were taken, to a few metres, plus the camera and the time. This tool shows what is hidden in each picture and gives you a clean copy.

**Your pictures stay on your device.** Nothing is uploaded: the page reads the file, cleans it and offers it for download, all in your browser. You can turn off your connection after the page has loaded and it still works.

## What it removes and what it keeps

- **Removed from a JPEG:** the Exif details (place, camera, time, editing software), XMP and IPTC details, comments, and other hidden blocks.
- **Removed from a PNG:** text notes, Exif details and the last-changed time.
- **Kept:** the picture itself, byte for byte. It is **not** re-saved, so there is no loss of quality. The colour profile stays so colours look the same.
- **Kept:** the rotation of a JPEG, so a phone photo does not turn sideways.

## What it cannot do

It cannot hide what is **in** the picture: a street sign, a house number, a face or a reflection. It also cannot recall a copy you already shared. HEIC (iPhone's default format) and WebP are not supported yet; the tool tells you when it is given one.

## Try it
