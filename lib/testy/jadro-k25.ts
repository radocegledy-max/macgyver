/**
 * Malé testovacie definície pre polia kola k25 (docs/KOLO-K25.md R3 – R7) na číslach zadávateľa (K25 ukážka
 * „Materiál zo spotreby“): práce 01 s hrúbkou číslom (Poter 3 – 8 cm, Nivelizácia 1 – 10 mm) a SDK strop, materiál 02
 * so spotrebou × číslo pri práci, celými vrecami, profilmi v bm z rastra a cenou z cenníka dodávateľa ako nákup,
 * kúrenie 03 s radiátorom podľa výkonu (objem × W na m³). Nie sú to seed definície – tie sa v kole nemenia.
 */
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  KonfigModulu,
  Krok,
  Parameter,
  PravidloSpotreby,
  SnimkaCeny,
  Sucast,
  Uuid,
  Vyskyt,
  ZdrojPrac,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { dlazdicaK17, sucastK17, volbaK17 } from './jadro-k17'

/** Pevné id položky cenníka testovacích definícií k25 (`k25(1)` …). */
export function k25(n: number): Uuid {
  return `00000000-0000-4000-8025-${String(n).padStart(12, '0')}`
}

/** Položky cenníka: názov → id. */
export const KATALOG_K25 = {
  estrich: k25(1),
  nivelacka: k25(2),
  ud: k25(3),
  paska: k25(4),
  cd: k25(5),
  zaves: k25(6),
  platna: k25(7),
  r700: k25(8),
  r1000: k25(9),
  r1400: k25(10),
  r2000: k25(11),
  pracaPoter: k25(12),
  pracaNivelacia: k25(13),
  pracaSdk: k25(14),
} as const

/** Id revízií (testovacie). */
export const DEFINICIA_K25_01_ID = 'a2a2a2a2-2501-4501-8501-a2a2a2a2a2a2'
export const DEFINICIA_K25_02_ID = 'a2a2a2a2-2502-4502-8502-a2a2a2a2a2a2'
export const DEFINICIA_K25_03_ID = 'a2a2a2a2-2503-4503-8503-a2a2a2a2a2a2'

