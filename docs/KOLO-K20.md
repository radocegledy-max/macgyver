# Kolo k20 – druhý prechod očami nad dátami firmy

Kolo k19 je v ostrej od 29. 11. 2026 01:25 UTC (verzia 001d6ec). Prvý prechod očami nad kópiou dát firmy (k19, 23
nálezov) nestihol: založenie zákazky „Zo vzoru“, „Z Excelu“ a „S AI sprievodcom“, skladanie 06, 07, 08, 12, 13, 15,
16 v novej zákazke, skripty firmy, odoslanie klientovi a uzamknutie verzie, Správu do hĺbky (Dlaždice a voľby, cenník,
šablóny, firmy, používatelia) a tmavý režim pri 1 440. Kolo k20:

1. **P2 – druhý prechod očami** týchto oblastí nad čerstvou kópiou ostrých dát → nálezy (`§4`);
2. **B – opravy** nálezov, ktoré nezávisia od zadávateľa (balíky podľa územia, `§2` doplní koordinátor po P2).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**, ak nález
výslovne nehovorí o chybe výstupu (vtedy rozhodne koordinátor). Zásady zadávateľa platia celé. Otázky pre zadávateľa
(25 z kola k17, rozhodnutia z k19 §4 – údaje firmy, nahradenie pôvodných položiek štartom, „celý byt“, PDF „Moduly“)
kolo **nerieši**.

## 1. Rozhodnutia

Doplní koordinátor po P2.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P2 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k20-gen` (main 001d6ec) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K20/p/` – **kód nemení** |

## 3. Odchýlky pri stavbe

## 4. Nálezy prechodu očami a čo sa opraví
