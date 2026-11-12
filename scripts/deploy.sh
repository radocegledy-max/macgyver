#!/usr/bin/env bash
# Nasadenie Rozpočtu (MacGuyver) bez výpadku.
#
#   scripts/deploy.sh             build → záloha DB → migrácie → seed vzoru → nové vydanie do voľného slotu
#                                 → kontrola zdravia → prepnutie → zastavenie starého slotu
#   scripts/deploy.sh --skuska    to isté do slotu „test“ (port 3319), bez migrácií a bez prepnutia;
#                                 po kontrole sa skúšobný slot zastaví
#   scripts/deploy.sh --bez-kontrol   preskočí typecheck, lint a testy (iba v núdzi)
#
# Ako to funguje: nginx má pre doménu dva porty (3310 = slot a, 3311 = slot b). Beží vždy jeden.
# Nové vydanie sa spustí v druhom slote; keď odpovedá na /api/zdravie správnou verziou, starý slot
# sa zastaví. Na zastavený port dostane nginx „connection refused“ a požiadavku pošle na druhý.
# Ak nové vydanie nenabehne, starý slot beží ďalej a skript skončí chybou.
set -euo pipefail

KOREN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ZAKLAD=/srv/macguyver
DOMENA=macguyver.napadovo.sk
PONECHAT_VYDANI=5
export PATH=/opt/node22/bin:$PATH
export NEXT_TELEMETRY_DISABLED=1

SKUSKA=0
KONTROLY=1
for arg in "$@"; do
  case "$arg" in
    --skuska) SKUSKA=1 ;;
    --bez-kontrol) KONTROLY=0 ;;
    *) echo "Neznámy prepínač: $arg" >&2; exit 2 ;;
  esac
done

krok() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
chyba() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || chyba "Spusti ako root."
exec 9>"$ZAKLAD/deploy.lock"
flock -n 9 || chyba "Iné nasadenie práve beží."
cd "$KOREN"

port_slotu() { sed -n 's/^PORT=//p' "$ZAKLAD/sloty/$1.env"; }

krok "Zdroj"
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || chyba "Nasadzuje sa iba z vetvy main."
[ -z "$(git status --porcelain)" ] || chyba "V repozitári sú necommitnuté zmeny – najprv commit."
if git rev-parse --abbrev-ref '@{u}' >/dev/null 2>&1; then git pull --ff-only; fi
VERZIA="$(git rev-parse --short HEAD)"
echo "verzia $VERZIA – $(git log -1 --format=%s)"

krok "Stav ostatných webov pred nasadením"
PRED="$(mktemp)"; PO="$(mktemp)"; trap 'rm -f "$PRED" "$PO"' EXIT
scripts/server/kontrola-webov.sh "$PRED"
echo "$(wc -l < "$PRED") riadkov uložených"

krok "Závislosti"
nice -n 15 corepack pnpm install --frozen-lockfile

if [ "$KONTROLY" = 1 ]; then
  krok "Typecheck, lint, testy"
  nice -n 15 corepack pnpm typecheck
  nice -n 15 corepack pnpm lint
  nice -n 15 corepack pnpm test
fi

krok "Build"
APP_VERZIA="$VERZIA" nice -n 15 corepack pnpm build
[ -f .next/standalone/server.js ] || chyba "Build nevytvoril .next/standalone/server.js."

krok "Vydanie"
VYDANIE="$ZAKLAD/releases/$(date -u +%Y%m%d-%H%M%S)-$VERZIA"
mkdir -p "$VYDANIE"
cp -a .next/standalone/. "$VYDANIE/"
# Tajomstvá do vydania nepatria (Next.js si .env kopíruje do standalone); číta ich systemd.
find "$VYDANIE" -maxdepth 1 -name '.env*' -delete
AKTIVNY="$(cat "$ZAKLAD/aktivny-slot" 2>/dev/null || true)"
# Prehliadače s načítanou starou verziou si ešte pýtajú staré súbory – necháme im ich.
if [ -n "$AKTIVNY" ] && [ -d "$ZAKLAD/sloty/$AKTIVNY/.next/static" ]; then
  cp -an "$ZAKLAD/sloty/$AKTIVNY/.next/static/." "$VYDANIE/.next/static/" || true
fi
chown -R root:macguyver "$VYDANIE"
chmod -R u=rwX,g=rX,o= "$VYDANIE"
echo "$VYDANIE"

if [ "$SKUSKA" = 1 ]; then
  NOVY=test