const TEXTY = { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti' }

function krok(id: string, nazov: string, dlazdice: Dlazdica[]): Krok {
  return { id, nazov, otazka: `${nazov}?`, sekcia: nazov, dlazdice, detaily: null, odporucania: [], vlastnaPraca: false }
}

/** Práca z miestností (jeden člen) s cenou z cenníka. */
function praca(id: string, nazov: string, velicina: 'podlaha' | 'strop', katalog: Uuid, parametre: Parameter[] = []): Dlazdica {
  return dlazdicaK17({
    id,
    nazov,
    mj: 'm²',
    mnozstvo: { druh: 'miestnosti', cleny: [{ id: velicina, velicina, parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null },
    cena: { druh: 'katalog', katalog },
    parametre,
    nazovRiadku: [nazov, { miestnosti: true }],
  })
}

/** Hrúbka číslom s rozsahom (R5). */
function hrubka(jednotka: string, predvolene: string, min: string, max: string): Parameter {
  return { typ: 'cislo', id: 'hrubka', nazov: 'Hrúbka', podmienka: null, jednotka, predvolene, popis: 'hrúbka vrstvy', min, max }
}

/** Testovacia definícia 01 (stavba-praca): Poter, Nivelizácia s hrúbkou číslom, SDK strop. */
export function definiciaK25Prace(): DefiniciaKonfiguratora {
  const K = KATALOG_K25
  return {
    format: 1,
    modulKod: 'stavba-praca',
    texty: { ...TEXTY },
    kroky: [
      krok('podlahy', 'Podlahy', [praca('poter', 'Poter', 'podlaha', K.pracaPoter, [hrubka('cm', '5', '3', '8')]), praca('nivelacia', 'Nivelizácia', 'podlaha', K.pracaNivelacia, [hrubka('mm', '3', '1', '10')])]),
      krok('stropy', 'Stropy', [praca('sdk', 'SDK strop', 'strop', K.pracaSdk)]),
    ],
    rychleStarty: [],
  }
}

const rezerva: Parameter = {
  typ: 'rezerva',
  id: 'rezerva',
  nazov: 'Rezerva',
  podmienka: null,
  predvolena: 'r10',
  volby: [
    { id: 'r0', nazov: '0 %', kratko: null, nazovVRiadku: null, neutralna: true, znacky: [], percento: '0' },
    { id: 'r10', nazov: '10 %', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], percento: '10' },
  ],
}

/** Pravidlo spotreby s predvolenými poľami. */
export function spotrebaK25(x: Partial<PravidloSpotreby> & Pick<PravidloSpotreby, 'zaklad' | 'spotreba' | 'jednotka'>): PravidloSpotreby {
  return { druh: 'spotreba', delit: false, variant: null, nasobky: [], navyse: null, zaVyskyt: false, rezerva: false, balenie: null, odporucane: [], ...x }
}

function riadok(id: string, nazov: string, katalog: Uuid, mj: string, mnozstvo: PravidloSpotreby): Sucast {
  return sucastK17(id, nazov, katalog, { mj, nazovRiadku: [{ material: true }], mnozstvo })
}

function skupina(id: string, nazov: string, dlazdica: string, sucasti: Sucast[]): Dlazdica {
  return dlazdicaK17({ id, nazov, mj: 'm²', mnozstvo: { druh: 'zPrace', modul: 'stavba-praca', dlazdica, ak: null }, parametre: [rezerva], sucasti, nazovRiadku: [nazov] })
}

/** Testovacia definícia 02 (stavba-material): poter a nivelačka zo spotreby × hrúbka, SDK strop z rastra, cenník ako nákup. */
export function definiciaK25Material(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  const K = KATALOG_K25
  const podlaha = { druh: 'miestnosti', velicina: 'podlaha', vyber: null } as const
  const poter = skupina('mat-poter', 'Materiál na poter', 'poter', [
    riadok('estrich', 'Poter', K.estrich, 'vrece', spotrebaK25({ zaklad: podlaha, spotreba: '20', jednotka: 'kg', nasobky: [{ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'cm' }], rezerva: true, balenie: '25' })),
  ])
  const nivelacia = skupina('mat-nivelacia', 'Materiál na nivelizáciu', 'nivelacia', [
    riadok('nivelacka', 'Nivelačná hmota', K.nivelacka, 'vrece', spotrebaK25({ zaklad: podlaha, spotreba: '1.7', jednotka: 'kg', nasobky: [{ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'mm' }], rezerva: true, balenie: '25' })),
  ])
  const raster = (smer: 'dlhsia' | 'kratsia', rozostup: string, meria: 'dlzka' | 'body') =>
    ({ druh: 'raster', smer, rozostup, odSteny: '0.1', meria, ...(meria === 'body' ? { rozostupBodov: '0.8' } : {}) }) as const
  const sdk = skupina('mat-sdk', 'Materiál na SDK strop', 'sdk', [
    riadok('ud', 'UD profil', K.ud, 'bm', spotrebaK25({ zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: null }, spotreba: '1', jednotka: 'm', balenie: '3', riadokV: 'jednotke' })),
    riadok('paska', 'Páska pod profil', K.paska, 'rol', spotrebaK25({ zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: null }, spotreba: '1', jednotka: 'm', balenie: '30' })),
    riadok('cd-hlavne', 'CD profil hlavný', K.cd, 'bm', spotrebaK25({ zaklad: raster('dlhsia', '0.5', 'dlzka'), spotreba: '1', jednotka: 'm', balenie: '4', riadokV: 'jednotke' })),
    riadok('cd-priecne', 'CD profil priečny', K.cd, 'bm', spotrebaK25({ zaklad: raster('kratsia', '0.8', 'dlzka'), spotreba: '1', jednotka: 'm', balenie: '4', riadokV: 'jednotke' })),
    riadok('zavesy', 'Závesy', K.zaves, 'ks', spotrebaK25({ zaklad: raster('kratsia', '0.8', 'body'), spotreba: '1', jednotka: 'ks' })),
    riadok('platne', 'Sadrokartónová platňa', K.platna, 'platňa', spotrebaK25({ zaklad: { druh: 'miestnosti', velicina: 'strop', vyber: null }, spotreba: '1', jednotka: 'm²', rezerva: true, balenie: '2.4' })),
  ])
  return {
    format: 1,
    modulKod: 'stavba-material',
    texty: { ...TEXTY, vlastnaPraca: 'Vlastný materiál' },
    kroky: [krok('podlahy', 'Podlahy', [poter, nivelacia]), krok('stropy', 'Stropy', [sdk])],
    rychleStarty: [{ id: 'vsetko', nazov: 'Materiál ku všetkým prácam', ikona: 'ikona', vyskyty: [], vsetkyZPrace: { znacka: null } }],
    cennikAkoNakup: true,
    ...zmena,
  }
}

