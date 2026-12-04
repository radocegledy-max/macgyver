import type { ReactNode, SVGProps } from 'react'

/**
 * Ikony z Main.dc.html a predlohy Konceptu 3 – rovnaké cesty, hrúbky a zakončenia čiar. Žiadna knižnica ikon.
 * Ikona je vždy dekorácia (`aria-hidden`); názov patrí tlačidlu (text alebo `aria-label`).
 * Predvolená veľkosť a hrúbka sú z najčastejšieho použitia v dizajne (odkaz na riadok pri každej).
 */

type Definicia = {
  velkost: number
  /** hrúbka čiary; null = plná výplň (ikona ⋯) */
  hrubka: number | null
  /** strokeLinejoin="round" (nie všetky ikony v dizajne ho majú) */
  zaobleneSpoje: boolean
  obsah: ReactNode
}

/** Ikona dynamického konfigurátora z ukážky (mriežka 24, čiara 1,6 pri 24 px, zaoblené konce aj spoje). */
const ik = (obsah: ReactNode, velkost = 24, hrubka = 1.6): Definicia => ({ velkost, hrubka, zaobleneSpoje: true, obsah })

/**
 * Ikony dynamického konfigurátora (predloha `docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`, `IK`):
 * dlaždice práce (názov ikony je v definícii – `Dlazdica.ikona`, `RychlyStart.ikona`), odporúčanie, upozornenie,
 * prázdny rozpočet a počítadlo kusov. Neznámy názov z definície kreslí `ikonaDlazdice` ako `nastroj`.
 */
