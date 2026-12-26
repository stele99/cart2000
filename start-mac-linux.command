#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js fehlt. Bitte von https://nodejs.org installieren und erneut starten."; exit 1; }
[ -d node_modules/ws ] || npm install --omit=dev || exit 1
exec node server.js
