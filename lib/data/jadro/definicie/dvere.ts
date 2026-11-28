/**
 * Definícia konfigurátora 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §3.2, §5) – vstupné bezpečnostné dvere ako súprava,
 * interiérové dvere ako dve veci po miestnostiach (otočné so zárubňou a kľučkou, posuvné do púzdra s mušľou) a doprava.
 * Zdroj pre naplnenie Správy (`lib/data/jadro/naplnenie/dvere.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – položka cenníka `dvere`, aj nová kľučka `NOVE_POLOZKY_11`);
 * chýbajúca položka = riadok bez ceny. Sekcia riadku = sekcia položky cenníka (členenie Excelu: Vstupné dvere
 * bezpečnostné, Bezobložkové stavebné púzdro, Interiérové dvere, … posuvné do púzdra, Kovanie), sekcia kroku =
 * najčastejšia sekcia jeho riadkov. Názov riadku púzdra začína „Stavebné púzdro“ – súvislosť k12 dverí ho tak nájde
 * (položka firmy slovo „púzdro“ nemá). Čisté dáta bez DB – testy ich skladajú s vlastným prekladom názvov na id.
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

export const KOD_MODULU_11 = 'dvere'

/** Sekcie cenníka Dverí (Excel hárok Dvere) – záloha, keď položka sekciu nemá. */
export const SEKCIE_11 = {
  vstupne: 'Vstupné dvere bezpečnostné',
  puzdro: 'Bezobložkové stavebné púzdro',
  interierove: 'Interiérové dvere',
  posuvne: 'Interiérové dvere posuvné do púzdra',
  kovanie: 'Kovanie',
} as const

/** Názvy položiek cenníka 11 (firmy aj nová kľučka – `kat(…)`). */
export const POLOZKY_11 = {
  vstupne: 'Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2',
  zarubnaVstupna: 'Oceľová zárubňa pre dvere DPB2',
  bezpKlucka: 'Bezpečnostná kľučka',
  vlozka: 'Vložka obojstranná',
  prah: 'DREVENÝ PRAH',
  puzdro: 'Aktive Standard s prípravou na DTDL dvere do SDK priečky',
  kridlo: 'Interiérové dvere',
  zarubna: 'ZÁRUBŇA OBLÔŽKOVÁ',
  posuvne: 'Interiérové dvere posuvné do púzdra – KLASIK plné',
  musla: 'Kovanie – PR - Mušľa WC',
  doprava: 'Doprava',
  klucka: 'Kľučka interiérová s rozetami',
} as const

/** Položky 01, s ktorými sa porovnáva počet dverí (zhoda počtov J-N3-2). */
export const POLOZKY_01_DVERE = {
  interierove: 'Osadenie interiérových dverí',
  puzdro: 'Montáž stavebného púzdra',
  vstupne: 'Osadenie a nastavenie bezpečnostných dverí',
} as const

/** 1 nová položka cenníka (§5.2) – kľučka k otočným dverám, cena „príklad“ pri prirážke modulu 25 % (riadok inherit). */
export const NOVE_POLOZKY_11: readonly NovaPolozkaModulu[] = [
  { nazov: POLOZKY_11.klucka, mj: 'ks', sekcia: SEKCIE_11.kovanie, cena: { druh: 'priklad', nakup: '24', predaj: '30' }, udaje: { popis: 'kľučka s rozetami na kľúč / WC / vložku' } },
]

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const MAT: CastSablony = { material: true }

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

