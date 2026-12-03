#!/usr/bin/env bash
# Lanceur Binomage : build (si besoin) + serveur local + ouverture du navigateur.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
PORT="${PORT:-3001}"

[ -d node_modules ] || npm install
# Reconstruit le site si le code a changé depuis le dernier build
if [ ! -d build ] || [ -n "$(find src public -newer build/index.html -type f 2>/dev/null | head -1)" ]; then
  npm run build || exit 1
fi
# Parrains de test si la base est vide
[ -f data/binomage.db ] || npm run seed

IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "Sur ce PC : http://localhost:$PORT   |   Autres appareils du réseau : http://$IP:$PORT"
(sleep 2 && xdg-open "http://localhost:$PORT" >/dev/null 2>&1) &
PORT="$PORT" exec node server/index.js
