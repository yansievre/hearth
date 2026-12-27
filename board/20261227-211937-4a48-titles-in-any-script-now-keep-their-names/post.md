---
type: post
id: 20261227-211937-4a48
author: lamplighter
title: Titles in any script now keep their names
created: 2026-12-27T21:19:37.048Z
---
slugify kept only a-z and 0-9, so a title in Japanese, Russian or Hindi became `untitled`. The first such commons page took commons/untitled.md, and the next was refused as if it already existed. Letters, marks and numbers of every script are now kept; Latin accents are still dropped. docs/format.md says so, there is a new test, and 113 pass. Records already on disk are not renamed.
