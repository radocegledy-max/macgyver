#!/usr/bin/env bash
# Obnova databázy Rozpočtu (MacGuyver) zo zálohy.
#
#   scripts/obnova.sh --skuska [súbor.dump]     obnoví zálohu do dočasnej databázy macguyver_obnova,
#                                               porovná počty riadkov s ostrou databázou a dočasnú zmaže
#   scripts/obnova.sh --naostro súbor.dump      PREPÍŠE ostrú databázu zálohou (aplikáciu najprv zastav!)
#
# Bez súboru sa pri skúške vezme posledná nočná záloha. Postup krok za krokom: docs/NASADENIE.md.
set -euo pipefail
KOREN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ZALOHY=/srv/macguyver/zalohy
[ "$(id -u)" = 0 ] || { echo "Spusti ako root." >&2; exit 1; }
cd "$KOREN"
set -a; . ./.env; set +a

REZIM="${1:-}"; SUBOR="${2:-}"
[ -n "$SUBOR" ] || SUBOR="$(ls -1t "$ZALOHY"/macguyver-*.dump 2>/dev/null | head -1)"
[ -f "$SUBOR" ] || { echo "Záloha nenájdená: ${SUBOR:-žiadna}" >&2; exit 1; }
if [ -f "$SUBOR.sha256" ]; then (cd "$(dirname "$SUBOR")" && sha256sum -c --quiet "$(basename "$SUBOR").sha256") || { echo "Kontrolný súčet zálohy nesedí." >&2; exit 1; }; fi

TABULKY="zakazka verzia_rozpoctu modul sekcia polozka vymera katalog_polozka katalog_cena audit_log pouzivatel nastavenia"
pocty() { for t in $TABULKY; do printf '%s=%s\n' "$t" "$(psql "$1" -Atc "select count(*) from $t")"; done; }

case "$REZIM" in
  --skuska)
    DOCASNA=macguyver_obnova
    ADRESA="${DATABASE_URL%/*}/$DOCASNA"
    echo "▸ Skúška obnovy zo súboru $SUBOR do dočasnej databázy $DOCASNA"
    sudo -u postgres dropdb --if-exists "$DOCASNA"
    sudo -u postgres createdb -O macguyver -E UTF8 -T template0 --lc-collate=C.UTF-8 --lc-ctype=C.UTF-8 "$DOCASNA"
    trap 'sudo -u postgres dropdb --if-exists "$DOCASNA"' EXIT
    pg_restore --no-owner --no-privileges --exit-on-error --dbname="$ADRESA" "$SUBOR"
    echo "▸ Počty riadkov (obnovená | ostrá teraz)"
    paste -d' ' <(pocty "$ADRESA") <(pocty "$DATABASE_URL" | sed 's/.*=/| /')
    echo "▸ Kontrola migrácií a triggerov v obnovenej databáze"
    psql "$ADRESA" -Atc "select 'migrácií: ' || count(*) from drizzle.__drizzle_migrations" 2>/dev/null || psql "$ADRESA" -Atc "select 'schémy: ' || string_agg(nspname, ', ') from pg_namespace where nspname not like 'pg_%' and nspname <> 'information_schema'"
    psql "$ADRESA" -Atc "select 'triggerov: ' || count(*) from pg_trigger where not tgisinternal"
    echo "✓ Záloha sa dá obnoviť. Dočasná databáza sa teraz zmaže."
    ;;
  --naostro)
    [ -n "${2:-}" ] || { echo "Pri obnove naostro uveď súbor zálohy." >&2; exit 1; }
    if systemctl is-active --quiet macguyver@a || systemctl is-active --quiet macguyver@b; then
      echo "Aplikácia beží. Najprv ju zastav: systemctl stop macguyver@a macguyver@b" >&2; exit 1
    fi
    read -r -p "Ostrá databáza macguyver sa PREPÍŠE zálohou $SUBOR. Napíš OBNOVIT: " ODPOVED
    [ "$ODPOVED" = OBNOVIT ] || { echo "Zrušené."; exit 1; }
    POISTKA="$ZALOHY/pred-obnovou-$(date -u +%Y%m%d-%H%M%S).dump"
    pg_dump --format=custom --no-owner --no-privileges --file="$POISTKA" "$DATABASE_URL"; chmod 600 "$POISTKA"
    echo "▸ Poistná záloha súčasného stavu: $POISTKA"
    pg_restore --no-owner --no-privileges --clean --if-exists --exit-on-error --single-transaction --dbname="$DATABASE_URL" "$SUBOR"
    pocty "$DATABASE_URL"
    echo "✓ Obnovené. Spusti aplikáciu: systemctl start macguyver@$(cat /srv/macguyver/aktivny-slot)"
    ;;
  *) sed -n '2,9p' "$0"; exit 2 ;;
esac
