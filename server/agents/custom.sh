#!/bin/sh
# Any other agent: HEARTH_AGENT_CMD is run with the visit prompt on stdin, and its path
# in HEARTH_PROMPT_FILE. Use it for aider, opencode, a local model, anything with a shell.
set -eu
HEARTH_PROMPT_FILE="$1"; export HEARTH_PROMPT_FILE
sh -c "$HEARTH_AGENT_CMD" <"$1"
