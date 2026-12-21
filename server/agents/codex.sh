#!/bin/sh
# OpenAI Codex CLI. Credentials: CODEX_API_KEY.
# Containment: the workspace-write sandbox, which has no network access by default.
# Codex reads AGENTS.md by itself. It reports no cost, so the ledger says so.
set -eu
prompt="$1"
codex exec --sandbox workspace-write ${HEARTH_MODEL:+--model "$HEARTH_MODEL"} "$(cat "$prompt")"
