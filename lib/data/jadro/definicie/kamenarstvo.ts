/**
 * Definícia konfigurátora 06 Kamenárstvo (docs/KONFIGURATOR-VYROBKY.md §4) – kamenné dosky na mieru: pracovná doska do
 * kuchyne, doska pod umývadlo a parapety k oknám. Cena je odhad za bežný meter technického kameňa (príklad, výrezy na
 * kus), doska firmy z cenníka alebo suma podľa výkresu kamenára. Iný kameň (žula, keramika) rozpočtár napíše do „Kameň
 * a povrch“ a upraví cenu za bm (rozpor R3 – bm, nie m²).
 *
 * Odporúčania z iného konfigurátora (S5): linka vo Vstavanom nábytku → pracovná doska, umývadlo v Zdravotechnike →
 * doska pod umývadlo. Na položky cenníka sa odkazuje názvom (`k.kat('…')`); čisté dáta bez DB.
 */
import type { DefiniciaKonfiguratora, Odporucanie, RychlyStart, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { ako, dlzka, JE_KUS, krok, kus, naKus, ODHAD, popis, sekciaModulu, TEXTY_VYROBKOV, vec, vKus, vOdhad, vs, Z_MIESTNOSTI, zDlzky } from './vyrobky'

export const KOD_MODULU_06 = 'kamenarstvo'

/** Sekcia položiek firmy (Excel hárok Kamenárstvo). */
export const SEKCIA_06 = 'Kamenárstvo'

export const POLOZKY_06 = { sirius: 'TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID' } as const

export const PRIKLADY_06 = {
  pracovna: 'Pracovná doska z technického kameňa, hr. 20 mm',
  umyvadlova: 'Umývadlová doska z technického kameňa, hr. 20 mm',
  parapet: 'Kamenný parapet z technického kameňa, hĺbka do 300 mm',
  vyrezDrez: 'Výrez pre drez alebo umývadlo',
  vyrezVarna: 'Výrez pre varnú dosku',
} as const

/** 5 nových položiek s cenou „príklad“ (§9.1) pri prirážke modulu 10 %. */
export const NOVE_POLOZKY_06: readonly NovaPolozkaModulu[] = [
  {
    nazov: PRIKLADY_06.pracovna,
    mj: 'bm',
    sekcia: SEKCIA_06,
    cena: { druh: 'priklad', nakup: '330', predaj: '363' },
    udaje: { popis: 'technický kameň (kremenný kompozit), hĺbka do 650 mm, vrátane zamerania a montáže' },
  },
  { nazov: PRIKLADY_06.umyvadlova, mj: 'bm', sekcia: SEKCIA_06, cena: { druh: 'priklad', nakup: '260', predaj: '286' }, udaje: { popis: 'hĺbka do 550 mm' } },
  { nazov: PRIKLADY_06.parapet, mj: 'bm', sekcia: SEKCIA_06, cena: { druh: 'priklad', nakup: '140', predaj: '154' }, udaje: { popis: 'technický kameň 20 mm' } },
  { nazov: PRIKLADY_06.vyrezDrez, mj: 'ks', sekcia: SEKCIA_06, cena: { druh: 'priklad', nakup: '100', predaj: '110' }, udaje: { popis: 'podstavný, leštený' } },
  { nazov: PRIKLADY_06.vyrezVarna, mj: 'ks', sekcia: SEKCIA_06, cena: { druh: 'priklad', nakup: '55', predaj: '60.5' } },
]

const KUCHYNA: VyberMiestnosti = { druh: 'prvaSoZnackou', znacka: 'kuchyna' }

/** Definícia 06 s odkazmi na cenník podľa `k`. */
export function definiciaKamenarstvo(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const X = PRIKLADY_06
  const sekcia = sekciaModulu(k, [POLOZKY_06.sirius, X.pracovna], SEKCIA_06)
  const kat = (nazov: string) => k.kat(nazov)

  const pracovna = vec({
    id: 'pracovna',
    nazov: 'Pracovná doska',
    ikona: 'kamen',
    miesto: [{ znacka: 'kuchyna' }],
    opakovanie: 'ďalšiu pracovnú dosku',
    tvary: ['doska', 'dosky', 'dosiek'],
    parametre: [
      ako([vOdhad()], 'odhad', 'napr. Doska podľa výkresu kamenára'),
      dlzka('Dĺžka dosky', '3', 'dĺžka pracovnej plochy'),
      popis('Kameň a povrch', 'napr. Silestone Calacatta Gold, leštený'),
    ],
    // suma podľa výkresu obsahuje výrezy – výrezy sú iba pri odhade
    sucasti: [
      kus('Pracovná doska', sekcia, {}, JE_KUS),
      zDlzky('doska', 'Kamenná doska', sekcia, kat(X.pracovna)),
      naKus('vyrezDrez', 'Výrez pre drez', sekcia, kat(X.vyrezDrez)),
      naKus('vyrezVarna', 'Výrez pre varnú dosku', sekcia, kat(X.vyrezVarna)),
    ],
    poznamky: [{ ak: ODHAD, text: 'Doska z iného kameňa (žula, keramika): napíšte ho do „Kameň a povrch“ a upravte cenu za bm.' }],
    frazy: ['kuchynska doska', 'kamenna doska do kuchyne'],
  })
  const umyvadlova = vec({
    id: 'umyvadlova',
    nazov: 'Doska pod umývadlo',
    ikona: 'umyvadlo',
    miesto: [{ znacka: 'kupelna' }, { znacka: 'wc' }],
    opakovanie: 'ďalšiu dosku pod umývadlo',
    tvary: ['doska', 'dosky', 'dosiek'],
    parametre: [
      ako([vOdhad(), vKus('sirius', POLOZKY_06.sirius)], 'odhad', 'napr. Doska pod umývadlo podľa výkresu'),
      dlzka('Dĺžka dosky', '1.2', 'doska pod umývadlo'),
      popis('Kameň a povrch', 'napr. Cosentino Sirius, matný'),
    ],
    sucasti: [
      kus('Doska pod umývadlo', sekcia, { sirius: kat(POLOZKY_06.sirius) }, JE_KUS),
      zDlzky('doska', 'Kamenná doska', sekcia, kat(X.umyvadlova)),
      naKus('vyrez', 'Výrez pre umývadlo', sekcia, kat(X.vyrezDrez)),
    ],
  })
  const parapet = vec({
    id: 'parapet',
    nazov: 'Kamenné parapety',
    ikona: 'okno',
    miesto: [{ okno: true }],
    opakovanie: 'ďalšie parapety s iným nastavením',
    tvary: ['parapet', 'parapety', 'parapetov'],
    navrhMnozstva: { text: 'Ku každému oknu', velicina: 'okna', znacka: null },
    parametre: [
      ako([vOdhad()], 'odhad', 'napr. Parapety podľa výkresu kamenára'),
      dlzka('Dĺžka parapetu', '1.5', 'na jedno okno'),
      popis('Kameň a povrch', 'napr. technický kameň biely, leštený'),
    ],
    sucasti: [kus('Kamenný parapet', sekcia, {}, JE_KUS), zDlzky('parapet', 'Kamenný parapet', sekcia, kat(X.parapet))],
    frazy: ['parapety'],
  })

  const odporucania: Odporucanie[] = [
    {
      podmienka: { nie: { dlazdica: 'pracovna' } },
      zKonfiguratora: { modul: 'vstavany-nabytok', podmienka: { dlazdica: 'linka' } },
      text: 'Vo Vstavanom nábytku je kuchynská linka – kamenná pracovná doska nahradí laminovanú.',
      dlazdica: 'pracovna',
      tlacidlo: 'Pridať pracovnú dosku',
    },
    {
      podmienka: { nie: { dlazdica: 'umyvadlova' } },
      zKonfiguratora: { modul: 'zdravotechnika', podmienka: { dlazdica: 'umyvadlo' } },
      text: 'V Zdravotechnike je umývadlo – ak bude na doske, pridajte kamennú dosku pod umývadlo.',
      dlazdica: 'umyvadlova',
      tlacidlo: 'Pridať dosku',
    },
  ]

  return {
    format: 1,
    modulKod: KOD_MODULU_06,
    texty: { ...TEXTY_VYROBKOV },
    kroky: [krok({ id: 'dosky', nazov: 'Kamenné dosky', otazka: 'Kde bude kameň?', sekcia, dlazdice: [pracovna, umyvadlova, parapet], odporucania, vlastnaPraca: true })],
    rychleStarty: RYCHLE_STARTY_06,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§9.5)
// ---------------------------------------------------------------------------------------------------------------

const PRACOVNA_Z_KUCHYNE = vs('pracovna', { miestnosti: KUCHYNA, parametre: { dlzka: Z_MIESTNOSTI } })

export const RYCHLE_STARTY_06: RychlyStart[] = [
  { id: 'pracovna', nazov: 'Pracovná doska do kuchyne', ikona: 'kamen', vyskyty: [PRACOVNA_Z_KUCHYNE], bezMiesta: 'Zákazka nemá kuchyňu.' },
  { id: 'kuchynaKupelna', nazov: 'Kuchyňa a kúpeľňa', ikona: 'domov', vyskyty: [PRACOVNA_Z_KUCHYNE, vs('umyvadlova')] },
  { id: 'parapety', nazov: 'Kamenné parapety ku všetkým oknám', ikona: 'okno', vyskyty: [vs('parapet', { mnozstvo: { druh: 'navrh' } })], bezMiesta: 'Zákazka nemá okná.' },
]
