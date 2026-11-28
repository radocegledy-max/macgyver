/**
 * Definícia konfigurátora 10 Svietidlá (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §3) – rozpočtár vyberie typ svietidla
 * na karte (výrobok z cenníka) a povie, do ktorej miestnosti a koľko kusov pôjde; návrh z vývodov pre svetlá
 * v Elektroinštalácii (04) dá tie isté miestnosti s tými istými počtami. LED pásy sa rátajú na pásy s metrami na pás
 * a napájacím zdrojom. Zdroj pre naplnenie (`lib/data/jadro/naplnenie/svietidla.ts`) – revízia 1.
 *
 * Svietidlo = **karta veci** (karty volieb `typ` + kusy po miestnostiach, J-N4-3): karta bez kusu je pridaná „zatiaľ
 * nikde“; hlavný riadok = položka karty, sada s dvoma textilnými tienidlami má súčasti tienidlá a difuzéry (2 na kus).
 * Prepojenie na svetlá 04 (J-N4-1, J-N4-2): „Stropné“ podľa značky miestnosti (mokrá → nástenné, kuchyňa → bodové),
 * inak plafoniéra; „Bez montáže – iba vývod“ sa nenavrhuje. Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` –
 * aj nové položky `NOVE_POLOZKY_10`). Čisté dáta bez DB.
 */
