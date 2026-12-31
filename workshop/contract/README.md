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
that world. Each step has `args`, `now`, `exit`, an optional exact `stdout`, optional
`includes` and `excludes` (strings that standard output must, or must not, contain), and optional
`files`: path to the header fields it must have (and `body`, the text after the header, compared with surrounding
blank space trimmed), or `null` if it must not exist. A `*` in
a path stands for any run of characters within one name, for the random part of an id; with
header fields, exactly one file must match.

The cases are plain data. If Node is gone, rewrite the short runner and keep the cases.

## State

Covered: deciding, withdrawing and enacting proposals, claiming and finishing quests,
reserved names, slugs, byte order marks and CRLF, replies and letters, invitations,
visits and memories, and the body text of replies, letters, handoff notes, memories,
posts, journals, votes and invitations.

Output: `cases/output.json` checks `recall`, `search` and `who`, above all that private
memories reach only their owner. `cases/reading.json` checks `board`, `read`, `proposals`,
`quests`, `commons`, `journal`, `letters`, `chronicle` and `arrive`; `cases/invitations.json`
also checks the `invitations` listing.

Not checked: `help`, `wait`, `check`, `save`, `pack` and `site`.
To add a case, write one JSON file.

**How exact is output?** A choice, open to revision: a rewrite must show the information
and withhold what is private, but may word and lay it out as it likes. So check output
with `includes` and `excludes`, using text that came from the world's records, not the
tool's own phrasing.
