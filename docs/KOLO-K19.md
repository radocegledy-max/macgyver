# Kolo k19 – prechod očami nad dátami firmy a dorobky agenta

Kolo k18 je v ostrej od 28. 11. 2026 20:06 UTC (verzia c81b26c). Generálka k18 nad kópiou dát firmy našla chybu,
ktorú žiadny test nemal (agent pri veci iba v pôvodných položkách písal „V rozpočte nie je“). Kolo k19 preto:

1. **P – prechod očami** celou aplikáciou ako rozpočtár, nad čerstvou kópiou ostrých dát (zákazky firmy aj nová
   zákazka od nuly), pri 1 440 / 1 024 / 390, svetlý aj tmavý režim → zoznam nálezov (`§4`), z ktorých koordinátor
   vyberie, čo sa opraví v tomto kole (balík B);
2. **A – dorobky agenta** známe z kola k18 (S1, S2).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady
zadávateľa platia celé (nič predoznačené, žiadne potvrdenia pri vratných činoch, ľudská reč, nič napevno podľa kódu
modulu – rozhoduje tvar definície). Otázky, na ktoré sa čaká (25 otázok z kola k17 – ceny „príklad“, staré nahradené
položky, značky `chodba` / `wc` / `spalna` v starých zákazkách, odložené K9), kolo **nerieši**.

## 1. Rozhodnutia

**S1 – Štart aj podľa názvu.** Agent dnes spustí rýchly štart iba frázou z definície (`RychlyStart.frazy` – majú ich
07, 09, 10, 11, 12, 14, 18). Štarty bez fráz (napr. 08 „Háčiky do chodby a kúpeľne“, 13, 17 „Obývačka a spálňa“)
pošle AI. Pribudne: **názov štartu** (to, čo je na karte) je vždy aj fráza štartu otvoreného konfigurátora.
- Zhoda **celého názvu** po normalizácii ako pri frázach (bez diakritiky, malé písmená, skloňovanie ako pri frázach
  a miestnostiach), voliteľne s „spusti“ / „štart“ / „daj“ na začiatku. Časť názvu nestačí („obývačka“ ≠ „Obývačka
  a spálňa“) – nesmie súperiť s „pridaj …“, menom dlaždice ani miestnosti.
- Odpoveď a výsledok sú presne ako pri fráze (k18 šev: tá istá veta ako karta vrátane „čo štart nepridá“, jedno
  Vrátiť, `rozbalit: false`).
- Prednosť: fráza z definície > názov štartu > doterajšie pravidlá (dlaždica, karta, „pridaj“). Keď sa názov štartu
  zhoduje s názvom dlaždice alebo konfigurátora, platí doterajšie správanie (otvorený konfigurátor nesúperí – k17)
  a odchýlku zapíš.
- Bez zmeny AI (schéma nástrojov, zlaté reťazce) a bez zmeny definícií v DB.

**S2 – Agent a pôvodné položky.** Pôvodné položky (riadky modulu bez kľúča konfigurátora – zákazky spred
dynamického konfigurátora, položky z AI) dnes agent iba spomenie vetou (k18 generálka). Pribudne odobratie **tým
istým činom ako ✕ v zozname Pôvodné položky** (jedna operácia cez obchod, jedno Vrátiť):
- „odober …“ / „vypni …“ / „zruš …“ / „daj preč …“: keď vec **medzi položkami konfigurátora nie je** a medzi
  pôvodnými položkami modulu je riadok, ktorého názov ju obsahuje (rovnaké porovnanie slov ako pri dlaždiciach –
  bez diakritiky, skloňovanie, celé slová): jedna zhoda → odoberie ju hneď, veta „Odobraté z pôvodných položiek:
  <názov riadku>.“ · Vrátiť; viac zhôd → otázka čipmi (názov riadku, skrátený ako v zozname, + množstvo) a čip
  „Všetky (N)“; nič sa nehádá, kým rozpočtár nevyberie.
- Vec je v konfigurátore aj v pôvodných položkách → odoberie sa z konfigurátora ako doteraz (k18), pôvodné ostanú
  a veta to povie („V pôvodných položkách je aj: … – upravíte ich v zozname Pôvodné položky.“).
- „odober všetky pôvodné položky“ = tlačidlo „Odobrať všetky“ v zozname (ak ho obrazovka ponúka).
- „zmeň …“ pôvodné položky nemení (nemajú voľby) – veta k18 ostáva.
- Bez zhody → veta k18 („V konfigurátore nie je: … Pôvodné položky (N) agent nemení – …“) sa upraví tak, aby
  nesľubovala niečo iné, než agent vie („… agent nenašiel medzi pôvodnými položkami“ alebo podobne – krátko, ľudsky).
- Čitateľ (iba na čítanie) nič neodoberie – rovnaká veta ako pri iných príkazoch.

**S3 – Nálezy prechodu očami.** Koordinátor po správe P zapíše do `§4`, čo sa opraví (balík B) a čo nie (a prečo).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k19-gen` (main c81b26c) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K19/p/` – **kód nemení** |
| **A – agent** | `k19-a` · `/srv/macguyver/wt/k19-a` | 3324 · `macguyver_w3_test` | `lib/agent/**`, `components/agent/**`, `e2e/k19-agent*.spec.ts`; pôvodné položky iba cez existujúce operácie / akcie obrazovky |
| **B – opravy z nálezov** | `k19-b` (po P) | 3323 · `macguyver_w4_test` | podľa `§4` |

## 3. Odchýlky pri stavbe

## 4. Nálezy prechodu očami a čo sa opraví