import type {
  CastSablony,
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  PodmienkaVyskytu,
  Prepojenie,
  RychlyStart,
  Sucast,
  VolbaCeny,
  VolbaZaklad,
  VyberMiestnosti,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { vs } from './drez'

export const KOD_MODULU_10 = 'svietidla'

/** Jediná sekcia cenníka modulu (Excel hárok „Svietidlá“). */
export const SEKCIA_10 = 'Svietidlá'

/** Názvy položiek cenníka 10 firmy a nových položiek (`kat(…)`). */
export const POLOZKY_10 = {
  plafon: 'Prisadené stropné – LARISA R 12',
  plafon30: 'Stropné prisadené – RENDL LARISA R 30',
  bodove: 'Stropné – NOWODVORSKI EYE 8930 + zdroj',
  zavesne: 'Závesné stropné – NOWODVORSKI WORKS 6612 + zdroj',
  zavesneMale: 'Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13',
  kombix: 'Doplnky k závesnému svietidlu – KOMBIX 2 + svetelný zdroj 2ks G13026',
  tienidlo: 'Závesné stropné tienidlo – RENDL DOUBLE KOMBIX 2 R11553',
  difuzer: 'Doplnky k závesnému svietidlu – DIFFUSER R 40',
  nastenne: 'Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj',
  pasIP20: 'LED pás 24 V s hliníkovým profilom, IP20',
  pasIP65: 'LED pás 24 V s hliníkovým profilom, IP65',
  zdroj: 'Napájací zdroj pre LED pás 24 V, 60 W',
} as const

/**
 * 3 nové položky s cenou „príklad“ (§3.2, §7.2) – LED pás v metroch (staré „LED pás kúpeľňa / izba“ v ks bez ceny sa
 * nemenia, K4) a napájací zdroj; predaj = nákup × 1,5 (prirážka modulu), bez vlastnej prirážky.
 */
export const NOVE_POLOZKY_10: readonly NovaPolozkaModulu[] = [
  { nazov: POLOZKY_10.pasIP20, mj: 'm', sekcia: SEKCIA_10, cena: { druh: 'priklad', nakup: '11', predaj: '16.5' }, udaje: { popis: '24 V · 10 W/m · 3000 K · profil s mliečnym difúzorom' } },
  { nazov: POLOZKY_10.pasIP65, mj: 'm', sekcia: SEKCIA_10, cena: { druh: 'priklad', nakup: '14', predaj: '21' }, udaje: { popis: '24 V · 10 W/m · 3000 K · IP65 do kúpeľne' } },
  { nazov: POLOZKY_10.zdroj, mj: 'ks', sekcia: SEKCIA_10, cena: { druh: 'priklad', nakup: '22', predaj: '33' }, udaje: { popis: '24 V · 60 W' } },
]

const MAT: CastSablony = { material: true }
const M: CastSablony = { miestnosti: true }

function volba(id: string, nazov: string, katalog: string | null, kratko: string): VolbaCeny {
  const z: VolbaZaklad = { id, nazov, kratko, nazovVRiadku: null, neutralna: false, znacky: [] }
  return { ...z, katalog, rozmer: null }
}

/** Kúpeľňa a WC (mokré miestnosti). */
export const MOKRE_10: VyberMiestnosti = { druh: 'soZnackou', znacky: ['mokra'] }
/** Miestnosti mimo kúpeľne, WC a balkóna (vonku treba IP44 – cenník firmy vonkajšie svietidlo nemá, §11.2 bod 4). */
export const SUCHE_10: VyberMiestnosti = { druh: 'bezZnaciek', znacky: ['mokra', 'vonkajsia'] }
/** Kuchyňa (LED pás pod linku). */
export const KUCHYNA_10: VyberMiestnosti = { druh: 'soZnackou', znacky: ['kuchyna'] }

/**
 * Prepojenie na svetlá 04 (§3.4): voľba 04 → karta; „Stropné“ (bez mapovania) podľa značky miestnosti, inak
 * plafoniéra; „Bez montáže – iba vývod“ = nenavrhovať.
 */
export const PREPOJENIE_10: Prepojenie = {
  modul: 'elektroinstalacia',
  dlazdica: 'svetla',
  podla: 'svietidlo',
  parameter: 'typ',
  volby: { zaves: 'zavesne', nast: 'nastenne', pris: 'plafon', bez: null },
  podlaMiestnosti: [
    { znacka: 'mokra', volba: 'nastenne' },
    { znacka: 'kuchyna', volba: 'bodove' },
  ],
  inak: 'plafon',
  veta: 'V Elektroinštalácii sú vývody pre svetlá',
  tlacidlo: '{volby} do tých istých miestností',
  frazy: ['svetla podla elektriky', 'svietidla podla elektriky', 'svetla podla elektroinstalacie', 'svietidla podla elektroinstalacie'],
}

/** Definícia 10 s odkazmi na cenník podľa `k`. */
export function definiciaSvietidla(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const sekcia = (nazov: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? SEKCIA_10 : s.slice(0, 200)
  }
  const cena = (nazov: string): Cena => {
    const id = k.kat(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const P = POLOZKY_10

  function sucast(id: string, nazov: string, polozka: string, x: Partial<Sucast> = {}): Sucast {
    return { id, nazov, nazovRiadku: [MAT, M], mj: null, sekcia: sekcia(polozka), cena: cena(polozka), mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false, ...x }
  }

  // 1) Svietidlo – karty typov s kusmi po miestnostiach; karta bez kusu (nič sa nehádá)
  const tienidla: PodmienkaVyskytu = { parameter: 'typ', je: ['tienidla'] }
  const svietidlo: Dlazdica = {
    id: 'svietidlo',
    nazov: 'Svietidlo',
    ikona: 'svetlo',
    mj: 'ks',
    sekcia: null,
    nazovHlavnej: 'Svietidlo',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [] },
    cena: { druh: 'ziadna' },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Svietidlo',
        podmienka: null,
        predvolena: 'plafon',
        pravidlo: null,
        ukazCenu: false,
        vlastna: { druh: 'nazovCena', text: 'Iné svietidlo', znacky: [], placeholder: 'napr. Luster Maria' },
        volby: [
          volba('plafon', 'Plafoniéra LED 10 W', k.kat(P.plafon), 'plafoniéra'),
          volba('plafon30', 'Plafoniéra LED 30 W', k.kat(P.plafon30), 'veľká plafoniéra'),
          volba('bodove', 'Bodové stropné GU10', k.kat(P.bodove), 'bodové'),
          volba('zavesne', 'Závesné Ø 33 cm', k.kat(P.zavesne), 'závesné'),
          volba('zavesneMale', 'Závesné malé Ø 13 cm', k.kat(P.zavesneMale), 'malé závesné'),
          volba('tienidla', 'Závesné s dvoma textilnými tienidlami', k.kat(P.kombix), 'závesné s tienidlami'),
          volba('nastenne', 'Nástenné kúpeľňové IP44', k.kat(P.nastenne), 'nástenné'),
        ],
      },
    ],
    // sada KOMBIX 2 = základňa (hlavný riadok), 2 textilné tienidlá a 2 difuzéry na kus (Excel vzoru)
    sucasti: [
      sucast('tienidlo', 'Textilné tienidlá', P.tienidlo, { mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: tienidla }),
      sucast('difuzer', 'Difuzéry', P.difuzer, { mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: tienidla }),
    ],
    nazovRiadku: [MAT, M],
    opakovanie: { pridatText: 'ďalšie svietidlo' },
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    tvary: ['svietidlo', 'svietidlá', 'svietidiel'],
    kartyVolieb: { parameter: 'typ', nadpis: 'Pridané svietidlá' },
    prepojenie: PREPOJENIE_10,
  }

  // 2) LED pásy – kusy = počet pásov po miestnostiach; metre = pásy × „m na pás“ (upraviteľné), zdroj na pás
  function ledPas(id: string, nazov: string, znacka: string, pas: string, mNaPas: string): Dlazdica {
    return {
      id,
      nazov,
      ikona: 'ledpas',
      mj: 'ks',
      sekcia: null,
      nazovHlavnej: 'LED pás',
      mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka }] },
      cena: { druh: 'ziadna' },
      bezHlavnehoRiadku: true,
      parametre: [],
      sucasti: [
        sucast('pas', 'LED pás', pas, { mj: 'm', mnozstvo: { druh: 'hlavne', krat: mNaPas }, upravitelna: true }),
        sucast('zdroj', 'Napájací zdroj', P.zdroj),
      ],
      nazovRiadku: [nazov],
      opakovanie: { pridatText: 'ďalší LED pás s inou dĺžkou' },
      skupinaMiestnosti: null,
      odpocty: [],
      navrhMnozstva: null,
      novyVyskyt: {},
      tvary: ['pás', 'pásy', 'pásov'],
    }
  }
  const ledpas = ledPas('ledpas', 'LED pás', 'kuchyna', P.pasIP20, '2')
  const ledpasKupelna = ledPas('ledpasKupelna', 'LED pás do kúpeľne', 'kupelna', P.pasIP65, '1.5')

  const kroky: Krok[] = [
    {
      id: 'svietidla',
      nazov: 'Svietidlá',
      otazka: 'Aké svietidlá pôjdu do ktorej miestnosti?',
      sekcia: sekcia(P.plafon),
      dlazdice: [svietidlo],
      detaily: null,
      odporucania: [],
      vlastnaPraca: false,
    },
    {
      id: 'led',
      nazov: 'LED pásy',
      otazka: 'Bude niekde LED pás?',
      sekcia: sekcia(P.plafon),
      dlazdice: [ledpas, ledpasKupelna],
      detaily: null,
      odporucania: [
        {
          podmienka: { vsetky: [{ nie: { dlazdica: 'ledpas' } }, { nie: { dlazdica: 'ledpasKupelna' } }] },
          zKonfiguratora: { modul: 'elektroinstalacia', podmienka: { dlazdica: 'led' } },
          text: 'V Elektroinštalácii sa zapája LED pás – materiál k nemu sa ráta tu.',
          dlazdica: 'ledpas',
        },
      ],
      vlastnaPraca: true,
    },
  ]

  return {
    format: 1,
    modulKod: KOD_MODULU_10,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky,
    rychleStarty: RYCHLE_STARTY_10,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

const JEDNO = [vs('svietidlo', { miestnosti: SUCHE_10, parametre: { typ: 'plafon' } }), vs('svietidlo', { miestnosti: MOKRE_10, parametre: { typ: 'nastenne' } })]

/** Rýchle štarty (§3.4) – výber miestností bez množstva = 1 kus v každej; „podľa prepojenia“ = počty svetiel 04. */
export const RYCHLE_STARTY_10: RychlyStart[] = [
  {
    id: 'elektro',
    nazov: 'Svietidlá podľa elektroinštalácie',
    ikona: 'prepoj',
    vyskyty: [vs('svietidlo', { podlaPrepojenia: true })],
    bezMiesta: 'V Elektroinštalácii zatiaľ nie sú svetlá v miestnostiach.',
  },
  {
    id: 'jedno',
    nazov: 'Jedno svietidlo do každej miestnosti',
    ikona: 'svetlo',
    vyskyty: JEDNO,
    bezMiesta: 'Zákazka zatiaľ nemá miestnosti.',
    frazy: ['svetlo do kazdej miestnosti', 'svietidlo do kazdej miestnosti'],
  },
  {
    id: 'jednoLed',
    nazov: 'Jedno svietidlo do každej miestnosti a LED pás v kuchyni',
    ikona: 'ledpas',
    vyskyty: [...JEDNO, vs('ledpas', { miestnosti: KUCHYNA_10 })],
    bezMiesta: 'Zákazka zatiaľ nemá miestnosti.',
  },
]
