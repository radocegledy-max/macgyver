#!/usr/bin/env bash
# Návrat k staršiemu vydaniu Rozpočtu (MacGuyver) bez výpadku – keď sa nové vydanie správa zle.
#
#   scripts/navrat.sh                 vypíše vydania, ktoré sú na serveri (najnovšie hore)
#   scripts/navrat.sh <vydanie>       spustí dané vydanie v druhom slote, overí zdravie a prepne naň
#
# <vydanie> je názov priečinka z /srv/macguyver/releases (napr. 20261112-010155-81dbdd8).
# Databázu skript nemení. Ak nové vydanie prinieslo migráciu, ktorú staré nepozná, obnov aj databázu
# zo zálohy pred nasadením (scripts/obnova.sh, docs/NASADENIE.md).
set -euo pipefail
ZAKLAD=/srv/macguyver
DOMENA=macguyver.napadovo.sk
[ "$(id -u)" = 0 ] || { echo "Spusti ako root." >&2; exit 1; }
exec 9>"$ZAKLAD/deploy.lock"
flock -n 9 || { echo "Práve beží nasadenie." >&2; exit 1; }

AKTIVNY="$(cat "$ZAKLAD/aktivny-slot")"
BEZI="$(readlink -f "$ZAKLAD/sloty/$AKTIVNY")"
if [ "$#" -eq 0 ]; then
  echo "Vydania na serveri (beží: $(basename "$BEZI"), slot $AKTIVNY):"
  ls -1dt "$ZAKLAD"/releases/*/ | xargs -n1 basename | sed 's/^/  /'
  exit 0
fi

VYDANIE="$ZAKLAD/releases/$1"
[ -f "$VYDANIE/server.js" ] || { echo "Vydanie $1 neexistuje." >&2; exit 1; }
VERZIA="${1##*-}"
if [ "$AKTIVNY" = a ]; then NOVY=b; else NOVY=a; fi
PORT="$(sed -n 's/^PORT=//p' "$ZAKLAD/sloty/$NOVY.env")"

echo "▸ Štart vydania $1 v slote $NOVY (port $PORT)"
ln -sfn "$VYDANIE" "$ZAKLAD/sloty/$NOVY"
systemctl restart "macguyver@$NOVY"
ZDRAVY=0
for _ in $(seq 1 60); do
  ODPOVED="$(curl -fsS -m 3 "http://127.0.0.1:$PORT/api/zdravie" 2>/dev/null || true)"
  if grep -q '"ok":true' <<<"$ODPOVED" && grep -q "\"verzia\":\"$VERZIA\"" <<<"$ODPOVED"; then ZDRAVY=1; break; fi
  sleep 1
done
if [ "$ZDRAVY" != 1 ]; then
  systemctl stop "macguyver@$NOVY" || true
  echo "✗ Vydanie nenabehlo (${ODPOVED:-bez odpovede}). Beží ďalej pôvodné vydanie v slote $AKTIVNY." >&2
  exit 1
fi
echo "$ODPOVED"

echo "▸ Prepnutie"
echo "$NOVY" > "$ZAKLAD/aktivny-slot"
systemctl enable "macguyver@$NOVY" >/dev/null 2>&1
sleep 2
systemctl stop "macguyver@$AKTIVNY"
systemctl disable "macguyver@$AKTIVNY" >/dev/null 2>&1 || true
echo "https://$DOMENA → $(curl -fsS -m 10 "https://$DOMENA/api/zdravie")"
echo "✓ Beží vydanie $1 v slote $NOVY."
