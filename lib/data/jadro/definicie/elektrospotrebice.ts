/**
 * Definícia konfigurátora 14 Elektrospotrebiče (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §5) – rozpočtár povie, ktoré
 * spotrebiče pôjdu do kuchyne a kúpeľne (každý je vec po miestnostiach s čipom modelu a „+ iný model“) a či sa ráta
 * vynáška a doprava. Zdroj pre naplnenie (`lib/data/jadro/naplnenie/elektrospotrebice.ts`) – revízia 1.
 *
 * Spotrebič = vec bez hlavného riadku (vzor 03 umývačka, práčka), cenu nesie súčasť podľa parametra „Model“; voľba
 * modelu je text za „ – “ v názve položky, aby čip nemal celý názov. Vynáška a doprava je dlaždica s vypínačom
 * a hlavným riadkom. Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – aj nové položky `NOVE_POLOZKY_14`).
 */
import type { CastSablony, DefiniciaKonfiguratora, Dlazdica, Krok, MiestoKusu, Odporucanie, RychlyStart, VolbaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { vs } from './drez'

export const KOD_MODULU_14 = 'elektrospotrebice'

/** Jediná sekcia cenníka modulu (Excel hárok „Elektrospotrebiče“). */
export const SEKCIA_14 = 'Elektrospotrebiče'

/** Názvy položiek cenníka 14 firmy a nových položiek (`kat(…)`). */
export const POLOZKY_14 = {
  umyvacka45: 'Vstavaná umývačka riadu 45 – Electrolux EEG62310L',
  pracka: 'Vstavaná práčka – Electrolux EW7W368SI',
  odsavac: 'Odsávač pár – Electrolux LFG516X',
  rura: 'Zabudovateľná rúra – Electrolux EOF3H50BK',
  doska: 'Indukčný varný panel – Electrolux LIR60433B',
  chladnicka: 'Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S',
  vynaska: 'Vynáška a doprava',
  umyvacka60: 'Vstavaná umývačka riadu 60 cm',
  mikrovlnka: 'Vstavaná mikrovlnná rúra',
  susicka: 'Sušička bielizne s tepelným čerpadlom',
} as const

/** 3 nové položky s cenou „príklad“ (§7.2) – predaj = nákup × 1,25 (prirážka modulu), bez údajov. */
export const NOVE_POLOZKY_14: readonly NovaPolozkaModulu[] = [
  { nazov: POLOZKY_14.umyvacka60, mj: 'ks', sekcia: SEKCIA_14, cena: { druh: 'priklad', nakup: '420', predaj: '525' } },
  { nazov: POLOZKY_14.mikrovlnka, mj: 'ks', sekcia: SEKCIA_14, cena: { druh: 'priklad', nakup: '230', predaj: '287.5' } },
  { nazov: POLOZKY_14.susicka, mj: 'ks', sekcia: SEKCIA_14, cena: { druh: 'priklad', nakup: '480', predaj: '600' } },
]

const MAT: CastSablony = { material: true }
const M: CastSablony = { miestnosti: true }

function volba(id: string, nazov: string): VolbaCeny {
  // cenu nesie mapa súčasti (vec bez hlavného riadku) – voľby sú bez položky cenníka
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
}

/** Definícia 14 s odkazmi na cenník podľa `k`. */
export function definiciaElektrospotrebice(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const sekcia = (nazov: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? SEKCIA_14 : s.slice(0, 200)
  }

  /** Spotrebič: vec s kusom do miestnosti so značkou, čip „Model“ (voľba → položka), „+ iný model“. */
  function spotrebic(id: string, nazov: string, ikona: string, miesto: MiestoKusu, modely: [string, string, string][], predvolena: string): Dlazdica {
    const volby: Record<string, string> = {}
    for (const [v, , polozka] of modely) {
      const kat = k.kat(polozka)
      if (kat !== null) volby[v] = kat
    }
    return {
      id,
      nazov,
      ikona,
      mj: 'ks',
      sekcia: null,
      nazovHlavnej: nazov,
      mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [miesto] },
      cena: { druh: 'ziadna' },
      bezHlavnehoRiadku: true,
      parametre: [
        {
          typ: 'cena',
          id: 'model',
          nazov: 'Model',
          podmienka: null,
          predvolena,
          pravidlo: null,
          ukazCenu: true,
          vlastna: { druh: 'nazovCena', text: 'iný model', znacky: [] },
          // viac modelov = model sa dá povedať agentovi („pridaj umývačku 45 cm“, J-N3-6 / U18)
          ...(modely.length > 1 ? { vPrikaze: true as const } : {}),
          volby: modely.map(([v, text]) => volba(v, text)),
        },
      ],
      sucasti: [
        {
          id: 'spotrebic',
          nazov,
          nazovRiadku: [MAT, M],
          mj: null,
          sekcia: sekcia(modely[0]![2]),
          cena: { druh: 'podlaParametra', parameter: 'model', volby, pravidlo: null, inak: null },
          mnozstvo: { druh: 'hlavne' },
          zapnuta: true,
          upravitelna: false,
        },
      ],
      nazovRiadku: [nazov],
      opakovanie: null,
      skupinaMiestnosti: null,
      odpocty: [],
      navrhMnozstva: null,
      novyVyskyt: {},
    }
  }

  const KUCHYNA: MiestoKusu = { znacka: 'kuchyna' }
  const KUPELNA: MiestoKusu = { znacka: 'kupelna' }
  const P = POLOZKY_14

  const umyvacka = spotrebic(
    'umyvacka',
    'Umývačka riadu',
    'umyvacka',
    KUCHYNA,
    [
      ['v60', 'Vstavaná 60 cm', P.umyvacka60],
      ['v45', 'Vstavaná 45 cm – Electrolux EEG62310L', P.umyvacka45],
    ],
    'v60',
  )
  const rura = spotrebic('rura', 'Rúra na pečenie', 'pec', KUCHYNA, [['el', 'Electrolux EOF3H50BK', P.rura]], 'el')
  const doska = spotrebic('doska', 'Indukčná varná doska', 'doska', KUCHYNA, [['el', 'Electrolux LIR60433B', P.doska]], 'el')
  const odsavac = spotrebic('odsavac', 'Odsávač pár', 'odsavac', KUCHYNA, [['el', 'Electrolux LFG516X', P.odsavac]], 'el')
  const chladnicka = spotrebic('chladnicka', 'Chladnička s mrazničkou', 'chladnicka', KUCHYNA, [['el', 'Vstavaná – Electrolux ENS6TE19S', P.chladnicka]], 'el')
  const mikrovlnka = spotrebic('mikrovlnka', 'Mikrovlnná rúra', 'mikrovlnka', KUCHYNA, [['vstavana', 'Vstavaná', P.mikrovlnka]], 'vstavana')
  const pracka = spotrebic('pracka', 'Práčka', 'pracka', KUPELNA, [['el', 'Vstavaná – Electrolux EW7W368SI', P.pracka]], 'el')
  const susicka = spotrebic('susicka', 'Sušička bielizne', 'susicka', KUPELNA, [['tc', 'S tepelným čerpadlom', P.susicka]], 'tc')

  const idVynasky = k.kat(P.vynaska)
  const vynaska: Dlazdica = {
    id: 'vynaska',
    nazov: 'Vynáška a doprava',
    ikona: 'auto',
    mj: 'set',
    sekcia: sekcia(P.vynaska),
    nazovHlavnej: 'Vynáška a doprava',
    mnozstvo: { druh: 'vypinac' },
    cena: idVynasky === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: idVynasky },
    parametre: [],
    sucasti: [],
    nazovRiadku: [MAT],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
  }

  /** Odporúčanie veci, ktorú iný konfigurátor zapája („– ak ju dodávate, pridajte ju aj sem“). */
  const zInych = (dlazdica: string, modul: string, tam: string, text: string): Odporucanie => ({
    podmienka: { nie: { dlazdica } },
    zKonfiguratora: { modul, podmienka: { dlazdica: tam } },
    text,
    dlazdica,
    tlacidlo: 'Pridať',
  })

  const krok = (x: Pick<Krok, 'id' | 'nazov' | 'otazka' | 'dlazdice' | 'odporucania'> & Partial<Krok>): Krok => ({ sekcia: sekcia(P.rura), detaily: null, vlastnaPraca: true, ...x })

  return {
    format: 1,
    modulKod: KOD_MODULU_14,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({
        id: 'kuchyna',
        nazov: 'Kuchyňa',
        otazka: 'Aké spotrebiče pôjdu do kuchyne?',
        dlazdice: [umyvacka, rura, doska, odsavac, chladnicka, mikrovlnka],
        odporucania: [
          zInych('umyvacka', 'zdravotechnika', 'umyvacka', 'V Zdravotechnike sa zapája umývačka riadu – ak ju dodávate, pridajte ju aj sem.'),
          zInych('doska', 'elektroinstalacia', 'doska', 'V Elektroinštalácii sa zapája indukčná varná doska – ak ju dodávate, pridajte ju aj sem.'),
        ],
      }),
      krok({
        id: 'kupelna',
        nazov: 'Kúpeľňa',
        otazka: 'Bude v kúpeľni práčka alebo sušička?',
        dlazdice: [pracka, susicka],
        odporucania: [zInych('pracka', 'zdravotechnika', 'pracka', 'V Zdravotechnike sa zapája práčka – ak ju dodávate, pridajte ju aj sem.')],
      }),
      krok({
        id: 'doprava',
        nazov: 'Doprava',
        otazka: 'Ako sa spotrebiče dostanú do bytu?',
        dlazdice: [vynaska],
        vlastnaPraca: false,
        odporucania: [
          {
            podmienka: { vsetky: [{ niektora: [{ krok: 'kuchyna' }, { krok: 'kupelna' }] }, { nie: { dlazdica: 'vynaska' } }] },
            text: 'So spotrebičmi sa ráta vynáška a doprava.',
            dlazdica: 'vynaska',
          },
        ],
      }),
    ],
    rychleStarty: RYCHLE_STARTY_14,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

/** Rýchle štarty (§5.3) – každý pridá aj vynášku a dopravu (jedným klikom celá zákazka). */
export const RYCHLE_STARTY_14: RychlyStart[] = [
  {
    id: 'kuchyna',
    nazov: 'Kuchyňa – všetky spotrebiče',
    ikona: 'doska',
    vyskyty: [vs('umyvacka'), vs('rura'), vs('doska'), vs('odsavac'), vs('chladnicka'), vs('vynaska')],
    frazy: ['vsetky spotrebice do kuchyne', 'spotrebice do kuchyne', 'kuchyna vsetky spotrebice'],
  },
  { id: 'varenie', nazov: 'Iba varná doska a rúra', ikona: 'pec', vyskyty: [vs('doska'), vs('rura'), vs('vynaska')], frazy: ['iba varnu dosku a ruru'] },
  // bez frázy – „pridaj práčku do kúpeľne“ ostáva pravidlu vecí (vynášku nepridá)
  { id: 'pracka', nazov: 'Práčka do kúpeľne', ikona: 'pracka', vyskyty: [vs('pracka'), vs('vynaska')] },
]
