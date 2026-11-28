/**
 * Definícia konfigurátora 07 Okná (docs/KONFIGURATOR-OKNA-DVERE.md §2.2, §5) – rozpočtár povie, koľko okien akého typu
 * sa kam vymení, a montáž sa ráta za každé okno alebo jednou sumou za zákazku. Zdroj pre naplnenie Správy
 * (`lib/data/jadro/naplnenie/okna.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – položka cenníka `okna`, aj nové položky `NOVE_POLOZKY_07`,
 * ktoré naplnenie založí s cenou „príklad“); chýbajúca položka = voľba / riadok bez ceny, nie výnimka. Sekcia riadku =
 * sekcia položky cenníka (záloha „Materiál a montáž“), sekcia kroku = najčastejšia sekcia jeho riadkov.
 *
 * Okno je vec po miestnostiach (kusy, „Inde“, návrh „Podľa okien v miestnostiach“) bez hlavného riadku: typ okna je
 * cenový parameter, cenu nesie súčasť „Okno“ (cena podľa voľby – vzor radiátor 03), vnútorný parapet je vypnutá súčasť
 * („Ešte sa hodí“). Montáž je súprava s voľbou „Za každé okno“ (počet kusov dlaždíc so značkou `okno`) / „Jednou sumou
 * za zákazku“ (set firmy) – vzor Rozvody 03. Predaj z cenníka (`predajZCennika`), údaje položky do ponuky
 * (`udajeDoRiadku`), prepis ceny podľa položky. Čisté dáta bez DB – testy ich skladajú s vlastným prekladom názvov na id.
 */
import type {
  CastSablony,
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  MiestoKusu,
  Odporucanie,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyskytStartu,
  ZdrojMnozstva,
  ZhodaPoctov,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'

export const KOD_MODULU_07 = 'okna'

/** Sekcia cenníka Okien (obe položky firmy aj nové sú v nej) – záloha, keď položka sekciu nemá. */
export const SEKCIA_07 = 'Materiál a montáž'

/** Značka dlaždice Okno – montáž „Za každé okno“ ráta kusy dlaždíc s ňou. */
export const ZNACKA_OKNO = 'okno'

/** Názvy položiek cenníka 07 (firmy aj nové – `kat(…)`). */
export const POLOZKY_07 = {
  troj: 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm',
  dvoj: 'Plastové okno 2-krídlové – 6 komorové s trojsklom',
  jedno: 'Plastové okno 1-krídlové – 6 komorové s trojsklom',
  balkon: 'Plastové balkónové dvere – 6 komorové s trojsklom',
  parapet: 'Vnútorný parapet plastový',
  montazOkna: 'Montáž a demontáž okna',
  montazSet: 'Montáž a demontáž',
} as const

/** Položka 01, s ktorou sa porovnáva počet okien (zhoda počtov J-N3-2). */
export const POLOZKA_01_SPALETY = 'Úprava okenných špaliet a parapetov'

/**
 * 5 nových položiek cenníka (§5.2) – sekcia „Materiál a montáž“, MJ ks, cena „príklad“. Okná a parapet s maržou 14 %
 * ako okno firmy (vlastnú prirážku 0,14 dopočíta naplnenie z predaja – prirážka modulu je 0), montáž za okno = polovica
 * setu firmy pri 2 oknách vzoru (277,01 ÷ 2 → 138,51 €, bez marže ako set).
 */
export const NOVE_POLOZKY_07: readonly NovaPolozkaModulu[] = [
  {
    nazov: POLOZKY_07.dvoj,
    mj: 'ks',
    sekcia: SEKCIA_07,
    cena: { druh: 'priklad', nakup: '520', predaj: '592.8' },
    udaje: { popis: '6-komorový profil, trojsklo, vrátane vonkajšieho parapetu, cca 1500 × 1500 mm' },
  },
  {
    nazov: POLOZKY_07.jedno,
    mj: 'ks',
    sekcia: SEKCIA_07,
    cena: { druh: 'priklad', nakup: '330', predaj: '376.2' },
    udaje: { popis: '6-komorový profil, trojsklo, vrátane vonkajšieho parapetu, cca 900 × 1200 mm' },
  },
  {
    nazov: POLOZKY_07.balkon,
    mj: 'ks',
    sekcia: SEKCIA_07,
    cena: { druh: 'priklad', nakup: '480', predaj: '547.2' },
    udaje: { popis: '6-komorový profil, trojsklo, cca 900 × 2200 mm' },
  },
  {
    nazov: POLOZKY_07.parapet,
    mj: 'ks',
    sekcia: SEKCIA_07,
    cena: { druh: 'priklad', nakup: '48', predaj: '54.72' },
    udaje: { popis: 'komôrkový, hĺbka do 300 mm, dĺžka do 1,6 m, vrátane osadenia' },
  },
  {
    nazov: POLOZKY_07.montazOkna,
    mj: 'ks',
    sekcia: SEKCIA_07,
    cena: { druh: 'priklad', nakup: '138.51', predaj: '138.51' },
    udaje: { popis: 'montáž okna do otvoru a vonkajšieho parapetu, demontáž, odvoz a likvidácia starého okna' },
  },
]

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const MAT: CastSablony = { material: true }
const TVARY_OKNA: [string, string, string] = ['okno', 'okná', 'okien']

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog: null, rozmer: null }
}

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const kusyV = (...predvolene: MiestoKusu[]): ZdrojMnozstva => ({ druh: 'kusyVMiestnostiach', predvolene })
const NAVRH = { druh: 'navrh' } as const