/** Testovacia definícia 03 (zdravotechnika): radiátor podľa výkonu z objemu miestnosti, W na m³ s návrhmi. */
export function definiciaK25Kurenie(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  const K = KATALOG_K25
  const volby = [
    volbaK17('r700', 'Doskový 22 600 × 700', null),
    volbaK17('r1000', 'Doskový 22 600 × 1000', null),
    volbaK17('r1400', 'Doskový 22 600 × 1400', null),
    volbaK17('r2000', 'Doskový 22 600 × 2000', null),
  ]
  const radiator = dlazdicaK17({
    id: 'radiator',
    nazov: 'Radiátor',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ okno: true }] },
    bezHlavnehoRiadku: true,
    opakovanie: { pridatText: 'ďalší radiátor' },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Typ',
        podmienka: null,
        volby,
        predvolena: 'r1000',
        pravidlo: null,
        ukazCenu: false,
        vlastna: null,
        podlaPlochy: {
          velicina: 'vykon',
          pasma: [
            { do: '1100', volba: 'r700' },
            { do: '1600', volba: 'r1000' },
            { do: '2200', volba: 'r1400' },
            { do: null, volba: 'r2000' },
          ],
        },
      },
    ],
    sucasti: [
      sucastK17('teleso', 'Radiátor', null, {
        nazovRiadku: [{ parameter: 'typ', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }],
        cena: { druh: 'podlaParametra', parameter: 'typ', volby: { r700: K.r700, r1000: K.r1000, r1400: K.r1400, r2000: K.r2000 }, pravidlo: null, inak: null },
      }),
    ],
    nazovRiadku: ['Radiátor'],
  })
  return {
    format: 1,
    modulKod: 'zdravotechnika',
    texty: { ...TEXTY, inde: 'Inde' },
    kroky: [krok('kurenie', 'Kúrenie', [radiator])],
    rychleStarty: [],
    vykonNaM3: {
      predvolene: '40',
      navrhy: [
        { hodnota: '25', popis: 'novostavba' },
        { hodnota: '35', popis: 'zateplený' },
        { hodnota: '45', popis: 'nezateplený' },
      ],
    },
    ...zmena,
  }
}

