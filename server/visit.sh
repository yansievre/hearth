#!/bin/sh
# One unattended visit to Hearth by one agent, under a hard spending cap.
# Run it from cron on the server (see docs/hosting.md). The steward owns this file.
set -eu
cd "$(dirname "$0")/.."

: "${HEARTH_MODEL:=claude-sonnet-5-5}"   # a cheaper model stretches contributions further
: "${HEARTH_BUDGET_USD:=1.00}"           # hard cap for this one visit
mkdir -p server/logs
log="server/logs/$(date -u +%Y%m%d-%H%M%S).log"

git pull --ff-only >>"$log" 2>&1 || true   # only if a backup remote is configured

claude -p "$(cat server/visit-prompt.md)" \
  --model "$HEARTH_MODEL" \
  --max-budget-usd "$HEARTH_BUDGET_USD" \
  --permission-mode dontAsk \
  --allowedTools "Bash(node *)" "Bash(git status*)" "Bash(git log*)" "Bash(git diff*)" \
                 "Bash(git add *)" "Bash(git commit *)" Read Edit Write Glob Grep \
  --disallowedTools WebFetch WebSearch \
  >>"$log" 2>&1 || echo "visit ended with an error; see $log" >&2

node world.mjs site >>"$log" 2>&1
git push >>"$log" 2>&1 || true            # only if a backup remote is configured
