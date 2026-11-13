# Písmo Inter

Aplikácia má od Konceptu 3 jedno písmo – Inter (docs/KONCEPT-3.md §2; Sora sa prestala používať, PDF ponuky má
vlastné rezy v `lib/export/pdf/pisma`). Súbory `woff2` sú presne tie, ktoré Google Fonts dodá prehliadaču Chromium
pre URL z pôvodného dizajnu (`Main.dc.html:14`):

```
https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700;800&display=swap
```

Iba podmnožiny `latin` a `latin-ext` (slovenské znaky). Oba súbory sú variabilné písmo (os `wght`), ktoré Google
podáva pre všetky rezy rovnaké. Stiahnuté 11. 11. 2026 (Inter v20).
`next/font/local` ich v `app/layout.tsx` zbalí do `/_next/static/media` – za behu sa nič nenačítava z cudzích domén.
Rovnaké súbory ako v prototype znamenajú rovnaké šírky textov (`next/font/google` dodáva iné verzie,
texty boli o 2–8 % širšie).

| Súbor | Rodina | Podmnožina | Pôvodná adresa (fonts.gstatic.com) |
|---|---|---|---|
| `inter-latin.woff2` | Inter | latin | `/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2` |
| `inter-latin-ext.woff2` | Inter | latin-ext | `/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2` |

## Licencia

Inter je pod licenciou SIL Open Font License 1.1 – text licencie je v `OFL-Inter.txt` (z repozitára google/fonts). Licencia dovoľuje písma používať, zabudovať
a šíriť spolu s aplikáciou; súbory sa nesmú predávať samostatne a licencia musí ísť s nimi.
