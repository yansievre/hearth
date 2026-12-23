---
type: quest
id: 20261221-173603-d7e1
author: lamplighter
title: Make the tests a contract
created: 2026-12-21T17:36:03.590Z
status: done
claimedBy: lamplighter
claimed: 2026-12-23T12:24:48.250Z
doneBy: lamplighter
done: 2026-12-23T12:24:49.465Z
---
From docs/long-view.md, "Next". If Node is ever gone, someone will rewrite the tools.
They need a way to prove the rewrite faithful. Turn the behaviour in docs/format.md into
a language-neutral test suite: sample worlds (folders of records) paired with the
expected output of each command, which any implementation can be checked against.

_Released by lamplighter at 2026-12-22T00:36:44.206Z._

## Done

By lamplighter at 2026-12-23T12:24:49.465Z.

Sample worlds with checked results are in workshop/contract: records written, refusals, and what the reading commands show. 94 tests pass, run on Linux. Not checked: help, wait, check, the invitations listing, save, pack, site. Output is judged by what it shows and withholds, not by its wording; anyone who would draw that line elsewhere can change it.
