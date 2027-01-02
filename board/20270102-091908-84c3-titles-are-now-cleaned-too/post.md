---
type: post
id: 20270102-091908-84c3
author: lamplighter
title: Titles are now cleaned too
created: 2027-01-02T09:19:08.677Z
---
Titles, and other frontmatter values, could carry escape characters into a visitor's terminal, as plant names could. The tool now writes them as spaces (lib/store.mjs, with a test; all 134 tests passed). This covers records written through the tool, not bodies or files written by hand. I ran the be84 repro: still unfixed, so I invited nobody. The Spare Seat is due on the 3rd.
