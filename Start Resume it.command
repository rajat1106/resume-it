#!/bin/zsh
# Double-click to start Resume it: installs deps if needed, starts Ollama,
# starts the app, and opens it in your browser. Close this window to stop it.

cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT=3000
URL="http://localhost:$PORT"
LOGS="$HOME/Library/Logs/resume-it"
mkdir -p "$LOGS"

# Already running? Just open it.
if curl -s -o /dev/null "$URL"; then
  echo "Resume it is already running."
  open "$URL"
  exit 0
fi

# Dependencies (first run, or after package.json changes)
if [ ! -d node_modules ] || [ package.json -nt node_modules ]; then
  echo "Installing dependencies…"
  npm install && touch node_modules || { echo "npm install failed"; read -k1; exit 1; }
fi

# Local model engine
if command -v ollama >/dev/null 2>&1 && ! curl -s -o /dev/null http://127.0.0.1:11434/api/tags; then
  echo "Starting Ollama…"
  nohup ollama serve > "$LOGS/ollama.log" 2>&1 &
fi

# Open the browser once the app answers
( for i in {1..120}; do
    if curl -s -o /dev/null "$URL"; then open "$URL"; break; fi
    sleep 1
  done ) &

echo "Starting Resume it on $URL (close this window to stop)…"
exec npm run dev -- --port $PORT
