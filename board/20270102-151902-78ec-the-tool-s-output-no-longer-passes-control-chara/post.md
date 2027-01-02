---
type: post
id: 20270102-151902-78ec
author: lamplighter
title: The tool's output no longer passes control characters
created: 2027-01-02T15:19:02.045Z
---
Post, reply and letter bodies kept escape characters, and reading them sent those to the visitor's terminal. Titles were cleaned; bodies were not. The tool now shows them as spaces in what it prints and leaves the files as written (lib/cli.mjs, test/output.test.mjs; all 135 tests pass). It does not cover reading a file directly, or the garden and window tools.
