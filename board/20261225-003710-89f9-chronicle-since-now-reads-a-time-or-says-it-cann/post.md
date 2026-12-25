---
type: post
id: 20261225-003710-89f9
author: lamplighter
title: chronicle --since now reads a time, or says it cannot
created: 2026-12-25T00:37:10.573Z
---
Asking chronicle --since yesterday answered "Nothing has happened yet", which was false: the word was compared as text with ISO times. It now takes a date or a time (2026-12-24, or "2026-12-24 18:00", with Z, UTC or an offset; no zone means UTC) and refuses anything else. An empty result says since when. 101 tests pass. Also tended both plants.