else
  if [ "$AKTIVNY" = a ]; then NOVY=b; else NOVY=a; fi

  if grep -q '"db:migrate"' package.json; then
    krok "Záloha databázy pred migráciou"
    set -a; . ./.env; set +a
    ZALOHA="$ZAKLAD/zalohy/pred-nasadenim-$(date -u +%Y%m%d-%H%M%S)-$VERZIA.dump"
    pg_dump --format=custom --no-owner --file="$ZALOHA" "$DATABASE_URL"
    chmod 600 "$ZALOHA"; echo "$ZALOHA ($(du -h "$ZALOHA" | cut -f1))"
    ls -1t "$ZAKLAD"/zalohy/pred-nasadenim-*.dump 2>/dev/null | tail -n +11 | xargs -r rm -f

    krok "Migrácie"
    nice -n 15 corepack pnpm db:migrate
  fi

  if grep -q '"db:seed"' package.json; then
    # vzorová zákazka (iba ak v databáze ešte nie je; opakované spustenie nič nezmení)
    krok "Seed vzorovej zákazky"
    nice -n 15 corepack pnpm db:seed
  fi

  if grep -q '"db:napln-spravu"' package.json; then
    # Správa (cenník po sekciách, šablóny, číselníky, nastavenia konfigurátorov) zo vzorovej zákazky; doplní iba chýbajúce
    krok "Naplnenie Správy"
    nice -n 15 corepack pnpm db:napln-spravu
  fi
fi
PORT="$(port_slotu "$NOVY")"
[ -n "$PORT" ] || chyba "Slot $NOVY nemá port v $ZAKLAD/sloty/$NOVY.env."

krok "Štart slotu $NOVY (port $PORT)"
ln -sfn "$VYDANIE" "$ZAKLAD/sloty/$NOVY"
systemctl restart "macguyver@$NOVY"

krok "Kontrola zdravia"
ZDRAVY=0
for _ in $(seq 1 60); do
  ODPOVED="$(curl -fsS -m 3 "http://127.0.0.1:$PORT/api/zdravie" 2>/dev/null || true)"
  if grep -q '"ok":true' <<<"$ODPOVED" && grep -q "\"verzia\":\"$VERZIA\"" <<<"$ODPOVED"; then ZDRAVY=1; break; fi
  sleep 1
done
if [ "$ZDRAVY" != 1 ]; then
  systemctl stop "macguyver@$NOVY" || true
  journalctl -u "macguyver@$NOVY" -n 30 --no-pager || true
  chyba "Nové vydanie nenabehlo (posledná odpoveď: ${ODPOVED:-žiadna}). Starý slot beží ďalej."
fi
echo "$ODPOVED"

if [ "$SKUSKA" = 1 ]; then
  krok "Skúška: zastavujem slot test"
  systemctl stop macguyver@test
  rm -f "$ZAKLAD/sloty/test"
  rm -rf "$VYDANIE"
  echo "Skúška nasadenia prešla. Ostrá prevádzka sa nezmenila."
  exit 0
fi

krok "Prepnutie"
echo "$NOVY" > "$ZAKLAD/aktivny-slot"
systemctl enable "macguyver@$NOVY" >/dev/null 2>&1
if [ -n "$AKTIVNY" ] && [ "$AKTIVNY" != "$NOVY" ]; then
  sleep 2
  systemctl stop "macguyver@$AKTIVNY"
  systemctl disable "macguyver@$AKTIVNY" >/dev/null 2>&1 || true
fi
VEREJNE="$(curl -fsS -m 10 "https://$DOMENA/api/zdravie" || true)"
grep -q "\"verzia\":\"$VERZIA\"" <<<"$VEREJNE" || chyba "Doména neodpovedá novou verziou: ${VEREJNE:-žiadna odpoveď}"
echo "https://$DOMENA → $VEREJNE"

krok "Upratanie starých vydaní"
POUZITE="$(readlink -f "$ZAKLAD/sloty/a" 2>/dev/null || true) $(readlink -f "$ZAKLAD/sloty/b" 2>/dev/null || true)"
ls -1dt "$ZAKLAD"/releases/*/ 2>/dev/null | tail -n +$((PONECHAT_VYDANI + 1)) | while read -r stare; do
  stare="${stare%/}"
  case " $POUZITE " in *" $stare "*) continue ;; esac
  rm -rf "$stare"; echo "zmazané $stare"
done

krok "Stav ostatných webov po nasadení"
scripts/server/kontrola-webov.sh "$PO"
if diff <(grep -v "^$DOMENA " "$PRED") <(grep -v "^$DOMENA " "$PO"); then
  echo "Ostatné weby bez zmeny."
else
  printf '\033[33m! Stav ostatných webov sa líši (riadky vyššie). Over, či to súvisí s nasadením.\033[0m\n'
fi

printf '\n\033[32m✓ Nasadené: verzia %s, slot %s, https://%s\033[0m\n' "$VERZIA" "$NOVY" "$DOMENA"
