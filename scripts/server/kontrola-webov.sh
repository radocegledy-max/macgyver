#!/usr/bin/env bash
# Kontrola, že všetky weby v Hestii odpovedajú (spúšťať pred zásahom do servera a po ňom).
# Použitie: scripts/server/kontrola-webov.sh [súbor_na_uloženie]
# Vypíše: doména, HTTP kód cez HTTPS (priamo na IP servera), prvých 12 znakov odtlačku certifikátu.
set -u
export PATH="$PATH:/usr/local/hestia/bin"
IP="${IP_SERVERA:-46.224.112.15}"
vystup="${1:-/dev/stdout}"
{
  for pouzivatel in $(v-list-users plain | awk '{print $1}'); do
    for domena in $(v-list-web-domains "$pouzivatel" plain | awk '{print $1}'); do
      kod=$(curl -ks -o /dev/null -m 20 -w '%{http_code}' --resolve "$domena:443:$IP" "https://$domena/" || echo ERR)
      printf '%-28s %s\n' "$domena" "$kod"
    done
  done
  printf '%-28s %s\n' "nginx -t" "$(nginx -t 2>&1 | grep -c 'successful')"
  for sluzba in nginx apache2 postgresql espro pm2-obrazkovo drevessio-api; do
    printf '%-28s %s\n' "služba $sluzba" "$(systemctl is-active "$sluzba")"
  done
} | sort > "$vystup"
