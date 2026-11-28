/**
 * Definícia konfigurátora 12 Drez, batéria a vybavenie kuchyne (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §4) – rozpočtár
 * povie, aký drez, batéria a kôš pôjdu do kuchyne; montáž sa tu neráta (drez a batériu montuje inštalatér v 03, kôš
 * stolár s linkou v 13). Zdroj pre naplnenie (`lib/data/jadro/naplnenie/drez.ts`) – revízia 1.
 *
 * Tri veci po miestnostiach (vzor 03 umývadlo / radiátor): kus do kuchyne (inak „Inde“), typ čipmi s cenou naživo,
 * cenu nesie súčasť (vec bez hlavného riadku). Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – aj nové
 * položky `NOVE_POLOZKY_12`); chýbajúca položka = voľba bez ceny. Čisté dáta bez DB.
 */
import type { CastSablony, DefiniciaKonfiguratora, Dlazdica, Krok, Odporucanie, ParameterCeny, RychlyStart, Sucast, VolbaCeny, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'

export const KOD_MODULU_12 = 'drez-bateria-a-vybavenie-kuchyne'

/** Jediná sekcia cenníka modulu (Excel hárok „Drez a bateria“). */
export const SEKCIA_12 = 'Drez, batéria a vybavenie kuchyne'

/** Názvy položiek cenníka 12 firmy (`kat(…)`). */
export const POLOZKY_12 = {
  granit: 'Drez s vaničkou vľavo',
  okno: 'Vodovodná batéria pod okno',
  kos: 'Košový systém s krytom',
  nerez: 'Drez nerezový jednodrez s odkvapom',
  stojankova: 'Drezová batéria stojanková páková',
  sprska: 'Drezová batéria s vyťahovacou sprškou',
} as const

/** 3 nové položky s cenou „príklad“ (§7.2) – predaj = nákup × 1,2 (prirážka modulu), bez vlastnej prirážky. */
export const NOVE_POLOZKY_12: readonly NovaPolozkaModulu[] = [
  { nazov: POLOZKY_12.nerez, mj: 'ks', sekcia: SEKCIA_12, cena: { druh: 'priklad', nakup: '85', predaj: '102' }, udaje: { popis: 'nerez', rozmer: '860 x 500' } },
  { nazov: POLOZKY_12.stojankova, mj: 'ks', sekcia: SEKCIA_12, cena: { druh: 'priklad', nakup: '75', predaj: '90' }, udaje: { popis: 'chróm' } },
  { nazov: POLOZKY_12.sprska, mj: 'ks', sekcia: SEKCIA_12, cena: { druh: 'priklad', nakup: '140', predaj: '168' }, udaje: { popis: 'chróm' } },
]

const MAT: CastSablony = { material: true }
const M: CastSablony = { miestnosti: true }

function volba(id: string, nazov: string, kratko: string | null = null): VolbaCeny {
  // cenu nesie mapa súčasti (vec bez hlavného riadku) – voľby sú bez položky cenníka
  return { id, nazov, kratko, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
}

export function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

/** Definícia 12 s odkazmi na cenník podľa `k`. */
export function definiciaDrez(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const sekcia = (nazov: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? SEKCIA_12 : s.slice(0, 200)
  }
  /** Mapa voľba → položka cenníka (chýbajúca položka = voľba bez ceny). */
  const mapa = (volby: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(volby).flatMap(([v, nazov]) => {
      const id = k.kat(nazov)
      return id === null ? [] : [[v, id]]
    }))

  /** Súčasť = výrobok z cenníka: názov riadku = názov položky (vlastná voľba = jej názov) a miestnosti. */
  function vyrobok(id: string, nazov: string, polozka: string, cena: Sucast['cena']): Sucast {
    return { id, nazov, nazovRiadku: [MAT, M], mj: null, sekcia: sekcia(polozka), cena, mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false }
  }

  function vec(id: string, nazov: string, ikona: string, parametre: ParameterCeny[], sucast: Sucast): Dlazdica {
    return {
      id,
      nazov,
      ikona,
      mj: 'ks',
      sekcia: null,
      nazovHlavnej: nazov,
      mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kuchyna' }] },
      cena: { druh: 'ziadna' },
      bezHlavnehoRiadku: true,
      parametre,
      sucasti: [sucast],
      nazovRiadku: [nazov],
      opakovanie: null,
      skupinaMiestnosti: null,
      odpocty: [],
      navrhMnozstva: null,
      novyVyskyt: {},
    }
  }

  const typ = (nazov: string, predvolena: string, vlastna: string, volby: VolbaCeny[]): ParameterCeny => ({
    typ: 'cena',
    id: 'typ',
    nazov,
    podmienka: null,
    predvolena,
    pravidlo: null,
    ukazCenu: true,
    vlastna: { druh: 'nazovCena', text: vlastna, znacky: [] },
    // typ sa dá povedať agentovi („pridaj nerezový drez“, J-N3-6 / U18)
    vPrikaze: true,
    volby,
  })

  const drez = vec(
    'drez',
    'Drez',
    'drez',
    [typ('Drez', 'granit', 'iný drez', [volba('granit', 'Granitový s malou vaničkou, 100 × 51 cm', 'granitový drez'), volba('nerez', 'Nerezový jednodrez s odkvapom', 'nerezový drez')])],
    vyrobok('drez', 'Drez', POLOZKY_12.granit, { druh: 'podlaParametra', parameter: 'typ', volby: mapa({ granit: POLOZKY_12.granit, nerez: POLOZKY_12.nerez }), pravidlo: null, inak: null }),
  )
  // predvolená je všeobecný typ (S3) – „Sklopná pod okno“ je typ z jedného bytu (drez pod oknom), ostáva voľbou
  const bateria = vec(
    'bateria',
    'Batéria',
    'bateria',
    [
      typ('Batéria', 'stojankova', 'iná batéria', [
        volba('stojankova', 'Stojanková páková', 'stojanková batéria'),
        volba('sprska', 'S vyťahovacou sprškou', 'batéria so sprškou'),
        volba('okno', 'Sklopná pod okno', 'batéria pod okno'),
      ]),
    ],
    vyrobok('bateria', 'Batéria', POLOZKY_12.okno, {
      druh: 'podlaParametra',
      parameter: 'typ',
      volby: mapa({ stojankova: POLOZKY_12.stojankova, sprska: POLOZKY_12.sprska, okno: POLOZKY_12.okno }),
      pravidlo: null,
      inak: null,
    }),
  )
  const idKosa = k.kat(POLOZKY_12.kos)
  const kos = vec('kos', 'Odpadkový kôš pod drez', 'sut', [], vyrobok('kos', 'Košový systém', POLOZKY_12.kos, idKosa === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: idKosa }))

  const odporucania: Odporucanie[] = [
    {
      podmienka: { vsetky: [{ nie: { dlazdica: 'drez' } }, { nie: { dlazdica: 'bateria' } }] },
      zKonfiguratora: { modul: 'zdravotechnika', podmienka: { dlazdica: 'drez' } },
      text: 'V Zdravotechnike sa montuje kuchynský drez – drez a batéria sa rátajú tu.',
      dlazdica: 'drez',
      aj: [vs('bateria')],
      tlacidlo: 'Pridať drez a batériu',
    },
    {
      podmienka: { nie: { dlazdica: 'drez' } },
      zKonfiguratora: { modul: 'vstavany-nabytok', podmienka: { dlazdica: 'linka' } },
      text: 'Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.',
      dlazdica: 'drez',
      aj: [vs('bateria'), vs('kos')],
    },
    { podmienka: { vsetky: [{ dlazdica: 'drez' }, { nie: { dlazdica: 'kos' } }] }, text: 'K drezu sa zvyčajne hodí odpadkový kôš do skrinky.', dlazdica: 'kos' },
  ]

  const krok: Krok = {
    id: 'drez',
    nazov: 'Drez a batéria',
    otazka: 'Čo pôjde ku kuchynskému drezu?',
    sekcia: sekcia(POLOZKY_12.granit),
    dlazdice: [drez, bateria, kos],
    detaily: null,
    odporucania,
    vlastnaPraca: true,
  }

  return {
    format: 1,
    modulKod: KOD_MODULU_12,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [krok],
    rychleStarty: RYCHLE_STARTY_12,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

/** Rýchle štarty (§4.3): predvolené voľby, kus do kuchyne (bez nej „Inde“ – štart sa nestíši). */
export const RYCHLE_STARTY_12: RychlyStart[] = [
  {
    id: 'vsetko',
    nazov: 'Kuchynský drez so všetkým',
    ikona: 'drez',
    vyskyty: [vs('drez'), vs('bateria'), vs('kos')],
    frazy: ['kuchynsky drez so vsetkym', 'drez so vsetkym', 'drez s bateriou'],
  },
  { id: 'bateria', nazov: 'Iba batéria', ikona: 'bateria', vyskyty: [vs('bateria')], frazy: ['iba bateriu', 'len bateriu'] },
]