const IKONY_KONFIGURATORA = {
  /** mínus – počítadlo kusov (o kus menej) */
  minus: ik(<path d="M5 12h14" />, 18),
  /** žiarovka – odporúčanie („K búraniu sa hodí kontajner“) */
  ziarovka: ik(
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </>,
    18,
  ),
  /** trojuholník – upozornenie („2 položky bez ceny – doplňte ich“) */
  upozornenie: ik(
    <>
      <path d="M12 4 2.5 20h19z" />
      <path d="M12 10v4.5M12 17.5h.01" />
    </>,
    18,
  ),
  /** zoznam – prázdny rozpočet naživo („Zatiaľ nič.“) */
  zoznam: ik(
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>,
    30,
  ),
  domov: ik(
    <>
      <path d="m3 11 9-7 9 7" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M10 20v-5h4v5" />
    </>,
    20,
  ),
  kupelna: ik(
    <>
      <path d="M3 12h18v2a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z" />
      <path d="M6 12V6.5a2.5 2.5 0 0 1 5 0" />
      <path d="m7 20-1 1.5M17 20l1 1.5" />
    </>,
    20,
  ),
  buranie: ik(
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M3 9.7h6M3 14.3h5M15 9.7h6M16 14.3h5M7 5v4.7M18 5v4.7M6 14.3V19M19 14.3V19" />
      <path d="m13 5-2.5 4.5 3 2-2.5 4 1.5 3.5" />
    </>,
  ),
  skrabka: ik(
    <>
      <path d="m3 15 9-9 6 6-9 9H3z" />
      <path d="m15 9 5-5" />
    </>,
  ),
  stierka: ik(
    <>
      <rect x="3" y="12" width="14" height="5" rx="1" />
      <path d="M10 12V8h8V4" />
    </>,
  ),
  okno: ik(
    <>
      <rect x="5" y="3" width="14" height="13" rx="1" />
      <path d="M12 3v13M5 9.5h14" />
      <path d="M3 16h18v3H3z" />
    </>,
  ),
  dvere: ik(
    <>
      <path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21" />
      <path d="M3 21h18" />
      <circle cx="15" cy="12.5" r="1" />
    </>,
  ),
  dvereVon: ik(
    <>
      <path d="M4 21V3h10v18" />
      <path d="M2 21h14" />
      <path d="M17 12h5M19.5 9.5 22 12l-2.5 2.5" />
      <circle cx="11" cy="12" r="1" />
    </>,
  ),
  zarubna: ik(
    <>
      <path d="M5 21V3h14v18" />
      <path d="M9 21V7h6v14" />
      <path d="M3 21h18" />
    </>,
  ),
  rura: ik(
    <>
      <path d="M8 2v20M16 2v20" />
      <path d="M6 7h12M6 17h12" />
    </>,
  ),
  /** rozvody vody – dve rúry s kolenom a ventilom (ukážka 03 `IK.rozvody`); `rura` ostáva pre 01 a 02 */
  rozvody: ik(
    <>
      <path d="M3 5h9a6 6 0 0 1 6 6v10" />
      <path d="M3 10h9a1 1 0 0 1 1 1v10" />
      <path d="M6.5 3.5v8" />
      <path d="M11.5 15.5h8" />
    </>,
  ),
  tehly: ik(
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M12 9.7v4.6M7 14.3V19M17 14.3V19" />
    </>,
  ),
  strop: ik(
    <>
      <path d="M3 4h18" />
      <path d="M7 4v3M17 4v3" />
      <path d="M3 7h18v3H3z" />
      <path d="m8 14-2 6M16 14l2 6M12 14v6" />
    </>,
  ),
  vodovaha: ik(
    <>
      <rect x="2" y="8.5" width="20" height="7" rx="1.5" />
      <rect x="9" y="10.5" width="6" height="3" rx="1.5" />
      <path d="M12 10.5v3" />
    </>,
  ),
  drazka: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M8 3v5a2 2 0 0 0 2 2h4a2 2 0 0 1 2 2v9" />
    </>,
  ),
  vietor: ik(
    <>
      <path d="M3 8h10a3 3 0 1 0-3-3" />
      <path d="M3 12h15a3 3 0 1 1-3 3" />
      <path d="M3 16h6" />
    </>,
  ),
  zamok: ik(
    <>
      <path d="M6 21V3h12v18" />
      <path d="M3 21h18" />
      <rect x="9.5" y="10" width="5" height="4" rx="1" />
      <path d="M10.5 10V8.5a1.5 1.5 0 0 1 3 0V10" />
    </>,
  ),
  posuv: ik(
    <>
      <path d="M3 4h18M4 4v17M20 4v17M2 21h20" />
      <path d="M7 8h6v13H7z" />
      <path d="M15 13h3M16.5 11.5 18 13l-1.5 1.5" />
    </>,
  ),
  auto: ik(
    <>
      <path d="M2 6h11v10H2z" />
      <path d="M13 9h4.5l3.5 3.5V16h-8" />
      <circle cx="6" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </>,
  ),
  parkety: ik(
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M3 9.7h18M3 14.3h18" />
      <path d="M13 5v4.7M7 9.7v4.6M16 14.3V19" />
    </>,
  ),
  dlazba: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M12 3v18M3 12h18" />
    </>,
  ),
  obklad: ik(
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="1.5" />
      <path d="M5 9h14M5 15.5h14M12 2.5V9M12 15.5v6" />
    </>,
  ),
  jolly: ik(
    <>
      <path d="M4 20V9l5-5h11v11l-5 5z" />
      <path d="M4 9h11v11M15 9l5-5" />
    </>,
  ),
  lista: ik(
    <>
      <path d="M5 4v16h15" />
      <path d="M8.5 4v12.5H20" />
    </>,
  ),
  silikon: ik(<path d="M12 3.5c3.3 4.2 5.5 7 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2.5 2.2-5.3 5.5-9.5z" />),
  otvor: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <circle cx="12" cy="12" r="4" />
    </>,
  ),
  policka: ik(
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M8 8h8v6H8z" />
      <path d="M8 11.5h8" />
    </>,
  ),
  valcek: ik(
    <>
      <rect x="3" y="3.5" width="15" height="5" rx="1.5" />
      <path d="M18 6h2.5v5.5H11V15" />
      <rect x="9.5" y="15" width="3" height="6" rx="1" />
    </>,
  ),
  plachta: ik(
    <>
      <path d="M3 20c1.5-5 3.5-8 9-8s7.5 3 9 8z" />
      <path d="M8 12V8a4 4 0 0 1 8 0v4" />
    </>,
  ),
  metla: ik(
    <>
      <path d="m16 3-4 8" />
      <path d="M8 11h8l1.5 10h-11z" />
      <path d="M10 15v6M14 15v6" />
    </>,
  ),
  schody: ik(<path d="M3 21h5v-5h5v-5h5V6h3" />),
  kontajner: ik(
    <>
      <path d="M2 8h20l-2 11H4z" />
      <path d="m6 8 1.5-3h9L18 8" />
      <path d="M8 12v3M12 12v3M16 12v3" />
    </>,
  ),
  vozik: ik(
    <>
      <path d="M3 6h3l2.5 9H19l2-6H7.2" />
      <circle cx="10" cy="19" r="1.6" />
      <circle cx="17" cy="19" r="1.6" />
    </>,
  ),
  vesiak: ik(
    <>
      <path d="M3 6h18" />
      <path d="M6 6v12h12V6" />
      <path d="M10 6v8" />
    </>,
  ),
  garniza: ik(
    <>
      <path d="M2 4.5h20" />
      <path d="M5 4.5V19c1.2-.8 2.3.8 3.5 0s2.3.8 3.5 0V4.5" />
      <path d="M14 4.5V19c1.2-.8 2.3.8 3.5 0s2.3.8 3.5 0V4.5" />
    </>,
  ),
  // --- veci konfigurátora 03 Zdravotechnika (schválená ukážka `ukazka-03-zdravotechnika.html`, `IK`) ---
  wc: ik(
    <>
      <rect x="6" y="3" width="12" height="6" rx="1.5" />
      <path d="M4 11h16a8 8 0 0 1-5 7.3V21H9v-2.7A8 8 0 0 1 4 11z" />
    </>,
  ),
  umyvadlo: ik(
    <>
      <path d="M3 11h18c0 3.3-4 6-9 6s-9-2.7-9-6z" />
      <path d="M12 17v4M9 21h6" />
      <path d="M10 11V6.5A2.5 2.5 0 0 1 12.5 4H15" />
    </>,
  ),
  sprcha: ik(
    <>
      <path d="M5 21V6.5A3.5 3.5 0 0 1 8.5 3h1A3.5 3.5 0 0 1 13 6.5V8" />
      <path d="M9 8h8" />
      <path d="M10 11.5v1M13 11.5v1M16 11.5v1M11.5 15.5v1M14.5 15.5v1M13 19v1" />
    </>,
  ),
  vana: ik(
    <>
      <path d="M3 12h18v2a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z" />
      <path d="M6 12V6.5a2.5 2.5 0 0 1 5 0" />
      <path d="m7 20-1 1.5M17 20l1 1.5" />
    </>,
  ),
  pracka: ik(
    <>
      <rect x="4" y="2.5" width="16" height="19" rx="2" />
      <path d="M4 7h16" />
      <circle cx="12" cy="14" r="4.5" />
      <path d="M7.5 4.8h.01M10.5 4.8h.01" />
      <path d="M10 15a2.5 2.5 0 0 0 4 0" />
    </>,
  ),
  drez: ik(
    <>
      <path d="M2 11h20" />
      <path d="M5 11v2.5A3.5 3.5 0 0 0 8.5 17h7a3.5 3.5 0 0 0 3.5-3.5V11" />
      <path d="M11 11V5.5A2.5 2.5 0 0 1 13.5 3H15a2 2 0 0 1 2 2v1" />
    </>,
  ),
  umyvacka: ik(
    <>
      <rect x="4" y="2.5" width="16" height="19" rx="2" />
      <path d="M4 7.5h16" />
      <path d="M8 5h3" />
      <path d="M7 18a3 3 0 0 1 6 0M11 18a3 3 0 0 1 6 0" />
    </>,
  ),
  radiator: ik(
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <path d="M7.5 6v12M12 6v12M16.5 6v12" />
      <path d="M5 18v2M19 18v2" />
    </>,
  ),
  rebrik: ik(
    <>
      <path d="M7 3v18M17 3v18" />
      <path d="M7 7h10M7 10.7h10M7 14.3h10M7 18h10" />
    </>,
  ),
  merac: ik(
    <>
      <circle cx="12" cy="12" r="6" />
      <path d="M2 12h4M18 12h4" />
      <path d="m12 12 3-3" />
      <path d="M9.5 15h5" />
    </>,
  ),
  balik: ik(
    <>
      <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
      <path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
    </>,
  ),
  // --- veci konfigurátora 04 Elektroinštalácia (schválená ukážka `ukazka-04-elektroinstalacia.html`, `IK`) ---
  zasuvka: ik(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="10" cy="12" r=".6" />
      <circle cx="14" cy="12" r=".6" />
    </>,
  ),
  vypinac: ik(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <rect x="9" y="7.5" width="6" height="9" rx="1.5" />
      <path d="M9 12h6" />
    </>,
  ),
  svetlo: ik(
    <>
      <path d="M12 3v4" />
      <path d="M5.5 14.5a6.5 6.5 0 0 1 13 0z" />
      <path d="M9.8 17.5a2.2 2.2 0 0 0 4.4 0" />
    </>,
  ),
  internet: ik(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <path d="M8 10h8v6H8z" />
      <path d="M10.5 10V8.5h3V10" />
      <path d="M10 13.2v1.4M12 13.2v1.4M14 13.2v1.4" />
    </>,
  ),
  /** indukčná varná doska */
  doska: ik(
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <circle cx="8.5" cy="10.5" r="2.6" />
      <circle cx="15.5" cy="10.5" r="2.6" />
      <path d="M7 16.5h3M14 16.5h3" />
    </>,
  ),
  ventilator: ik(
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="1.5" />
      <path d="M12 10.5c-1.4-2.2-1.2-4.6.3-5s2.7 1.9.6 5" />
      <path d="M13.4 12.6c2.6.1 4.6 1.4 4.2 2.9s-3 1.5-4.5-1.7" />
      <path d="M10.6 12.7c-1.1 2.3-3.2 3.6-4.3 2.6s-.1-3.2 3.5-3.4" />
    </>,
  ),
  ledpas: ik(
    <>
      <rect x="3" y="9.5" width="18" height="5" rx="1.5" />
      <circle cx="7" cy="12" r=".6" />
      <circle cx="12" cy="12" r=".6" />
      <circle cx="17" cy="12" r=".6" />
      <path d="M7 6.5 6 5M12 6V4M17 6.5 18 5M7 17.5 6 19M12 18v2M17 17.5l1 1.5" />
    </>,
  ),
  tv: ik(
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20.5h7M12 16.5v4" />
    </>,
  ),
  rozvadzac: ik(
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M4 8h16M4 16h16" />
      <path d="M7.5 10v4M10.5 10v4M13.5 10v4M16.5 10v4" />
    </>,
  ),
  /** trojfázový prívod (blesk) */
  privod: ik(<path d="M13 2.5 5.5 13H11l-1 8.5L18.5 11H13z" />),
  /** skrinka pre dátové rozvody */
  skrinka: ik(
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M7 9.5h3v3H7zM14 9.5h3v3h-3z" />
      <path d="M7 16h10" />
    </>,
  ),
  /** pospojovanie kúpeľne (uzemnenie) */
  pospojovanie: ik(<path d="M12 3v9M5 12h14M7.5 15.5h9M10 19h4" />),
  /** pokládka kabeláže */
  kabel: ik(
    <>
      <path d="M4 20v-4a4 4 0 0 1 4-4h8a4 4 0 0 0 4-4V4" />
      <path d="M2.5 20h3M18.5 4h3" />
    </>,
  ),
  prieraz: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h4M17 9h4M3 15h4M17 15h4M10 3v2.5M14 18.5V21" />
      <circle cx="12" cy="12" r="4" />
    </>,
  ),
  /** odpadkový kôš – likvidácia stavebnej sute (04, 17) aj odpadkový kôš pod drez (12) */
  sut: ik(
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="m6 7 1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>,
  ),
  /** podložka pod podlahu – rola s pásom (05, ukážka `IK.podlozka`) */
  podlozka: ik(
    <>
      <circle cx="8" cy="10.5" r="5" />
      <circle cx="8" cy="10.5" r="1.8" />
      <path d="M8 15.5h13.5v3H3" />
    </>,
  ),
  /** prechodová lišta medzi dvoma podlahami (05) */
  prechod: ik(
    <>
      <path d="M2 17h7M15 17h7" />
      <path d="M8 17c0-2.6 1.8-4 4-4s4 1.4 4 4" />
      <path d="M2 20.5h20" />
      <path d="M12 13V9.5" />
    </>,
  ),
  /** prepojenie – návrh z iného konfigurátora (pás „V Stavbe – práca sa kladie …“, štart „ako pokládka“) */
  prepoj: ik(
    <>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
    </>,
  ),
  // --- konfigurátory 06 – 18 (kolo k17, návrhy N1 – N6 § Ikony): jeden predmet = jedna ikona naprieč konfigurátormi;
  //     kazetovú klimatizáciu kreslí `klima`, montáž nábytku `skrina`, odpadkový kôš `sut` ---
  /** škárovacia hmota – tri dlaždice a gumené hladidlo na mieste štvrtej (09) */
  skarovanie: ik(
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1" />
      <rect x="12" y="18" width="10" height="3" rx="1" />
      <path d="M14.5 18v-2.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5V18" />
    </>,
  ),
  /** revízne dvierka – pootvorené dvierka v rámiku (09; zatvorené by sa plietli s `policka` v tom istom kroku) */
  revizne: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <rect x="7" y="7" width="10" height="10" rx="1" />
      <path d="M7 7l5 2.5v10L7 17" />
    </>,
  ),
  /** klimatizácia – nástenná jednotka s lamelou a prúdom vzduchu; nástenná aj kazetová (17) */
  klima: ik(
    <>
      <rect x="2.5" y="5" width="19" height="8.5" rx="2.5" />
      <path d="M5.5 10.5h13" />
      <path d="M8 16.5c-.9.8.9 1.7 0 2.5M12 16.5c-.9.8.9 1.7 0 2.5M16 16.5c-.9.8.9 1.7 0 2.5" />
    </>,
  ),
  /** montáž a demontáž okna – okno so šípkou dnu a von (07) */
  montazOkna: ik(
    <>
      <rect x="10" y="4" width="11" height="16" rx="1" />
      <path d="M15.5 4v16M10 12h11" />
      <path d="M2 8h5M5 6l2 2-2 2" />
      <path d="M7 16H2M4 14l-2 2 2 2" />
    </>,
  ),
  /** drezová batéria – stojan s pákou a oblúkovým výtokom (12) */
  bateria: ik(
    <>
      <path d="M5 21h9" />
      <path d="M9.5 21V9a5 5 0 0 1 10 0v2" />
      <path d="M9.5 13.5 5.5 11" />
    </>,
  ),
  /** rúra na pečenie – ovládací pás s gombíkmi, úchytka a okno dvierok (14) */
  pec: ik(
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 8h18" />
      <path d="M7 5.5h.01M17 5.5h.01" />
      <path d="M8.5 11h7" />
      <rect x="6.5" y="13.5" width="11" height="5" rx="1" />
    </>,
  ),
  /** odsávač pár – komín a digestor nad varnou doskou (14) */
  odsavac: ik(
    <>
      <path d="M10 2.5V9M14 2.5V9" />
      <path d="M10 9h4l6.5 6h-17z" />
      <path d="M3.5 15v2.5h17V15" />
    </>,
  ),
  /** chladnička s mrazničkou – vysoká, dvoje dvierka nad sebou s úchytkami (14) */
  chladnicka: ik(
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="2" />
      <path d="M6 9.5h12" />
      <path d="M9 5.5v1.5M9 12.5v3" />
    </>,
  ),
  /** mikrovlnná rúra – nízka skrinka s oknom vľavo a ovládaním vpravo (14) */
  mikrovlnka: ik(
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <rect x="5" y="7.5" width="10" height="9" rx="1" />
      <path d="M17.5 5v14" />
      <path d="M19.5 9h.01M19.5 12h.01" />
    </>,
  ),
  /** sušička bielizne – telo ako práčka, dvierka ako symbol sušenia (štvorec s kruhom), aby sa s práčkou nepliedla (14) */
  susicka: ik(
    <>
      <rect x="4" y="2.5" width="16" height="19" rx="2" />
      <path d="M4 7h16" />
      <path d="M7.5 4.8h.01M10.5 4.8h.01" />
      <rect x="7" y="9.5" width="10" height="9" rx="1" />
      <circle cx="12" cy="14" r="3" />
    </>,
  ),
  /** kuchynská linka – dolné skrinky s doskou a dve horné skrinky (13) */
  linka: ik(
    <>
      <path d="M3 3h7v5H3zM14 3h7v5h-7z" />
      <path d="M2 12.5h20" />
      <path d="M3 12.5V21h18v-8.5M9 12.5V21M15 12.5V21" />
      <path d="M5 15h2M11 15h2M17 15h2" />
    </>,
  ),
  /** skriňa – vysoká dvojdverová s úchytkami na nožičkách; šatníková skriňa (13) aj montáž nábytku (18) */
  skrina: ik(
    <>
      <rect x="5" y="2.5" width="14" height="17" rx="1.5" />
      <path d="M12 2.5v17" />
      <path d="M10 9.5v3M14 9.5v3" />
      <path d="M6.5 19.5v2M17.5 19.5v2" />
    </>,
  ),
  /** komoda – nízka skrinka s tromi zásuvkami na nožičkách; komoda aj TV skrinka (13) */
  komoda: ik(
    <>
      <rect x="3" y="5" width="18" height="13" rx="1.5" />
      <path d="M3 9.3h18M3 13.7h18" />
      <path d="M10.5 7.2h3M10.5 11.5h3M10.5 15.8h3" />
      <path d="M5 18v2.5M19 18v2.5" />
    </>,
  ),
  /** malý stolík z boku – doska, nohy a polička; toaletný (13) aj konferenčný stolík (16) */
  stolik: ik(
    <>
      <rect x="2.5" y="9" width="19" height="3" rx="1" />
      <path d="M5 12v7.5M19 12v7.5" />
      <path d="M5 16h14" />
    </>,
  ),
  /** stôl so stoličkou z boku – jedálenský stôl aj stoličky (16) */
  stol: ik(
    <>
      <path d="M2 10h13M4 10v10.5M13 10v10.5" />
      <path d="M20.5 5v15.5M20.5 14H16v6.5" />
    </>,
  ),
  /** zástena – tri zvislé panely medzi stropom a podlahou; obkladová zástena (13) aj čalúnené panely (15) */
  zastena: ik(
    <>
      <path d="M2 3h20M2 21h20" />
      <rect x="3.5" y="5.5" width="4.5" height="13" rx="1.2" />
      <rect x="9.75" y="5.5" width="4.5" height="13" rx="1.2" />
      <rect x="16" y="5.5" width="4.5" height="13" rx="1.2" />
    </>,
  ),
  /** kamenná doska s hranou a žilkou – pracovná doska (06) */
  kamen: ik(
    <>
      <path d="M2.5 14 8.5 6.5h13l-6 7.5z" />
      <path d="M2.5 14v3.5h13V14M15.5 17.5l6-7.5V6.5" />
      <path d="M6.5 12.5c2-1.1 3.4-.1 5.2-1 1.3-.7 2.5-1.7 4.4-1.6M10.6 10.1c.9.2 1.6.7 2.1 1.2" />
    </>,
  ),
  /** oválne zrkadlo s odleskom – zrkadlo aj kovový rám (08) */
  zrkadlo: ik(
    <>
      <ellipse cx="12" cy="12" rx="6.5" ry="9" />
      <path d="M9.5 9.5 12 7M10 13.5l4.5-4.5" />
    </>,
  ),
  /** zábradlie – madlo, stĺpiky po zem, spodná tyč a priečky (08) */
  zabradlie: ik(
    <>
      <path d="M2.5 6h19" />
      <path d="M4.5 6v15M19.5 6v15M4.5 17h15" />
      <path d="M8.25 6v11M12 6v11M15.75 6v11" />
    </>,
  ),
  /** posteľ z boku – čalúnené čelo, matrac a vankúš (15) */
  postel: ik(
    <>
      <rect x="2.5" y="5" width="4" height="12.5" rx="1.5" />
      <path d="M6.5 11.5h13a2 2 0 0 1 2 2v4h-15" />
      <path d="M4 17.5v3M20 17.5v3" />
      <path d="M8.5 11.5c0-1.4.8-2 2-2h2c1.2 0 2 .6 2 2" />
    </>,
  ),
  /** sedačka – pohovka s operadlom, opierkami a dvoma vankúšmi; sedačka a mobiliár (16, 18), čalúnená lavica (15) */
  sedacka: ik(
    <>
      <path d="M5 12V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5" />
      <path d="M2 18v-5.5a2 2 0 0 1 4 0V14h12v-1.5a2 2 0 0 1 4 0V18z" />
      <path d="M12 14v4" />
      <path d="M4 18v2M20 18v2" />
    </>,
  ),
  /** koberec na podlahe v plytkej perspektíve – strapce a vzor (16; rovný obdĺžnik so strapcami sa plietol s čipom) */
  koberec: ik(
    <>
      <path d="M6.5 7.5h11l3 9.5h-17z" />
      <path d="M5.5 17v2.5M9.2 17v2.5M12.9 17v2.5M16.6 17v2.5M19.5 17v2.5M8 7.5V5.5M11 7.5V5.5M14 7.5V5.5M17 7.5V5.5" />
      <path d="M12 9.8l3 2.45-3 2.45-3-2.45z" />
    </>,
  ),
  /** tapeta – rolka a rozvinutý pás so šikmým vzorom (16) */
  tapeta: ik(
    <>
      <path d="M5.5 3h13a2.5 2.5 0 0 1 0 5h-13a2.5 2.5 0 0 1 0-5z" />
      <path d="M18.5 3a2.5 2.5 0 0 0 0 5" />
      <path d="M5 8v13h10V8" />
      <path d="M5 13l5-5M5 19 15 9M9 21l6-6" />
    </>,
  ),
  /** zvinovací meter s vytiahnutým pásom – zameranie (18) */
  meter: ik(
    <>
      <rect x="2.5" y="6" width="12" height="12" rx="3" />
      <circle cx="8.5" cy="12" r="2.5" />
      <path d="M14.5 15H22v3h-7.5" />
      <path d="M17.5 15v1.5M20 15v1.5" />
    </>,
  ),
  /** stavebná prilba – dokončovacie práce (18) */
  prilba: ik(
    <>
      <path d="M4 16v-2a8 8 0 0 1 16 0v2" />
      <rect x="2" y="16" width="20" height="3" rx="1.5" />
      <path d="M10 6.3V11M14 6.3V11" />
    </>,
  ),
  /** podložka s papierom a fajkou – odovzdanie stavby, protokol (18) */
  protokol: ik(
    <>
      <rect x="5" y="4" width="14" height="17.5" rx="2" />
      <rect x="9" y="2.5" width="6" height="3" rx="1" />
      <path d="m8.5 13.5 2.5 2.5 4.5-5" />
    </>,
  ),
  /** kľúč – vlastná práca zo zákazky (predvolená ikona dlaždice) */
  nastroj: ik(<path d="M14.5 6.5a4 4 0 0 0-5.4 5.1l-5.6 5.6a1.8 1.8 0 0 0 2.5 2.5l5.6-5.6a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />),
} satisfies Record<string, Definicia>

