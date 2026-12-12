#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js is required. Install Node.js 22.12 or newer from https://nodejs.org/"
  read -r -p "Press Enter to close..."
  exit 1
fi

node -e 'const v = process.versions.node.split(".").map(Number); const ok = (v[0] === 20 && v[1] >= 19) || (v[0] === 22 && v[1] >= 12) || v[0] > 22; if (!ok) { console.error("Use Node.js 20.19+ or 22.12+. Current: " + process.versions.node); process.exit(1); }'

if [ ! -d node_modules ]; then
  echo "Installing dependencies for the first run..."
  npm install --no-audit --no-fund
fi

echo ""
echo "Starting STUDIO at http://127.0.0.1:5173"
echo "Keep this Terminal window open while using the app."
npm run dev -- --open
