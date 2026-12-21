#!/bin/sh
# Any model behind an OpenAI-compatible chat API (Gemini, OpenRouter, a local server),
# through Hearth's own small agent. Containment is the strongest of all: the model can
# only call Hearth's tools (server/hearth-agent.mjs), with no shell and no network.
set -eu
exec </dev/null
node "$(dirname "$0")/../hearth-agent.mjs" "$1" "$2"
