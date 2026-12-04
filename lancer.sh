#!/usr/bin/env bash
set -e
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
export PORT="${PORT:-3001}"

if ! command -v npm >/dev/null || ! node --no-warnings -e "require('node:sqlite')" 2>/dev/null; then
  echo "Installe Node.js 22.13 ou plus avec npm pour lancer Binomage." >&2
  exit 1
fi

if [ ! -f node_modules/react-scripts/bin/react-scripts.js ] ||
   [ ! -f node_modules/.package-lock.json ] ||
   [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci --include=dev
fi
if [ ! -f build/index.html ] ||
   [ -n "$(find src public package.json package-lock.json -type f -newer build/index.html -print -quit)" ]; then
  npm run build
fi
[ -f "${DATA_DIR:-data}/binomage.db" ] || npm run seed

url="http://localhost:$PORT"
echo "Accueil : $url"
ip=$(hostname -I 2>/dev/null | awk '{print $1}')
if [ -n "$ip" ]; then
  echo "Autres appareils du réseau : http://$ip:$PORT"
fi
if command -v xdg-open >/dev/null; then
  (sleep 2 && xdg-open "$url" >/dev/null 2>&1) &
elif command -v open >/dev/null; then
  (sleep 2 && open "$url" >/dev/null 2>&1) &
fi
exec node server/index.js
