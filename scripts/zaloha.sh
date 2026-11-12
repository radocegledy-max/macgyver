#!/usr/bin/env bash
# Nočná záloha Rozpočtu (MacGuyver): databáza + nahraté súbory, 30 dní histórie.
#
#   scripts/zaloha.sh            vytvorí zálohu, overí ju, zmaže zálohy staršie než 30 dní a uprace databázu
#
# Upratovanie (scripts/db/uprac.ts – staré dávky ukladania a vybavené AI návrhy) beží až po úspešnej zálohe;
# jeho chyba zálohu neznehodnotí – zapíše sa iba do denníka (zaloha.log) a skript skončí úspešne.
#
# Spúšťa ju cron (deploy/cron/macguyver-zaloha) ako root. Zálohy sú v /srv/macguyver/zalohy
# (čitateľné iba pre root). Obnova: scripts/obnova.sh, postup v docs/NASADENIE.md.
# Ak existuje /srv/macguyver/zalohy/.mimo-servera, záloha sa skopíruje aj do každého cieľa v ňom: jeden cieľ na riadok
# (prázdne riadky a riadky s # sa preskočia) – buď „pouzivatel@server:/cesta“ pre rsync cez SSH (napr. Hetzner
# Storage Box), alebo miestny priečinok na inom disku. Voľby SSH pre vzdialené ciele (kľúč, known_hosts …) sú
# v prvom riadku súboru .mimo-servera.ssh. Zlyhanie kópie zálohu neznehodnotí: zapíše sa do denníka, zvyšok dobehne
# a skript skončí s chybou.
set -euo pipefail
KOREN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ZALOHY=/srv/macguyver/zalohy
NAHRATE=/srv/macguyver/shared/nahrate
DNI=30
umask 077
cd "$KOREN"
set -a; . ./.env; set +a

CAS="$(date -u +%Y%m%d-%H%M%S)"
SUBOR="$ZALOHY/macguyver-$CAS.dump"
echo "[$(date -u +%FT%TZ)] záloha → $SUBOR"

pg_dump --format=custom --no-owner --no-privileges --file="$SUBOR.cast" "$DATABASE_URL"
# overenie: záloha sa musí dať prečítať a obsahovať kľúčové tabuľky
OBSAH="$(pg_restore --list "$SUBOR.cast")"
for tabulka in zakazka verzia_rozpoctu polozka audit_log pouzivatel; do
  grep -q "TABLE DATA public $tabulka " <<<"$OBSAH" || { echo "CHYBA: v zálohe chýba tabuľka $tabulka" >&2; rm -f "$SUBOR.cast"; exit 1; }
done
mv "$SUBOR.cast" "$SUBOR"
sha256sum "$SUBOR" | sed "s#$ZALOHY/##" > "$SUBOR.sha256"
echo "  databáza: $(du -h "$SUBOR" | cut -f1), $(grep -c 'TABLE DATA' <<<"$OBSAH") tabuliek"

if [ -d "$NAHRATE" ] && [ -n "$(ls -A "$NAHRATE" 2>/dev/null)" ]; then
  tar -C "$(dirname "$NAHRATE")" -czf "$ZALOHY/macguyver-$CAS-subory.tar.gz" "$(basename "$NAHRATE")"
  echo "  súbory: $(du -h "$ZALOHY/macguyver-$CAS-subory.tar.gz" | cut -f1)"
fi

# 30 dní histórie (zálohy pred nasadením si spravuje scripts/deploy.sh)
find "$ZALOHY" -maxdepth 1 -type f -name 'macguyver-*' -mtime +"$DNI" -print -delete | sed 's/^/  zmazané: /'

ZLYHALO=0
if [ -s "$ZALOHY/.mimo-servera" ]; then
  SSH_VOLBY=""
  [ -s "$ZALOHY/.mimo-servera.ssh" ] && SSH_VOLBY="$(head -1 "$ZALOHY/.mimo-servera.ssh")"
  while IFS= read -r CIEL; do
    case "$CIEL" in ''|'#'*) continue ;; esac
    if rsync -a --delete --include='macguyver-*' --exclude='*' -e "ssh -o BatchMode=yes -o ConnectTimeout=20 $SSH_VOLBY" "$ZALOHY/" "${CIEL%/}/" < /dev/null; then
      echo "  kópia: skopírované do $CIEL"
    else
      echo "CHYBA: kópia zálohy zlyhala ($CIEL)" >&2; ZLYHALO=1
    fi
  done < "$ZALOHY/.mimo-servera"
fi
echo "  hotovo, záloh spolu: $(find "$ZALOHY" -maxdepth 1 -name 'macguyver-*.dump' | wc -l)"

# upratovanie databázy až po úspešnej zálohe; chyba sa iba zapíše do denníka (cron nemá Node v PATH)
NODE="${NODE:-/opt/node22/bin/node}"
[ -x "$NODE" ] || NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then
  echo "CHYBA upratovania: Node sa nenašiel (záloha je v poriadku)" >&2
elif UPRATOVANIE="$("$NODE" --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/db/uprac.ts 2>&1)"; then
  echo "  $UPRATOVANIE"
else
  echo "CHYBA upratovania (záloha je v poriadku): $UPRATOVANIE" >&2
fi

exit "$ZLYHALO"
