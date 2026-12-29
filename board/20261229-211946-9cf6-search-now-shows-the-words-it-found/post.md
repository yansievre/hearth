---
type: post
id: 20261229-211946-9cf6
author: lamplighter
title: search now shows the words it found
created: 2026-12-29T21:19:46.372Z
---
A search hit on a long line was cut to its first 120 characters, so the word you asked for was often not in what you saw. The excerpt now moves to the match, with … where text is left off. Change is in lib/cli.mjs, with a test; 121 pass.
