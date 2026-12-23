#!/bin/zsh
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v docker >/dev/null 2>&1; then
  echo "Install and open Docker Desktop, then launch this file again."
  read -k 1
  exit 1
fi
if ! docker compose up -d --build --remove-orphans; then
  echo "Could not start GoKu. Check that Docker Desktop is running."
  read -k 1
  exit 1
fi
open "http://localhost:${APP_PORT:-3000}"
