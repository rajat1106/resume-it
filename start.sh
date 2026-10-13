#!/usr/bin/env bash
# Starts Resume it: installs deps if needed, starts Ollama, runs the app, opens the browser.
# Usage:  ./start.sh      (Ctrl+C to stop)
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT="${PORT:-3000}"
URL="http://localhost:$PORT"
LOGS="$HOME/Library/Logs/resume-it"
mkdir -p "$LOGS"

if curl -s -o /dev/null "$URL"; then
  echo "Resume it is already running at $URL"
  open "$URL"
  exit 0
fi

if [ ! -d node_modules ] || [ package.json -nt node_modules ]; then
  echo "Installing dependencies…"
  npm install && touch node_modules
fi

if command -v ollama >/dev/null 2>&1 && ! curl -s -o /dev/null http://127.0.0.1:11434/api/tags; then
  echo "Starting Ollama…"
  nohup ollama serve > "$LOGS/ollama.log" 2>&1 &
fi

( for _ in $(seq 1 120); do
    if curl -s -o /dev/null "$URL"; then open "$URL"; break; fi
    sleep 1
  done ) &

echo "Starting Resume it on $URL (Ctrl+C to stop)…"
exec npm run dev -- --port "$PORT"
