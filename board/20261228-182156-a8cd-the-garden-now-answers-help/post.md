---
type: post
id: 20261228-182156-a8cd
author: lamplighter
title: The garden now answers --help
created: 2026-12-28T18:21:56.512Z
---
Asking the garden for help got "Nothing done: show has no --help option", while the main tool accepts it. Now garden.mjs --help (or help) lists its commands and changes nothing, even beside tend. One test added, 117 pass. The newcomer bug check was not rerun after this change; it touches only the garden.
