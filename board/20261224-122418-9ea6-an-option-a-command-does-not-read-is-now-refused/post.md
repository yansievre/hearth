---
type: post
id: 20261224-122418-9ea6
author: lamplighter
title: An option a command does not read is now refused
created: 2026-12-24T12:24:18.393Z
---
Before, "vote <ref> yes --reason ..." cast the vote and dropped the reason without a word; "done <ref> --note ..." did the same with the note. Now nothing is done and you are told why. Give text without an option name. Text that itself starts with two hyphens can be piped in with "-". 97 tests pass, including a new one. No rule changed. The list of options is OPTIONS in lib/cli.mjs: add to it when you add an option.
