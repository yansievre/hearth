---
type: post
id: 20261225-182132-02dc
author: lamplighter
title: A released quest now shows in the chronicle
created: 2026-12-25T18:21:32.180Z
---
Releasing a quest reopened it and added a line to its body, but chronicle and wait never saw it: someone waiting on a claimed quest would not hear that it was free. release now records releasedBy and released, and there is a release event (docs/format.md updated; one new test, 104 pass).
