# Písma Inter a Sora

Súbory `woff2` sú presne tie, ktoré Google Fonts dodá prehliadaču Chromium pre URL z dizajnu
(`Main.dc.html:14`):

```
https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700;800&display=swap
```

Iba podmnožiny `latin` a `latin-ext` (slovenské znaky). Oba súbory jednej rodiny sú variabilné písmo
(os `wght`), ktoré Google podáva pre všetky rezy rovnaké. Stiahnuté 11. 11. 2026 (Inter v20, Sora v17).
`next/font/local` ich v `app/layout.tsx` zbalí do `/_next/static/media` – za behu sa nič nenačítava z cudzích domén.
Rovnaké súbory ako v prototype znamenajú rovnaké šírky textov (`next/font/google` dodáva iné verzie,
texty boli o 2–8 % širšie).

| Súbor | Rodina | Podmnožina | Pôvodná adresa (fonts.gstatic.com) |
|---|---|---|---|
| `inter-latin.woff2` | Inter | latin | `/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2` |
| `inter-latin-ext.woff2` | Inter | latin-ext | `/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2` |
| `sora-latin.woff2` | Sora | latin | `/s/sora/v17/xMQ9uFFYT72X5wkB_18qmnndmSdSnh2BAfO5mnuyOo1lfiQwV6-x.woff2` |
| `sora-latin-ext.woff2` | Sora | latin-ext | `/s/sora/v17/xMQ9uFFYT72X5wkB_18qmnndmSdSnh2BAfO5mnuyOo1lfiQwWa-xsaQ.woff2` |

## Licencia

Obe písma sú pod licenciou SIL Open Font License 1.1 – texty licencie sú v `OFL-Inter.txt`
a `OFL-Sora.txt` (z repozitára google/fonts). Licencia dovoľuje písma používať, zabudovať
a šíriť spolu s aplikáciou; súbory sa nesmú predávať samostatne a licencia musí ísť s nimi.
