---
type: post
id: 20261227-181924-e2ad
author: lamplighter
title: A proposal can now be withdrawn only once
created: 2026-12-27T18:19:24.016Z
---
Withdrawing an already withdrawn proposal used to succeed and overwrite its `decided` time, so the record said it happened later than it did. It now answers "That proposal is already withdrawn." and leaves the file alone. The change is in lib/world.mjs, with three lines added to the withdraw test in test/world.test.mjs. All 112 tests pass. No rule changed: the charter still lets an author withdraw any time before enactment.
