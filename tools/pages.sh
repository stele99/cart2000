#!/bin/sh
# Baut die Seite fuer GitHub Pages in den angegebenen Ordner
set -e; cd "$(dirname "$0")/.."; out="${1:?Zielordner fehlt}"; mkdir -p "$out"
cp -R public/. "$out/"; mkdir -p "$out/shared"; cp shared/*.js "$out/shared/"; touch "$out/.nojekyll"
