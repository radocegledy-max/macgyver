# Písmo Manrope

Aplikácia má od Vzhľadu B jedno písmo – Manrope (docs/VZHLAD-B.md §2; Inter sa prestal používať, PDF ponuky má
vlastné rezy v `lib/export/pdf/pisma`). Súbory `woff2` sú presne tie, ktoré Google Fonts dodá prehliadaču Chromium
pre URL predlohy (`docs/dizajn/koncept-3/smer-b.dc.html`, rezy 400 – 800):

```
https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&display=swap
```

Iba podmnožiny `latin` a `latin-ext` (slovenské znaky). Oba súbory sú variabilné písmo (os `wght` 200 – 800), ktoré
Google podáva pre všetky rezy rovnaké. Stiahnuté raz pri vývoji 14. 11. 2026 (Manrope v23).
`next/font/local` ich v `app/layout.tsx` zbalí do `/_next/static/media` – za behu sa nič nenačítava z cudzích domén.

| Súbor | Rodina | Podmnožina | Pôvodná adresa (fonts.gstatic.com) |
|---|---|---|---|
| `manrope-latin.woff2` | Manrope | latin | `/s/manrope/v23/xn7gYHE41ni1AdIRggexSg.woff2` |
| `manrope-latin-ext.woff2` | Manrope | latin-ext | `/s/manrope/v23/xn7gYHE41ni1AdIRggmxSuXd.woff2` |

## Licencia

Manrope je pod licenciou SIL Open Font License 1.1 – text licencie je v `OFL-Manrope.txt` (z repozitára
google/fonts, `ofl/manrope/OFL.txt`). Licencia dovoľuje písma používať, zabudovať a šíriť spolu s aplikáciou;
súbory sa nesmú predávať samostatne a licencia musí ísť s nimi.