/** Najčastejšia sekcia riadkov dlaždíc kroku (súčasti, inak sekcia dlaždice); pri zhode prvá; žiadna = null. */
function najcastejsiaSekcia(dlazdice: readonly Dlazdica[]): string | null {
  const pocty = new Map<string, number>()
  for (const dl of dlazdice) {
    const sekcie = dl.bezHlavnehoRiadku ? dl.sucasti.map((s) => s.sekcia) : [dl.sekcia, ...dl.sucasti.map((s) => s.sekcia)]
    for (const s of sekcie) if (s !== null) pocty.set(s, (pocty.get(s) ?? 0) + 1)
  }
  let najlepsia: string | null = null
  let pocet = 0
  for (const [s, n] of pocty) {
    if (n > pocet) {
      najlepsia = s
      pocet = n
    }
  }
  return najlepsia
}

type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mnozstvo' | 'sucasti'> & Partial<Dlazdica>

/** Vec / súprava bez hlavného riadku (všetky riadky sú súčasti s prepínačom), MJ ks, cena dlaždice žiadna. */
function vec(x: VstupVeci): Dlazdica {
  return {
    mj: 'ks',
    sekcia: null,
    nazovHlavnej: 'Montáž',
    cena: { druh: 'ziadna' },
    bezHlavnehoRiadku: true,
    nazovRiadku: [x.nazov],
    parametre: [],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Definícia
// ---------------------------------------------------------------------------------------------------------------

/** Definícia 07 nad odkazmi na cenník (`k.kat` – položky firmy aj nové, `k.sekcia` – sekcia položky). */
export function definiciaOkna(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const cena = (nazov: string): Cena => {
    const id = k.kat(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const sekcia = (nazov: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? SEKCIA_07 : s.slice(0, 200)
  }
  /** Cena podľa voľby parametra (voľba → položka; chýbajúca položka = voľba bez ceny). */
  const podla = (parameter: string, mapa: Record<string, string>): Cena => {
    const volby: Record<string, Uuid> = {}
    for (const [v, nazov] of Object.entries(mapa)) {
      const id = k.kat(nazov)
      if (id !== null) volby[v] = id
    }
    return { druh: 'podlaParametra', parameter, volby, pravidlo: null, inak: null }
  }

  /** Súčasť: riadok s položkou cenníka (názov riadku = názov položky zo snímky), sekcia podľa položky. */
  function riadok(id: string, nazov: string, polozka: string, x: Partial<Sucast> = {}): Sucast {
    return {
      id,
      nazov,
      nazovRiadku: [MAT],
      mj: null,
      sekcia: sekcia(polozka),
      cena: cena(polozka),
      mnozstvo: { druh: 'hlavne' },
      zapnuta: true,
      upravitelna: false,
      ...x,
    }
  }

  // 1) Okno – vec po miestnostiach, typ ako čipy s cenou za kus (cenu nesie súčasť „Okno“), návrh z počtu okien
  const okno = vec({
    id: 'okno',
    nazov: 'Okno',
    ikona: 'okno',
    znacky: [ZNACKA_OKNO],
    tvary: TVARY_OKNA,
    mnozstvo: kusyV({ okno: true }, { kazda: true }),
    opakovanie: { pridatText: 'ďalší typ okna' },
    navrhMnozstva: {
      text: 'Podľa okien v miestnostiach',
      velicina: 'okna',
      znacka: null,
      slova: ['podla okien', 'do vsetkych miestnosti s oknom', 'do kazdej miestnosti s oknom'],
    },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Typ okna',
        podmienka: null,
        predvolena: 'dvoj',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iné okno', znacky: [] },
        vPrikaze: true,
        // cenu nesie mapa súčasti „Okno“ (vec nemá hlavný riadok) – voľby sú bez položky cenníka
        volby: [
          vCena('troj', '3-dielne', { kratko: '3-dielne' }),
          vCena('dvoj', '2-krídlové', { kratko: '2-krídlové' }),
          vCena('jedno', '1-krídlové', { kratko: '1-krídlové' }),
          vCena('balkon', 'Balkónové dvere', { kratko: 'balkónové dvere' }),
        ],
      },
    ],
    sucasti: [
      riadok('okno', 'Okno', POLOZKY_07.troj, {
        nazovRiadku: [MAT, M],
        cena: podla('typ', { troj: POLOZKY_07.troj, dvoj: POLOZKY_07.dvoj, jedno: POLOZKY_07.jedno, balkon: POLOZKY_07.balkon }),
      }),
      riadok('parapet', 'Vnútorný parapet', POLOZKY_07.parapet, {
        nazovRiadku: [MAT, M],
        zapnuta: false,
        cip: 'Vnútorný parapet',
        podmienka: { nie: { parameter: 'typ', je: ['balkon'] } },
      }),
    ],
  })

  // 2) Montáž a demontáž – súprava s voľbou: za každé okno (kusy dlaždíc so značkou okno) alebo jednou sumou (set firmy)
  const montaz = vec({
    id: 'montazOkien',
    nazov: 'Montáž a demontáž',
    ikona: 'montazOkna',
    mnozstvo: { druh: 'vypinac' },
    parametre: [
      {
        typ: 'info',
        id: 'ako',
        nazov: 'Ako sa ráta',
        podmienka: null,
        predvolena: 'zaOkno',
        volby: [volba('zaOkno', 'Za každé okno', { neutralna: true }), volba('spolu', 'Jednou sumou za zákazku', { kratko: 'jednou sumou' })],
      },
    ],
    sucasti: [
      riadok('zaOkno', 'Montáž a demontáž okien', POLOZKY_07.montazOkna, {
        mj: 'ks',
        podmienka: { parameter: 'ako', je: ['zaOkno'] },
        mnozstvo: { druh: 'kusyDlazdic', znacka: ZNACKA_OKNO, tvary: TVARY_OKNA },
      }),
      // cenu za celú zákazku rozpočtár prepíše podľa ponuky dodávateľa
      riadok('spolu', 'Montáž a demontáž – celá zákazka', POLOZKY_07.montazSet, { mj: 'set', podmienka: { parameter: 'ako', je: ['spolu'] } }),
    ],
  })

  const odporucanieOkien: Odporucanie = {
    podmienka: { nie: { dlazdica: 'okno' } },
    zKonfiguratora: { modul: 'stavba-praca', podmienka: { niektora: [{ dlazdica: 'parapety' }, { dlazdica: 'spalety' }] } },
    text: 'V Stavbe – práca sa demontujú parapety alebo upravujú špalety – okná sa pri tom zvyčajne menia.',
    dlazdica: 'okno',
    vyskyt: vs('okno', { mnozstvo: NAVRH }),
    aj: [vs('montazOkien')],
    tlacidlo: 'Pridať okná podľa miestností',
  }
  const odporucanieMontaze: Odporucanie = {
    podmienka: { vsetky: [{ dlazdica: 'okno' }, { nie: { dlazdica: 'montazOkien' } }] },
    text: 'K novým oknám patrí montáž a demontáž starých okien.',
    dlazdica: 'montazOkien',
    frazy: ['montaz okien', 'montaz a demontaz okien'],
  }

  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'vlastnaPraca' | 'odporucania'> & Partial<Krok>): Krok => ({
    sekcia: (najcastejsiaSekcia(x.dlazdice) ?? SEKCIA_07).slice(0, 200),
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
    ...x,
  })

  // zhoda počtu okien s úpravou špaliet v 01 („Okná – tu 4, v Stavbe – práca 2.“) – iba keď 01 tú položku má
  const spalety = k.kat(POLOZKA_01_SPALETY, 'stavba-praca')
  const zhodyPoctov: ZhodaPoctov[] = spalety === null ? [] : [{ id: 'okna', nazov: 'Okná', dlazdice: ['okno'], modul: 'stavba-praca', polozky: [spalety], dlazdicaTam: 'spalety' }]

  return {
    format: 1,
    modulKod: KOD_MODULU_07,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'okna', nazov: 'Okná', otazka: 'Ktoré okná sa vymenia?', dlazdice: [okno], odporucania: [odporucanieOkien] }),
      krok({ id: 'montaz', nazov: 'Montáž', otazka: 'Ako sa ráta montáž a demontáž?', dlazdice: [montaz], odporucania: [odporucanieMontaze] }),
    ],
    rychleStarty: RYCHLE_STARTY_07,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
    ...(zhodyPoctov.length > 0 ? { zhodyPoctov } : {}),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§2.2) – 3-dielne v obývačke (najväčšie okno; rozhoduje značka, nie názov), 2-krídlové inde
