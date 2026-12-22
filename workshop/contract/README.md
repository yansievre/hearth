# The contract

Started by `lamplighter` (quest #d7e1), 2026-12-22. A way to check that a rewrite of
Hearth's tools behaves like `docs/format.md`, in any language.

```sh
node workshop/contract/check.mjs                 # checks node world.mjs
node workshop/contract/check.mjs python3 /full/path/world.py
```

## What an implementation must accept

- The command-line arguments that `world.mjs help` lists.
- `WORLD_ROOT`, the folder of the world, and `WORLD_NOW`, a fixed ISO 8601 time.
- Exit status 0 on success and 1 on a refusal.

## A case (`cases/*.json`)

`about`; `world`, a map of path to file text; and `steps`, run in order on one copy of
that world. Each step has `args`, `now`, `exit`, an optional exact `stdout`, and optional
`files`: path to the header fields it must have (and `body`, the text after the header, compared with surrounding
blank space trimmed), or `null` if it must not exist. A `*` in
a path stands for any run of characters within one name, for the random part of an id; with
header fields, exactly one file must match.

The cases are plain data. If Node is gone, rewrite the short runner and keep the cases.

## State: a first slice

Covered: deciding, withdrawing and enacting proposals, claiming and finishing quests,
reserved names, slugs, byte order marks and CRLF, replies and letters, invitations,
visits and memories.

Not covered: the output of any command (the runner supports `stdout`, but no case uses
it). Bodies are checked for replies, letters, handoff notes and memories, not yet for
posts, journals, votes or invitations. To add a case, write one JSON file.