/** Ceny položiek k25: s DPH zadávateľa prepočítané na bez DPH (cenník) s rabatom 10 % ako príklad (vypocty.txt). */
export const CENY_K25: Readonly<Record<keyof typeof KATALOG_K25, { cennik: string | null; rabat: string | null; nakup: string | null; nazov: string }>> = {
  estrich: { cennik: '3.3333', rabat: '0.1', nakup: null, nazov: 'Baumit Estrich – poter' },
  nivelacka: { cennik: '11.5366', rabat: '0.1', nakup: null, nazov: 'Nivelačná hmota 25 kg' },
  ud: { cennik: null, rabat: null, nakup: '1', nazov: 'UD 30 profil' },
  paska: { cennik: null, rabat: null, nakup: '6', nazov: 'Páska pod profil' },
  cd: { cennik: null, rabat: null, nakup: '1.2', nazov: 'CD 60 profil' },
  zaves: { cennik: null, rabat: null, nakup: '0.3', nazov: 'Záves priamy' },
  platna: { cennik: null, rabat: null, nakup: '6', nazov: 'Sadrokartón 1,2 × 2 m' },
  r700: { cennik: null, rabat: null, nakup: '56.3636', nazov: 'Doskový 22 600 × 700' },
  r1000: { cennik: null, rabat: null, nakup: '71.8182', nazov: 'Doskový 22 600 × 1000' },
  r1400: { cennik: null, rabat: null, nakup: '95.4545', nazov: 'Doskový 22 600 × 1400' },
  r2000: { cennik: null, rabat: null, nakup: '126.3636', nazov: 'Doskový 22 600 × 2000' },
  pracaPoter: { cennik: null, rabat: null, nakup: '8', nazov: 'Poter – práca' },
  pracaNivelacia: { cennik: null, rabat: null, nakup: '5', nazov: 'Nivelizácia – práca' },
  pracaSdk: { cennik: null, rabat: null, nakup: '20', nazov: 'SDK strop – práca' },
}

/** Snímka cien všetkých položiek k25 (s názvom). */
export function snimkaK25(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [k, c] of Object.entries(CENY_K25) as [keyof typeof KATALOG_K25, (typeof CENY_K25)[keyof typeof KATALOG_K25]][]) {
    out[KATALOG_K25[k]] = { nakupMj: c.nakup, cennikovaCena: c.cennik, rabat: c.rabat, platnostOd: '2026-12-01', priklad: false, nazov: c.nazov }
  }
  return out
}

/** Obývačka 5 × 4 × 2,6 m s jedným oknom a dverami (vypocty.txt: podlaha 20 m², obvod 18 m, objem 52 m³). */
export function obyvackaK25(x: Partial<Miestnost> = {}): Miestnost {
  return { kod: 'obyv', nazov: 'Obývačka', poradie: 1, dlzka: '5', sirka: '4', vyska: '2.6', dvere: 1, okna: 1, znacky: ['izba'], ...x }
}

/** Výskyt so všetkými poľami. */
export function vyskytK25(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby modulu k25 (snímka cien k25) s dlaždicami zapnutými s danými výskytmi. */
export function konfigK25(definiciaId: Uuid, dlazdice: Record<string, Vyskyt[]> = {}, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return {
    definiciaId,
    dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])),
    vlastneVolby: {},
    vlastneDlazdice: [],
    prepisyCien: {},
    ceny: snimkaK25(),
    ...x,
  }
}

/** Stav zdroja 01 k25 pre generátor 02 k25. */
export function zdrojK25(konfig: KonfigModulu | null, zapnuty = true): Record<string, ZdrojPrac> {
  return { 'stavba-praca': { zapnuty, definicia: konfig === null ? null : definiciaK25Prace(), konfig } }
}

/** Vstup generátora 02 k25 so zdrojom 01 k25 (predvolene obývačka 5 × 4 m). */
export function vstupK25Material(konfig: KonfigModulu, k01: KonfigModulu | null, miestnosti: Miestnost[] = [obyvackaK25()], definicia = definiciaK25Material()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: zdrojK25(k01) }
}

/** Vstup generátora 03 k25 (predvolene obývačka 5 × 4 × 2,6 m). */
export function vstupK25Kurenie(konfig: KonfigModulu, miestnosti: Miestnost[] = [obyvackaK25()], definicia = definiciaK25Kurenie()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}
