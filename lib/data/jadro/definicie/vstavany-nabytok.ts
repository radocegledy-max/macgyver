/**
 * Definícia konfigurátora 13 Vstavaný nábytok (docs/KONFIGURATOR-VYROBKY.md §3) – rozpočtár povie, čo sa vyrobí na
 * mieru (kuchynská linka, skrine, komoda, zásteny) a kam; cena je odhad podľa dĺžky (príklad za bm), výrobok z cenníka
 * firmy alebo suma podľa výkresu. Montáž, vynáška a doprava je paušál firmy (odporúčanie s viditeľnou sumou).
 *
 * Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – aktívna položka cenníka `vstavany-nabytok`, aj nové položky
 * s cenou „príklad“ z `NOVE_POLOZKY_13`); chýbajúca položka = voľba / riadok bez ceny. Šesť položiek Blanco (drezy,
 * batérie, koše) definícia nepoužije – patria do 12 Drez, batéria a vybavenie kuchyne (§3.h). Čisté dáta bez DB.
 */
import type { DefiniciaKonfiguratora, Odporucanie, RychlyStart, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { ako, dlzka, IZBY_SPALNE, JE_KUS, krok, kus, ODHAD, polozkova, popis, sekciaModulu, TEXTY_VYROBKOV, vec, vKus, vOdhad, vs, Z_MIESTNOSTI, zDlzky } from './vyrobky'

export const KOD_MODULU_13 = 'vstavany-nabytok'

/** Sekcia položiek firmy (Excel hárok Vstavaný nábytok) – záloha, keď ju cenník nemá. */
export const SEKCIA_13 = 'Stolárske výrobky_výroba, dodanie, montáž'

/** Výrobky firmy (`kat(…)`) – konkrétne výrobky jedného projektu, preto nikdy predvolené (§2.4). */
export const POLOZKY_13 = {
  k01: '01_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM',
  k02: '02_KUCHYNSKÁ LINKA',
  k04: '04_ TV SKRINKA',
  k06: '06_ŠATNÍKOVÁ SKRIŇA',
  k07: '07_ TOALETNÝ STOLÍK',
  k09: '09_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM',
  k11: '11_KUCHYNSKÁ LINKA',
  k14: '14_TV SKRINKA',
  k15: '15_ŠATNÍKOVÁ SKRIŇA',
  k16: '16_ ZÁSTENA ZA POSTEĽOU',
  k17: '17_ZÁSTENA TV STENY',
  k18: '18_ZÁSTENA S NOČNÝM STOLÍKOM',
  k19: '19_KOMODA',
  montaz: 'Montáž, vynáška a doprava',
} as const

/** Príklady za bm (§9.1) – názvy. */
export const PRIKLADY_13 = {
  dolne: 'Kuchynská linka na mieru – dolné skrinky',
  doska: 'Kuchynská linka na mieru – pracovná doska laminovaná',
  horne: 'Kuchynská linka na mieru – horné skrinky',
  skrina: 'Vstavaná skriňa na mieru – do stropu',
  nizka: 'Nízka skrinka na mieru – TV skrinka, komoda',
} as const

/** 5 nových položiek s cenou „príklad“ (§9.1): nákup a predaj pri prirážke modulu 20 %, údaje do ponuky. */
export const NOVE_POLOZKY_13: readonly NovaPolozkaModulu[] = [
  { nazov: PRIKLADY_13.dolne, mj: 'bm', sekcia: SEKCIA_13, cena: { druh: 'priklad', nakup: '520', predaj: '624' }, udaje: { popis: 'korpus a fronty laminovaná DTD, výsuvy s tlmením' } },
  { nazov: PRIKLADY_13.doska, mj: 'bm', sekcia: SEKCIA_13, cena: { druh: 'priklad', nakup: '80', predaj: '96' }, udaje: { popis: 'laminovaná pracovná doska 38 mm' } },
  { nazov: PRIKLADY_13.horne, mj: 'bm', sekcia: SEKCIA_13, cena: { druh: 'priklad', nakup: '300', predaj: '360' }, udaje: { popis: 'korpus a fronty laminovaná DTD' } },
  { nazov: PRIKLADY_13.skrina, mj: 'bm', sekcia: SEKCIA_13, cena: { druh: 'priklad', nakup: '650', predaj: '780' }, udaje: { popis: 'korpus a fronty laminovaná DTD, posuvné alebo otváravé dvere' } },
  { nazov: PRIKLADY_13.nizka, mj: 'bm', sekcia: SEKCIA_13, cena: { druh: 'priklad', nakup: '450', predaj: '540' }, udaje: { popis: 'korpus a fronty laminovaná DTD' } },
]

/** Prvá kuchyňa / obývačka zákazky (štart „nemá kam“ bez nej – „Zákazka nemá kuchyňu.“). */
const KUCHYNA: VyberMiestnosti = { druh: 'prvaSoZnackou', znacka: 'kuchyna' }
const OBYVACKA: VyberMiestnosti = { druh: 'prvaSoZnackou', znacka: 'obyvacka' }
/** Všetky izby na spanie (štart skríň – šatník do každej spálne). */
const SPALNE: VyberMiestnosti = { druh: 'soZnackou', znacky: ['izba'], okrem: ['obyvacka', 'kuchyna', 'mokra'] }
const CHODBA: VyberMiestnosti = { druh: 'soZnackou', znacky: ['chodba'] }

/** Definícia 13 s odkazmi na cenník podľa `k`. */
export function definiciaVstavanyNabytok(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const P = POLOZKY_13
  const X = PRIKLADY_13
  const sekcia = sekciaModulu(k, [P.k02, P.montaz, X.dolne], SEKCIA_13)
  const kat = (nazov: string) => k.kat(nazov)

  // --- Kuchyňa -------------------------------------------------------------------------------------------------
  const linka = vec({
    id: 'linka',
    nazov: 'Kuchynská linka',
    ikona: 'linka',
    miesto: [{ znacka: 'kuchyna' }],
    opakovanie: 'ďalšiu kuchynskú linku',
    tvary: ['linka', 'linky', 'liniek'],
    parametre: [
      ako([vOdhad(), vKus('k02', P.k02), vKus('k11', P.k11)], 'odhad', 'napr. Linka podľa výkresu 02'),
      dlzka('Dĺžka linky', '3', 'dolné skrinky a pracovná doska'),
      popis('Materiál a dekor', 'napr. dolné skrinky Egger H3156, pracovná doska F041'),
    ],
    sucasti: [
      kus('Kuchynská linka', sekcia, { k02: kat(P.k02), k11: kat(P.k11) }, JE_KUS),
      zDlzky('dolne', 'Dolné skrinky', sekcia, kat(X.dolne)),
      zDlzky('doska', 'Pracovná doska laminovaná', sekcia, kat(X.doska)),
      zDlzky('horne', 'Horné skrinky', sekcia, kat(X.horne), { upravitelna: true }),
    ],
    poznamky: [
      {
        text: 'Drez, batériu a košový systém pridáte v konfigurátore Drez, batéria a vybavenie kuchyne.',
        odkaz: { modul: 'drez-bateria-a-vybavenie-kuchyne', text: 'Otvoriť' },
      },
      { ak: ODHAD, text: 'Kamennú pracovnú dosku pridáte v Kamenárstve – laminovanú dosku potom tu vypnite.', odkaz: { modul: 'kamenarstvo', text: 'Otvoriť' } },
    ],
    frazy: ['linka', 'kuchyna na mieru'],
  })

  // --- Skrine a nábytok ----------------------------------------------------------------------------------------
  const satnik = vec({
    id: 'satnik',
    nazov: 'Šatníková skriňa',
    ikona: 'skrina',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalšiu skriňu s iným nastavením',
    parametre: [
      ako([vOdhad(), vKus('k06', P.k06), vKus('k15', P.k15)], 'odhad', 'napr. Šatník podľa výkresu 06'),
      dlzka('Šírka skrine', '2.4', 'skriňa do stropu'),
      popis('Materiál a dekor', 'napr. korpus a fronty Kronospan 5981 Cashmere'),
    ],
    sucasti: [kus('Šatníková skriňa', sekcia, { k06: kat(P.k06), k15: kat(P.k15) }, JE_KUS), zDlzky('skrina', 'Vstavaná skriňa', sekcia, kat(X.skrina))],
    frazy: ['satnik', 'satnikova skrina', 'vstavana skrina'],
  })
  const chodbova = vec({
    id: 'chodbova',
    nazov: 'Chodbová skriňa',
    ikona: 'vesiak',
    miesto: [{ znacka: 'chodba' }],
    opakovanie: 'ďalšiu chodbovú skriňu',
    parametre: [
      ako([vOdhad(), vKus('k01', P.k01), vKus('k09', P.k09)], 'odhad', 'napr. Chodbová skriňa podľa výkresu 01'),
      dlzka('Šírka skrine', '2', 'skriňa do stropu'),
      popis('Materiál a dekor', 'napr. korpus a fronty Kronospan 0564 Almond'),
    ],
    sucasti: [kus('Chodbová skriňa', sekcia, { k01: kat(P.k01), k09: kat(P.k09) }, JE_KUS), zDlzky('skrina', 'Vstavaná skriňa', sekcia, kat(X.skrina))],
    frazy: ['vesiakova stena', 'predsienova stena'],
  })
  const tv = vec({
    id: 'tv',
    nazov: 'TV skrinka',
    ikona: 'komoda',
    miesto: [{ znacka: 'obyvacka' }],
    opakovanie: 'ďalšiu TV skrinku',
    parametre: [
      ako([vOdhad(), vKus('k04', P.k04), vKus('k14', P.k14)], 'odhad', 'napr. TV skrinka podľa výkresu 04'),
      dlzka('Šírka skrinky', '2.4', 'nízka skrinka pod TV'),
      popis('Materiál a dekor', 'napr. korpus a fronty Egger H1714 orech Lincoln'),
    ],
    sucasti: [kus('TV skrinka', sekcia, { k04: kat(P.k04), k14: kat(P.k14) }, JE_KUS), zDlzky('skrinka', 'Nízka skrinka', sekcia, kat(X.nizka))],
    frazy: ['tv stena'],
  })
  const komoda = vec({
    id: 'komoda',
    nazov: 'Komoda',
    ikona: 'komoda',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalšiu komodu',
    parametre: [
      ako([vOdhad(), vKus('k19', P.k19)], 'odhad', 'napr. Komoda podľa výkresu 19'),
      dlzka('Šírka komody', '1.2', 'nízka skrinka so zásuvkami'),
      popis('Materiál a dekor', 'napr. korpus a front Kronospan 5981 Cashmere'),
    ],
    sucasti: [kus('Komoda', sekcia, { k19: kat(P.k19) }, JE_KUS), zDlzky('skrinka', 'Nízka skrinka', sekcia, kat(X.nizka))],
  })
  // bez odhadu: predvolená voľba žiadna – riadok „bez ceny“, kým rozpočtár nevyberie výrobok alebo nezadá sumu
  const toaletny = vec({
    id: 'toaletny',
    nazov: 'Toaletný stolík',
    ikona: 'stolik',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalší toaletný stolík',
    parametre: [ako([vKus('k07', P.k07)], null, 'napr. Toaletný stolík podľa výkresu 07'), popis('Materiál a dekor', 'napr. korpus a front Kronospan 5981 Cashmere')],
    sucasti: [kus('Toaletný stolík', sekcia, { k07: kat(P.k07) }, null)],
  })
  const zastena = vec({
    id: 'zastena',
    nazov: 'Obkladová zástena',
    ikona: 'zastena',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalšiu zástenu',
    parametre: [
      ako([vKus('k16', P.k16), vKus('k17', P.k17), vKus('k18', P.k18)], null, 'napr. Zástena za posteľou podľa výkresu 16'),
      popis('Materiál a dekor', 'napr. Egger H3156 dub Corbridge sivý'),
    ],
    sucasti: [kus('Obkladová zástena', sekcia, { k16: kat(P.k16), k17: kat(P.k17), k18: kat(P.k18) }, null)],
  })

  // --- Montáž a doprava ----------------------------------------------------------------------------------------
  const montaz = polozkova('montaz', 'Montáž, vynáška a doprava', 'auto', P.montaz, kat(P.montaz), 'set', { druh: 'vypinac' })
  const odporucanieMontaze: Odporucanie = {
    podmienka: { vsetky: [{ niektora: [{ krok: 'kuchyna' }, { krok: 'skrine' }] }, { nie: { dlazdica: 'montaz' } }] },
    text: 'K nábytku na mieru patrí montáž, vynáška a doprava.',
    dlazdica: 'montaz',
    frazy: ['montaz nabytku', 'montaz a dopravu'],
  }

  return {
    format: 1,
    modulKod: KOD_MODULU_13,
    texty: { ...TEXTY_VYROBKOV },
    kroky: [
      krok({ id: 'kuchyna', nazov: 'Kuchyňa', otazka: 'Bude kuchynská linka na mieru?', sekcia, dlazdice: [linka] }),
      krok({ id: 'skrine', nazov: 'Skrine a nábytok', otazka: 'Čo sa ešte vyrobí na mieru?', sekcia, dlazdice: [satnik, chodbova, tv, komoda, toaletny, zastena], vlastnaPraca: true }),
      krok({ id: 'montaz', nazov: 'Montáž a doprava', otazka: 'Kto nábytok dovezie, vynesie a zmontuje?', sekcia, dlazdice: [montaz], odporucania: [odporucanieMontaze] }),
    ],
    rychleStarty: RYCHLE_STARTY_13,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§9.5) – iba pridávajú; vec, ktorú štart nemá kam dať (zákazka bez kuchyne), sa nepridá
// ---------------------------------------------------------------------------------------------------------------

const LINKA_Z_KUCHYNE = vs('linka', { miestnosti: KUCHYNA, parametre: { dlzka: Z_MIESTNOSTI } })
const SKRINE = [vs('satnik', { miestnosti: SPALNE }), vs('chodbova', { miestnosti: CHODBA })]

export const RYCHLE_STARTY_13: RychlyStart[] = [
  { id: 'linka', nazov: 'Kuchynská linka podľa dĺžky kuchyne', ikona: 'linka', vyskyty: [LINKA_Z_KUCHYNE], bezMiesta: 'Zákazka nemá kuchyňu.' },
  { id: 'skrine', nazov: 'Vstavané skrine do spální a chodby', ikona: 'skrina', vyskyty: SKRINE, bezMiesta: 'Zákazka nemá spálňu ani chodbu.' },
  {
    id: 'vsetko',
    nazov: 'Kuchyňa, skrine a montáž',
    ikona: 'domov',
    vyskyty: [LINKA_Z_KUCHYNE, ...SKRINE, vs('tv', { miestnosti: OBYVACKA }), vs('montaz', { ak: { niektora: [{ krok: 'kuchyna' }, { krok: 'skrine' }] } })],
  },
]
