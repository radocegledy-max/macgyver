#!/usr/bin/env bash
# Overenie nasadeného vydania „naostro, ale bez ostrých dát“.
#
# Spustí TO ISTÉ vydanie, ktoré práve beží v ostrej prevádzke, v skúšobnom slote „test“ (port 3319)
# pod rovnakou systemd službou a rovnakými obmedzeniami (používateľ macguyver, ProtectSystem=strict…),
# ale proti testovacej databáze. Nad ním pustí E2E testy z repozitára a slot zastaví.
#
#   scripts/server/overenie-vydania.sh                      všetky E2E testy, projekt desk-1440
#   scripts/server/overenie-vydania.sh e2e/k4-cesta.spec.ts --project=mobil-390
#   NECHAT_BEZAT=1 scripts/server/overenie-vydania.sh …      slot po testoch nezastaví (ručné skúšanie)
#
# Ostrá doména, ostrá databáza ani sloty a/b sa nemenia.
set -euo pipefail
KOREN="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ZAKLAD=/srv/macguyver
PORT=3319
export PATH=/opt/node22/bin:$PATH
[ "$(id -u)" = 0 ] || { echo "Spusti ako root." >&2; exit 1; }
cd "$KOREN"

AKTIVNY="$(cat "$ZAKLAD/aktivny-slot")"
VYDANIE="$(readlink -f "$ZAKLAD/sloty/$AKTIVNY")"
[ -f "$VYDANIE/server.js" ] || { echo "Aktívne vydanie nenájdené." >&2; exit 1; }
echo "▸ Vydanie: $VYDANIE (ostrý slot $AKTIVNY)"

set -a; . ./.env; set +a
case "$DATABASE_URL_TEST" in */macguyver_test) ;; *) echo "DATABASE_URL_TEST musí byť macguyver_test." >&2; exit 1 ;; esac

# Prostredie skúšobného slotu: prepíše databázu a adresu z .env (druhý EnvironmentFile má prednosť).
# AI sa v skúšobnom slote NIKDY nevolá naostro: odpovede dáva mock z e2e/ai-mock.json (služba nevidí /home,
# preto kópia v zdieľanom priečinku). To isté VIES (overenie IČ DPH): mock z e2e/vies-mock.json – E2E testy
# skutočnú službu ec.europa.eu nevolajú (v ostrých slotoch a/b sa VIES_MOCK_SUBOR nenastavuje).
MOCK="$ZAKLAD/shared/tmp/ai-mock.json"
MOCK_VIES="$ZAKLAD/shared/tmp/vies-mock.json"
install -m 640 -o root -g macguyver e2e/ai-mock.json "$MOCK"
install -m 640 -o root -g macguyver e2e/vies-mock.json "$MOCK_VIES"
umask 077
cat > "$ZAKLAD/sloty/test.env" <<ENV
PORT=$PORT
DATABASE_URL=$DATABASE_URL_TEST
APP_URL=http://127.0.0.1:$PORT
BETTER_AUTH_URL=http://127.0.0.1:$PORT
AI_MOCK_SUBOR=$MOCK
VIES_MOCK_SUBOR=$MOCK_VIES
VIES_MAX_OVERENI=1000
ENV

upratat() {
  if [ "${NECHAT_BEZAT:-0}" != 1 ]; then
    systemctl stop macguyver@test 2>/dev/null || true
    rm -f "$ZAKLAD/sloty/test" "$MOCK" "$MOCK_VIES"
    printf 'PORT=%s\n' "$PORT" > "$ZAKLAD/sloty/test.env"
  else
    echo "Slot test beží ďalej na http://127.0.0.1:$PORT (zastav: systemctl stop macguyver@test)."
  fi
}
trap upratat EXIT

echo "▸ Testovacia databáza (vymazanie a migrácie)"
nice -n 15 corepack pnpm -s db:test:obnov

echo "▸ Štart slotu test"
ln -sfn "$VYDANIE" "$ZAKLAD/sloty/test"
systemctl restart macguyver@test
for _ in $(seq 1 40); do
  curl -fsS -m 2 "http://127.0.0.1:$PORT/api/zdravie" 2>/dev/null | grep -q '"ok":true' && break
  sleep 1
done
curl -fsS -m 3 "http://127.0.0.1:$PORT/api/zdravie"; echo

echo "▸ E2E testy proti slotu test"
if [ "$#" -eq 0 ]; then set -- --project=desk-1440; fi
PLAYWRIGHT_BASE_URL="http://127.0.0.1:$PORT" nice -n 15 corepack pnpm -s test:e2e "$@"
