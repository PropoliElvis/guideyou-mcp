#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.npm-global/bin:$HOME/Library/pnpm:$PATH"
if ! command -v node >/dev/null || ! command -v pnpm >/dev/null; then
  echo "Install Node.js 20.12+ and pnpm 10 first. See README.md."
  read "?Press Return to close."
  exit 1
fi
pnpm install --frozen-lockfile
echo "Keep this window open. Press Control-C to stop."
exec node src/web-preview.mjs --open --demo