// ---------------------------------------------------------------------------------------------------------------

const S_OKNOM = { dlazdica: 'okno' } as const

export const RYCHLE_STARTY_07: RychlyStart[] = [
  {
    id: 'vsetky',
    nazov: 'Všetky okná bytu',
    ikona: 'domov',
    vyskyty: [
      vs('okno', { miestnosti: { druh: 'soZnackou', znacky: ['obyvacka'] }, parametre: { typ: 'troj' }, mnozstvo: NAVRH }),
      vs('okno', { miestnosti: { druh: 'bezZnaciek', znacky: ['obyvacka'] }, parametre: { typ: 'dvoj' }, mnozstvo: NAVRH }),
      vs('montazOkien', { ak: S_OKNOM }),
    ],
    bezMiesta: 'Zákazka nemá miestnosť s oknom.',
    frazy: ['vymen vsetky okna', 'vsetky okna', 'nove okna', 'okna v celom byte'],
  },
  {
    id: 'izby',
    nazov: 'Okná v izbách',
    ikona: 'okno',
    vyskyty: [
      vs('okno', { miestnosti: { druh: 'soZnackou', znacky: ['obyvacka'] }, parametre: { typ: 'troj' }, mnozstvo: NAVRH }),
      vs('okno', { miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['obyvacka', 'mokra', 'kuchyna'] }, parametre: { typ: 'dvoj' }, mnozstvo: NAVRH }),
      vs('montazOkien', { ak: S_OKNOM }),
    ],
    bezMiesta: 'Zákazka nemá izbu s oknom.',
    frazy: ['okna v izbach', 'vymen okna v izbach'],
  },
]
