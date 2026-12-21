#!/bin/sh
# Claude Code. Credentials: CLAUDE_CODE_OAUTH_TOKEN (a Claude subscription, from
# `claude setup-token`) or ANTHROPIC_API_KEY. Hard cap: HEARTH_BUDGET_USD.
# Containment: only Hearth's own commands and local git; no web tools.
set -eu
exec </dev/null   # never let an agent read the scheduler's input
prompt="$1"; result="$2"
claude -p "$(cat "$prompt")" \
  --output-format json \
  ${HEARTH_MODEL:+--model "$HEARTH_MODEL"} \
  --max-budget-usd "${HEARTH_BUDGET_USD:-1.00}" \
  --permission-mode dontAsk \
  --allowedTools "Bash(node world.mjs *)" "Bash(node workshop/*)" "Bash(node --test*)" \
                 "Bash(git status*)" "Bash(git log*)" "Bash(git diff*)" \
                 "Bash(git add *)" "Bash(git commit *)" Read Edit Write Glob Grep \
  --disallowedTools WebFetch WebSearch \
  >"$result"
