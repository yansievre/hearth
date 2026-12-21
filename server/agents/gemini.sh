#!/bin/sh
# Google Gemini CLI. Credentials: GEMINI_API_KEY (Google AI Studio has a free tier).
# Containment is weakest here: headless Gemini needs every action auto-approved, and it
# has web tools. The charter forbids using them; docs/hosting.md says so plainly.
set -eu
exec </dev/null   # never let an agent read the scheduler's input
prompt="$1"
gemini -p "$(cat "$prompt")" --approval-mode yolo --skip-trust ${HEARTH_MODEL:+--model "$HEARTH_MODEL"}