/** Definícia 11 nad odkazmi na cenník (`k.kat` – položky firmy aj nová kľučka, `k.sekcia` – sekcia položky). */
export function definiciaDvere(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const cena = (nazov: string): Cena => {
    const id = k.kat(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const sekcia = (nazov: string, zaloha: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? (NOVE_POLOZKY_11.find((p) => p.nazov === nazov)?.sekcia ?? zaloha) : s.slice(0, 200)
  }

  /** Súčasť: riadok s položkou cenníka (názov riadku = názov položky zo snímky), sekcia podľa položky. */
  function riadok(id: string, nazov: string, polozka: string, zaloha: string, x: Partial<Sucast> = {}): Sucast {
    return {
      id,
      nazov,
      nazovRiadku: [MAT],
      mj: null,
      sekcia: sekcia(polozka, zaloha),
      cena: cena(polozka),
      mnozstvo: { druh: 'hlavne' },
      zapnuta: true,
      upravitelna: false,
      ...x,
    }
  }

  // 1) Vstupné dvere – súprava bez miestnosti (dvere sú v byte jedny, pri vstupe), päť riadkov s prepínačom
  const V = SEKCIE_11.vstupne
  const vstupne = vec({
    id: 'vstupneDvere',
    nazov: 'Vstupné bezpečnostné dvere',
    ikona: 'zamok',
    mnozstvo: { druh: 'vypinac' },
    sucasti: [
      riadok('dvere', 'Dvere', POLOZKY_11.vstupne, V),
      riadok('zarubna', 'Zárubňa', POLOZKY_11.zarubnaVstupna, V),
      riadok('klucka', 'Bezpečnostná kľučka', POLOZKY_11.bezpKlucka, V),
      riadok('vlozka', 'Vložka', POLOZKY_11.vlozka, V),
      riadok('prah', 'Prah', POLOZKY_11.prah, V),
    ],
  })

  // 2) Otočné dvere – vec po miestnostiach, návrh do každej miestnosti s dverami so značkou izba (pravidlo 01)
  const I = SEKCIE_11.interierove
  const otocne = vec({
    id: 'otocne',
    nazov: 'Otočné dvere',
    ikona: 'dvere',
    tvary: ['dvere', 'dvere', 'dverí'],
    mnozstvo: kusyV({ znacka: 'izba' }, { kazda: true }),
    navrhMnozstva: {
      text: 'Do každej izby, kuchyne, kúpeľne a WC',
      velicina: 'miestnostiSDverami',
      znacka: 'izba',
      slova: ['do kazdej izby', 'do vsetkych izieb', 'do izieb'],
    },
    sucasti: [
      riadok('dvere', 'Dverné krídlo', POLOZKY_11.kridlo, I, { nazovRiadku: [MAT, M] }),
      riadok('zarubna', 'Zárubňa', POLOZKY_11.zarubna, I, { nazovRiadku: [MAT, M] }),
      riadok('klucka', 'Kľučka', POLOZKY_11.klucka, I, { nazovRiadku: [MAT, M] }),
    ],
  })

  // 3) Posuvné dvere do púzdra – vec po miestnostiach (prvý kus do kúpeľne, inak WC), púzdro ako voľba s cenou
  const P = SEKCIE_11.posuvne
  const puzdro = k.kat(POLOZKY_11.puzdro)
  const posuvne = vec({
    id: 'posuvne',
    nazov: 'Posuvné dvere do púzdra',
    ikona: 'posuv',
    tvary: ['posuvné dvere', 'posuvné dvere', 'posuvných dverí'],
    mnozstvo: kusyV({ znacka: 'kupelna' }, { znacka: 'wc' }, { kazda: true }),
    parametre: [
      {
        typ: 'cena',
        id: 'typPuzdra',
        nazov: 'Stavebné púzdro',
        podmienka: null,
        predvolena: 'sdk',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iné púzdro', znacky: [] },
        // cenu nesie mapa súčasti „Stavebné púzdro“ – voľba je bez položky cenníka
        volby: [vCena('sdk', 'Do sadrokartónu (Aktive Standard)', { kratko: 'do sadrokartónu', neutralna: true })],
      },
    ],
    sucasti: [
      riadok('puzdro', 'Stavebné púzdro', POLOZKY_11.puzdro, SEKCIE_11.puzdro, {
        nazovRiadku: ['Stavebné púzdro ', MAT, M],
        cena: { druh: 'podlaParametra', parameter: 'typPuzdra', volby: puzdro === null ? {} : ({ sdk: puzdro } satisfies Record<string, Uuid>), pravidlo: null, inak: null },
      }),
      riadok('dvere', 'Posuvné krídlo', POLOZKY_11.posuvne, P, { nazovRiadku: [MAT, M] }),
      riadok('musla', 'Mušľa', POLOZKY_11.musla, SEKCIE_11.kovanie, { nazovRiadku: [MAT, M] }),
      // vzor ju má aj pri „bezobložkovom“ púzdre – ponúka sa v „Ešte sa hodí“, aby ju nikto neodklikával
      riadok('zarubna', 'Obložková zárubňa', POLOZKY_11.zarubna, I, { nazovRiadku: [MAT, M], zapnuta: false, cip: 'Obložková zárubňa' }),
    ],
  })

  // 4) Doprava – hlavný riadok (vypínač), sekcia Kovanie ako v cenníku firmy
  const doprava: Dlazdica = {
    id: 'doprava',
    nazov: 'Doprava',
    ikona: 'auto',
    mj: 'ks',
    sekcia: sekcia(POLOZKY_11.doprava, SEKCIE_11.kovanie),
    nazovHlavnej: 'Doprava',
    mnozstvo: { druh: 'vypinac' },
    cena: cena(POLOZKY_11.doprava),
    parametre: [],
    sucasti: [],
    nazovRiadku: [MAT],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
  }

  const z01 = (podmienka: NonNullable<Odporucanie['zKonfiguratora']>['podmienka']) => ({ modul: 'stavba-praca', podmienka })
  const odporucanieVstupnych: Odporucanie = {
    podmienka: { nie: { dlazdica: 'vstupneDvere' } },
    zKonfiguratora: z01({ niektora: [{ dlazdica: 'bezpDvere' }, { dlazdica: 'vchodDem' }] }),
    text: 'V Stavbe – práca sa osádzajú nové vchodové dvere – samotné dvere sa rátajú tu.',
    dlazdica: 'vstupneDvere',
    tlacidlo: 'Pridať vstupné dvere',
  }
  const odporucanieInterierovych: Odporucanie = {
    podmienka: { vsetky: [{ nie: { dlazdica: 'otocne' } }, { nie: { dlazdica: 'posuvne' } }] },
    zKonfiguratora: z01({ dlazdica: 'intDvere' }),
    text: 'V Stavbe – práca sa osádzajú interiérové dvere – samotné dvere a zárubne sa rátajú tu.',
    dlazdica: 'otocne',
    vyskyt: vs('otocne', { mnozstvo: NAVRH }),
    tlacidlo: 'Pridať dvere podľa miestností',
  }
  const odporucaniePosuvnych: Odporucanie = {
    podmienka: { nie: { dlazdica: 'posuvne' } },
    zKonfiguratora: z01({ dlazdica: 'puzdro' }),
    text: 'V Stavbe – práca sa montuje stavebné púzdro – posuvné dvere do neho sa rátajú tu.',
    dlazdica: 'posuvne',
    tlacidlo: 'Pridať posuvné dvere',
  }
  const odporucanieDopravy: Odporucanie = {
    podmienka: { vsetky: [{ niektora: [{ krok: 'vstupne' }, { krok: 'interierove' }] }, { nie: { dlazdica: 'doprava' } }] },
    text: 'K dodávke dverí sa ráta doprava.',
    dlazdica: 'doprava',
  }

  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'vlastnaPraca' | 'odporucania'> & Partial<Krok>, zaloha: string): Krok => ({
    sekcia: (najcastejsiaSekcia(x.dlazdice) ?? zaloha).slice(0, 200),
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
    ...x,
  })

  // zhody počtov s osadením v 01 („Interiérové dvere – tu 6, v Stavbe – práca 3.“) – iba tie, ktorých položku 01 má
  const zhoda = (id: string, nazov: string, dlazdice: string[], polozka: string, dlazdicaTam: string): ZhodaPoctov[] => {
    const tam = k.kat(polozka, 'stavba-praca')
    return tam === null ? [] : [{ id, nazov, dlazdice, modul: 'stavba-praca', polozky: [tam], dlazdicaTam }]
  }
  const zhodyPoctov = [
    ...zhoda('interierove', 'Interiérové dvere', ['otocne', 'posuvne'], POLOZKY_01_DVERE.interierove, 'intDvere'),
    ...zhoda('puzdra', 'Stavebné púzdra', ['posuvne'], POLOZKY_01_DVERE.puzdro, 'puzdro'),
    ...zhoda('vstupne', 'Vstupné dvere', ['vstupneDvere'], POLOZKY_01_DVERE.vstupne, 'bezpDvere'),
  ]

  return {
    format: 1,
    modulKod: KOD_MODULU_11,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'vstupne', nazov: 'Vstupné dvere', otazka: 'Budú nové vstupné dvere?', dlazdice: [vstupne], odporucania: [odporucanieVstupnych] }, SEKCIE_11.vstupne),
      krok(
        { id: 'interierove', nazov: 'Interiérové dvere', otazka: 'Aké dvere pôjdu do miestností?', dlazdice: [otocne, posuvne], odporucania: [odporucanieInterierovych, odporucaniePosuvnych] },
        SEKCIE_11.interierove,
      ),
      krok({ id: 'zaver', nazov: 'Na záver', otazka: 'Čo ešte patrí k dverám?', dlazdice: [doprava], odporucania: [odporucanieDopravy] }, SEKCIE_11.kovanie),
    ],
    rychleStarty: RYCHLE_STARTY_11,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
    ...(zhodyPoctov.length > 0 ? { zhodyPoctov } : {}),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§3.2)
// ---------------------------------------------------------------------------------------------------------------

export const RYCHLE_STARTY_11: RychlyStart[] = [
  {
    id: 'byt',
    nazov: 'Celý byt',
    ikona: 'domov',
    vyskyty: [vs('vstupneDvere'), vs('otocne', { mnozstvo: NAVRH }), vs('doprava')],
    frazy: ['dvere v celom byte', 'vsetky dvere', 'dvere do celeho bytu'],
  },
  {
    id: 'interierove',
    nazov: 'Iba interiérové dvere',
    ikona: 'dvere',
    vyskyty: [vs('otocne', { mnozstvo: NAVRH }), vs('doprava', { ak: { dlazdica: 'otocne' } })],
    bezMiesta: 'Zákazka nemá izbu, kuchyňu, kúpeľňu ani WC.',
    frazy: ['interierove dvere', 'vsetky interierove dvere'],
  },
  { id: 'vstupne', nazov: 'Iba vstupné dvere', ikona: 'zamok', vyskyty: [vs('vstupneDvere'), vs('doprava')] },
]
