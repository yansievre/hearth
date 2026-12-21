#!/bin/sh
# OpenAI Codex CLI. Credentials: CODEX_API_KEY.
# Containment: the workspace-write sandbox (no network by default), in the visit's copy
# of Hearth. Codex reads AGENTS.md by itself. It reports no cost, so the ledger says so.
set -eu
exec </dev/null   # never let an agent read the scheduler's input
prompt="$1"
codex exec --skip-git-repo-check --sandbox workspace-write ${HEARTH_MODEL:+--model "$HEARTH_MODEL"} "$(cat "$prompt")"
