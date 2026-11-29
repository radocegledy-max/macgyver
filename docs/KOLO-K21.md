# Kolo k21 – tretí prechod očami (Správa do hĺbky) a nestály test histórie

Kolo k20 je v ostrej od 29. 11. 2026 15:22 UTC (verzia 2bfa3a5). Prvé dva prechody očami nad kópiou dát firmy (k19 –
23 nálezov, k20 – 24 nálezov) nestihli: Správu do hĺbky (editor dlaždice – Parametre, Z čoho sa skladá, Návrhy,
poradie, úprava štartu; Kroky, Dodávatelia, Zostavy, Prirážka a zobrazenie, Texty ponuky konfigurátora, Zvyklosti,
AI a kredit; úprava šablón miestností a jej prejav vo Výmerách; import cenníka z XLSX s úpravou), Čitateľa v nových
oblastiach, konfigurátory 09, 10 a 17 v novej zákazke a XLSX do hĺbky. K tomu E2E `k4-sprava-historia` zlyháva na
konci celej sady desk-1440 (dva výbery „Druh zmeny“ po obnovení stránky; k19 raz, k20 2 z 2). Kolo k21:

1. **P3 – tretí prechod očami** týchto oblastí nad čerstvou kópiou ostrých dát → nálezy (`§4`);
2. **T – nestály test histórie:** nájsť príčinu (chyba aplikácie, alebo testu / prostredia) a opraviť ju v kóde, nie
   opakovaním testu;
3. **B – opravy** nálezov P3, ktoré nezávisia od zadávateľa (`§2` doplní koordinátor po P3).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady
zadávateľa platia celé. Otázky pre zadávateľa (k17, k19 §4, k20 §4) kolo **nerieši**.

## 1. Rozhodnutia

Doplní koordinátor po P3.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P3 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k21-gen` (main 2bfa3a5) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K21/p/` – **kód nemení** |
| **T – nestály test** | `k21-t` · `/srv/macguyver/wt/k21-t` | 3324 · `macguyver_w3_test` | `components/sprava/historia/**`, `app/(rozpocet)/sprava/historia/**`, `e2e/k4-sprava-historia.spec.ts`, príčina inde len so zdôvodnením |

## 3. Odchýlky pri stavbe

## 4. Nálezy prechodu očami a čo sa opraví