const IKONY = {
  /** lupa – Hľadať (Main:46 18 px, paleta Main:844 20 px, filter Main:147) */
  hladat: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
  },
  /** mesiac – prepnúť na tmavý režim (Main:53) */
  mesiac: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  },
  /** slnko – prepnúť na svetlý režim (Main:56) */
  slnko: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
  },
  /** šípka doľava – späť (Zákazky, Konfigurátory v Správe) */
  spat: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: <path d="M19 12H5M11 6l-6 6 6 6" />,
  },
  /** šípka doprava – položka zoznamu, odkaz (Main:131, Main:825; 14 px / 2,4 v Main:436) */
  sipkaVpravo: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: <path d="M5 12h14M13 6l6 6-6 6" />,
  },
  /** šípka dole – ďalšia položka bez ceny (Main:385) */
  sipkaDole: {
    velkost: 14,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="M12 5v14M6 13l6 6 6-6" />,
  },
  /** zobáčik – rozbalenie sekcie, otočiť `rotate-90` (Main:470) */
  chevron: {
    velkost: 18,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="m9 6 6 6-6 6" />,
  },
  /** vrátiť (undo) – tlačidlo Vrátiť zmenu v prvom riadku obsahu */
  vratit: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
      </>
    ),
  },
  /** plus – pridať (Vlastná položka, Pridať sekciu) */
  plus: {
    velkost: 16,
    hrubka: 2.6,
    zaobleneSpoje: false,
    obsah: <path d="M12 5v14M5 12h14" />,
  },
  /** krížik – Zavrieť panel (Main:756) */
  zavriet: {
    velkost: 18,
    hrubka: 2.4,
    zaobleneSpoje: false,
    obsah: <path d="M6 6l12 12M18 6 6 18" />,
  },
  /** kalendár – výber dátumu v poli dátumu (dizajn ho nemá; tvar a hrúbka ako ostatné ikony, 18 px / 2) */
  kalendar: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    ),
  },
  /**
   * obrázok – zástupný náhľad položky cenníka bez obrázka. V dizajne nie je (obrázky položiek prišli neskôr); kreslený
   * rovnako ako ostatné: mriežka 24, čiara 2, zaoblené konce aj spoje.
   */
  obrazok: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
        <circle cx="9" cy="10" r="1.5" />
        <path d="m20.5 15.5-4.5-4.5-8.5 8.5" />
      </>
    ),
  },
  /** fajka – vybraná dlaždica, „Ponuka je pripravená“, zapnutá voľba v ponuke (Koncept 3) */
  fajka: {
    velkost: 14,
    hrubka: 2.6,
    zaobleneSpoje: true,
    obsah: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  },
  /** iskra s krížikom – Asistent v prvom riadku obsahu (predloha Vzhľadu B) */
  asistent: {
    velkost: 16,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        <path d="M19 16v4M17 18h4" />
      </>
    ),
  },
  /** vrstvy – hotová zostava (box zostavy, predloha Vzhľadu B) */
  vrstvy: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="m12 3 9 5-9 5-9-5z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
  },
  /** tri čiary – ponuka (zásuvka bočného panela pod 1 024 px) */
  menu: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: <path d="M4 7h16M4 12h16M4 17h16" />,
  },
  /** ceruzka – Upraviť (podrobnosti položky v riadku tabuľky) */
  ceruzka: {
    velkost: 16,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16z" />
        <path d="m13.5 6.5 4 4" />
      </>
    ),
  },
  /** postava – ponuka účtu na mobile (Koncept 3 §3) */
  pouzivatel: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <circle cx="12" cy="8.5" r="3.75" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
      </>
    ),
  },
  /** zobáčik dole – rozbaľovacia ponuka (účet, ⋯) */
  dole: {
    velkost: 16,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="m6 9 6 6 6-6" />,
  },
  /** tri bodky – detail položky (Main:517) */
  viac: {
    velkost: 20,
    hrubka: null,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </>
    ),
  },
  /** viacpodlažná budova – Rozsiahle projekty / archív stavieb */
  budova: {
    velkost: 20,
    hrubka: 1.75,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M4 21h16" />
        <path d="M6 21V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 5v16" />
        <path d="M9.5 8h1.5M13 8h1.5M9.5 12h1.5M13 12h1.5M9.5 16h1.5M13 16h1.5" />
        <path d="M10.5 21v-2.5h3V21" />
      </>
    ),
  },
  /** iskry – rozpočtársky agent Milan */
  iskry: {
    velkost: 18,
    hrubka: 1.75,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
        <path d="M19 15v4M17 17h4" />
      </>
    ),
  },
  ...IKONY_KONFIGURATORA,
} satisfies Record<string, Definicia>

export type IconName = keyof typeof IKONY

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'width' | 'height' | 'strokeWidth'> & {
  name: IconName
  /** šírka aj výška v px (predvolene podľa dizajnu) */
  size?: number
  /** hrúbka čiary (predvolene podľa dizajnu) */
  strokeWidth?: number
}

export function Icon({ name, size, strokeWidth, ...rest }: IconProps) {
  const d: Definicia = IKONY[name]
  const velkost = size ?? d.velkost
  const ciary =
    d.hrubka === null
      ? { fill: 'currentColor' }
      : {
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: strokeWidth ?? d.hrubka,
          strokeLinecap: 'round' as const,
          ...(d.zaobleneSpoje ? { strokeLinejoin: 'round' as const } : {}),
        }
  return (
    <svg aria-hidden="true" focusable="false" width={velkost} height={velkost} viewBox="0 0 24 24" {...ciary} {...rest}>
      {d.obsah}
    </svg>
  )
}

export const NAZVY_IKON = Object.keys(IKONY) as IconName[]

/** Názov ikony dlaždice z definície konfigurátora (text zo Správy) → ikona; neznámy názov = `nastroj`. */
export function ikonaDlazdice(nazov: string): IconName {
  return Object.hasOwn(IKONY, nazov) ? (nazov as IconName) : 'nastroj'
}
