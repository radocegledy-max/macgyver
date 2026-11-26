/**
 * Definícia konfigurátora 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.6, §7.2 – §7.6; schválená
 * ukážka `ukazka-04-elektroinstalacia.html`) – rozpočtár povie, koľko je kde zásuviek, vypínačov a svetiel, krabice,
 * káble, prístroje, ističe a montáž sa poskladajú z cenníka samy. Zdroj pre seed (`definicie-seed.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (ako 01 – 03): `kat('…')` – položka cenníka `elektroinstalacia` (aktívna,
 * názov po `trim()`), chýbajúca → riadok bez ceny; `nova('…')` – nová položka (`NOVE_POLOZKY_04`), seed ju založí
 * s cenou „príklad“ (nákup a predaj s prirážkou 38 %). Sekcia a MJ riadku = sekcia a MJ položky cenníka (`sekcia(…)`,
 * `mj(…)` – v seede z DB), aby rozpočet a ponuka mali členenie Excelu; sekcia kroku = najčastejšia sekcia jeho riadkov.
 * Výnimka: „Drobný materiál rozvádzača“ má sekciu „Rozvádzač“ výslovne (§7.1 bod 4 – inak by sa zlúčil s pomocným
 * materiálom).
 *
 * Veci kroku Miestnosti sú stĺpce mriežky (`zobrazenie: 'mriezka'`) so zvyčajnými počtami podľa značiek miestností.
 * Definícia zlučuje riadky (`zlucitRiadky`), prepis ceny platí pre položku (`prepisPodlaPolozky`) a položky s vlastnou
 * cenou si ju nechajú (`predajZCennika`). Čisté dáta bez DB – testy ich skladajú s vlastným prekladom názvov na id.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  MiestoKusu,
  Odporucanie,
  Parameter,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloSucasti,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyberMiestnosti,
  VyskytStartu,
  ZdrojMnozstva,
  ZvycajnePocty,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaCennika, OdkazyKatalogu } from './stavba-praca'

export const KOD_MODULU_04 = 'elektroinstalacia'

/** Sekcie cenníka zo vzoru (Excel hárok Elektroinštalácia) – záloha, keď položka sekciu nemá. */
export const SEKCIE_04 = {
  material: 'Elektroinštalačný materiál',
  rozvadzac: 'Rozvádzač',
  zasuvky: 'Zásuvky a vypínače',
  prace: 'Elektromontážne práce',
  svietidla: 'Montáž svietidiel a pripojenie iných spotrebičov',
} as const

/** Prirážka cien „príklad“ nových položiek (sekcia Zásuvky a vypínače má v Exceli firmy 38 %). */
export const PRIRAZKA_PRIKLADU_04 = '0.38'

/** Nová položka 04: nákup zo vzorového Excelu a predaj „príklad“ = round4(nákup × 1,38) (§7.3). */
export type NovaPolozka04 = NovaPolozkaCennika & { prikladNakup: Cislo }

/** 5 nových položiek cenníka (§7.3) – v sekcii Zásuvky a vypínače, MJ ks, cena „príklad“ (nákup / predaj). */
export const NOVE_POLOZKY_04: readonly NovaPolozka04[] = [
  { nazov: 'Rámček 1-násobný', mj: 'ks', sekcia: SEKCIE_04.zasuvky, prikladNakup: '1.5314', prikladPredaj: '2.1133' },
  { nazov: 'Prístroj spínača č. 1 jednopólový', mj: 'ks', sekcia: SEKCIE_04.zasuvky, prikladNakup: '1.7777', prikladPredaj: '2.4532' },
  { nazov: 'Prístroj spínača č. 5 sériový', mj: 'ks', sekcia: SEKCIE_04.zasuvky, prikladNakup: '2.4473', prikladPredaj: '3.3773' },
  { nazov: 'Prístroj spínača č. 6 striedavý', mj: 'ks', sekcia: SEKCIE_04.zasuvky, prikladNakup: '1.908', prikladPredaj: '2.633' },
  { nazov: 'Kryt spínača 1-tlačidlový', mj: 'ks', sekcia: SEKCIE_04.zasuvky, prikladNakup: '0.7006', prikladPredaj: '0.9668' },
]

/** Značka miestnosti Chodba (šablóna „Chodba“ ju dostane pri prvom naplnení 04 – §7.4). */
export const ZNACKA_CHODBA = 'chodba'

/** Odkazy na cenník, sekcie a MJ položiek (seed: databáza, testy: pevná mapa). */
export type OdkazyKatalogu04 = Omit<OdkazyKatalogu, 'nova'> & {
  nova(polozka: NovaPolozka04): Uuid | null
  /** sekcia položky cenníka podľa názvu (`katalog_polozka.sekcia`); null = položka nie je alebo sekciu nemá */
  sekcia(nazov: string): string | null
  /** MJ položky cenníka podľa názvu (`katalog_polozka.mj`); null / prázdna = MJ z definície */
  mj(nazov: string): string | null
}

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci
// ---------------------------------------------------------------------------------------------------------------

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog: null, rozmer: null }
}

const kusyV = (...predvolene: MiestoKusu[]): ZdrojMnozstva => ({ druh: 'kusyVMiestnostiach', predvolene })
const naKus = (krat: string): PravidloSucasti => ({ druh: 'hlavne', krat })

/** Zvyčajné počty v poradí wc · kupelna · mokra · kuchyna · obyvacka · izba · chodba, inak (§7.2). */
const PORADIE_ZNACIEK = ['wc', 'kupelna', 'mokra', 'kuchyna', 'obyvacka', 'izba', ZNACKA_CHODBA] as const
function zvycajne(pocty: readonly [number, number, number, number, number, number, number], inak: number): ZvycajnePocty {
  return { pravidla: PORADIE_ZNACIEK.map((znacka, i) => ({ znacka, pocet: String(pocty[i]) })), inak: String(inak) }
}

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

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const ZVYCAJNE = { druh: 'zvycajne' } as const

/** Definícia 04 s odkazmi na cenník, sekciami a MJ položiek podľa `k`. */
export function definiciaElektroinstalacia(k: OdkazyKatalogu04): DefiniciaKonfiguratora {
  const nova = (nazov: string) => k.nova(NOVE_POLOZKY_04.find((p) => p.nazov === nazov) as NovaPolozka04)
  const jeNova = (nazov: string) => NOVE_POLOZKY_04.some((p) => p.nazov === nazov)
  const katalog = (nazov: string): Uuid | null => (jeNova(nazov) ? nova(nazov) : k.kat(nazov))
  const cena = (nazov: string): Cena => {
    const id = katalog(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const sekcia = (nazov: string, zaloha: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? (NOVE_POLOZKY_04.find((p) => p.nazov === nazov)?.sekcia ?? zaloha) : s.slice(0, 200)
  }
  const mj = (nazov: string, zaloha: string) => {
    const m = k.mj(nazov)?.trim() ?? ''
    return m === '' ? zaloha : m.slice(0, 20)
  }
  /** Cena podľa voľby parametra (mapa voľba → položka; chýbajúca položka = voľba bez ceny). */
  const podla = (parameter: string, mapa: Record<string, string>): Cena => {
    const volby: Record<string, Uuid> = {}
    for (const [v, nazov] of Object.entries(mapa)) {
      const id = katalog(nazov)
      if (id !== null) volby[v] = id
    }
    return { druh: 'podlaParametra', parameter, volby, pravidlo: null, inak: null }
  }

  /** Súčasť: riadok s položkou cenníka (sekcia a MJ položky, názov riadku = názov položky – záloha zlúčeného riadku). */
  function riadok(id: string, nazov: string, polozka: string, zaloha: { sekcia: string; mj: string }, x: Partial<Sucast> = {}): Sucast {
    return {
      id,
      nazov,
      nazovRiadku: [polozka],
      mj: mj(polozka, zaloha.mj),
      sekcia: sekcia(polozka, zaloha.sekcia),
      cena: cena(polozka),
      mnozstvo: { druh: 'hlavne' },
      zapnuta: true,
      upravitelna: false,
      ...x,
    }
  }
  /** Súčasť s cenou podľa voľby parametra (sekcia a MJ prvej položky mapy). */
  function riadokPodla(id: string, nazov: string, parameter: string, mapa: Record<string, string>, zaloha: { sekcia: string; mj: string }, x: Partial<Sucast> = {}): Sucast {
    const prva = Object.values(mapa)[0] as string
    return { ...riadok(id, nazov, prva, zaloha, x), nazovRiadku: [nazov], cena: podla(parameter, mapa) }
  }

  type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mnozstvo' | 'sucasti'> & Partial<Dlazdica>

  /** Vec / dlaždica bez hlavného riadku (všetky riadky sú súčasti), MJ ks, cena dlaždice žiadna. */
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

  /** Dlaždica s hlavným riadkom = jedna položka cenníka (Skrinka, Drážkovanie, Cestovné …). */
  function polozkova(id: string, nazov: string, ikona: string, polozka: string, mnozstvo: ZdrojMnozstva, zaloha: { sekcia: string; mj: string }): Dlazdica {
    return {
      id,
      nazov,
      ikona,
      mj: mj(polozka, zaloha.mj),
      sekcia: sekcia(polozka, zaloha.sekcia),
      nazovHlavnej: 'Práca',
      mnozstvo,
      cena: cena(polozka),
      parametre: [],
      sucasti: [],
      nazovRiadku: [polozka],
      opakovanie: null,
      skupinaMiestnosti: null,
      odpocty: [],
      navrhMnozstva: null,
      novyVyskyt: {},
    }
  }

  const M = { sekcia: SEKCIE_04.material, mj: 'm' }
  const MKS = { sekcia: SEKCIE_04.material, mj: 'ks' }
  const R = { sekcia: SEKCIE_04.rozvadzac, mj: 'ks' }
  const Z = { sekcia: SEKCIE_04.zasuvky, mj: 'ks' }
  const P = { sekcia: SEKCIE_04.prace, mj: 'ks' }
  const S = { sekcia: SEKCIE_04.svietidla, mj: 'ks' }
  const KABEL = ['kabel']

  // --- spoločné voľby a riadky nového vývodu -------------------------------------------------------------------
  const novy: PodmienkaVyskytu = { parameter: 'co', je: ['novy'] }
  const co: Parameter = {
    typ: 'info',
    id: 'co',
    nazov: 'Čo sa robí',
    podmienka: null,
    predvolena: 'novy',
    volby: [volba('novy', 'Nový vývod', { neutralna: true }), volba('vymena', 'Iba výmena prístroja', { kratko: 'iba výmena' })],
  }
  const stena = (podmienka: PodmienkaVyskytu | null): Parameter => ({
    typ: 'cena',
    id: 'stena',
    nazov: 'Do čoho sa osádza',
    podmienka,
    predvolena: 'bet',
    pravidlo: null,
    ukazCenu: true,
    vlastna: null,
    // cenu nesie mapa súčasti „Otvor pre krabicu“ (vec nemá hlavný riadok) – voľby sú bez položky cenníka
    volby: [vCena('bet', 'Betón alebo panel', { neutralna: true }), vCena('sdk', 'Sadrokartón', { kratko: 'sadrokartón' })],
  })
  const OTVOR_BET = 'vykruženie otvoru pre inštalačnú krabicu do betónu'
  const OTVOR_SDK = 'vykruženie otvoru pre inštalačnú krabicu do sadrokartónu'
  /** Krabica, otvor a osadenie nového vývodu (`podmienka` = iba nový vývod; internet a TV bez podmienky). */
  const krabica = (podmienka: PodmienkaVyskytu | null): Sucast[] => {
    const p = podmienka === null ? {} : { podmienka }
    return [
      riadok('krabica', 'Krabica', 'krabičky univerzálne', MKS, { ...p, znacky: ['krabica'] }),
      riadokPodla('otvor', 'Otvor pre krabicu', 'stena', { bet: OTVOR_BET, sdk: OTVOR_SDK }, P, p),
      riadok('osadenie', 'Osadenie krabice', 'osadenie krabičiek do muriva', P, p),
    ]
  }
  const RAMCEK = 'Rámček 1-násobný'

  // --- Miestnosti (mriežka) --------------------------------------------------------------------------------------
  const zasuvky = vec({
    id: 'zasuvky',
    nazov: 'Zásuvky',
    ikona: 'zasuvka',
    znacky: ['zasuvka'],
    tvary: ['zásuvka', 'zásuvky', 'zásuviek'],
    mnozstvo: kusyV(),
    opakovanie: { pridatText: 'ďalšie zásuvky s iným nastavením' },
    zvycajne: zvycajne([0, 2, 0, 7, 6, 4, 2], 1),
    parametre: [co, stena(novy)],
    sucasti: [
      ...krabica(novy),
      riadok('pristroj', 'Prístroj zásuvky', 'Prístroj zásuvky s clonkami', Z),
      riadok('kryt', 'Kryt zásuvky', 'Kryt zásuvky s clonkami', Z),
      riadok('ramcek', 'Rámček', RAMCEK, Z),
      riadok('montaz', 'Montáž zásuvky', 'montáž zásuviek', P),
      riadok('kabel', 'Kábel k zásuvke', 'CYKY 3Cx2,5', M, { podmienka: novy, mnozstvo: naKus('4'), upravitelna: true, znacky: KABEL }),
    ],
  })
  const typ: Parameter = {
    typ: 'info',
    id: 'typ',
    nazov: 'Typ',
    podmienka: null,
    predvolena: 'c1',
    volby: [
      volba('c1', 'Jednoduchý', { neutralna: true }),
      volba('c5', 'Sériový – dve svetlá', { kratko: 'sériový' }),
      volba('c6', 'Schodiskový – z dvoch miest', { kratko: 'schodiskový' }),
      volba('c66', 'Dvojitý schodiskový', { kratko: 'dvojitý schodiskový' }),
    ],
  }
  const vypinace = vec({
    id: 'vypinace',
    nazov: 'Vypínače',
    ikona: 'vypinac',
    tvary: ['vypínač', 'vypínače', 'vypínačov'],
    mnozstvo: kusyV(),
    opakovanie: { pridatText: 'ďalšie vypínače s iným nastavením' },
    zvycajne: zvycajne([1, 1, 1, 2, 2, 2, 2], 1),
    parametre: [co, stena(novy), typ],
    sucasti: [
      ...krabica(novy),
      riadokPodla('pristroj', 'Prístroj vypínača', 'typ', { c1: 'Prístroj spínača č. 1 jednopólový', c5: 'Prístroj spínača č. 5 sériový', c6: 'Prístroj spínača č. 6 striedavý', c66: 'Prístroj spínača' }, Z),
      riadokPodla('kryt', 'Kryt vypínača', 'typ', { c1: 'Kryt spínača 1-tlačidlový', c5: 'Kryt spínača', c6: 'Kryt spínača 1-tlačidlový', c66: 'Kryt spínača' }, Z),
      riadok('ramcek', 'Rámček', RAMCEK, Z),
      riadokPodla('montaz', 'Montáž vypínača', 'typ', { c1: 'montáž vypínačov 1 a 5', c5: 'montáž vypínačov 1 a 5', c6: 'montáž vypínačov 6', c66: 'montáž vypínačov 6+6' }, P),
      riadok('kabel', 'Kábel k vypínaču', 'CYKY 3x1,5 O', M, { podmienka: novy, mnozstvo: naKus('3'), upravitelna: true, znacky: KABEL }),
    ],
  })
  const svetla = vec({
    id: 'svetla',
    nazov: 'Svetlá',
    ikona: 'svetlo',
    znacky: ['svetlo'],
    tvary: ['svetlo', 'svetlá', 'svetiel'],
    mnozstvo: kusyV(),
    opakovanie: { pridatText: 'ďalšie svetlá s iným nastavením' },
    zvycajne: zvycajne([1, 3, 1, 3, 2, 2, 3], 1),
    parametre: [
      {
        typ: 'cena',
        id: 'svietidlo',
        nazov: 'Svietidlo',
        podmienka: null,
        predvolena: 'strop',
        pravidlo: null,
        ukazCenu: true,
        vlastna: null,
        volby: [
          vCena('strop', 'Stropné', { neutralna: true }),
          vCena('zaves', 'Závesné', { kratko: 'závesné' }),
          vCena('nast', 'Nástenné', { kratko: 'nástenné' }),
          vCena('pris', 'Stropné prisadené', { kratko: 'stropné prisadené' }),
          vCena('bez', 'Bez montáže – iba vývod', { kratko: 'iba vývod' }),
        ],
      },
    ],
    sucasti: [
      riadok('kabel', 'Kábel k svetlu', 'CYKY 3Cx1,5', M, { mnozstvo: naKus('5'), upravitelna: true, znacky: KABEL }),
      riadokPodla(
        'montaz',
        'Montáž svietidla',
        'svietidlo',
        {
          strop: 'montáž a zapojenie stropného svietidla',
          zaves: 'montáž a zapojenie závesného, stropného svietidla',
          nast: 'montáž a zapojenie nástenného, prisadeného svietidla',
          pris: 'montáž a zapojenie stropného, prisadeného svietidla',
        },
        S,
        { podmienka: { nie: { parameter: 'svietidlo', je: ['bez'] } } },
      ),
    ],
  })
  const internet = vec({
    id: 'internet',
    nazov: 'Internet',
    ikona: 'internet',
    tvary: ['internetová zásuvka', 'internetové zásuvky', 'internetových zásuviek'],
    mnozstvo: kusyV(),
    opakovanie: { pridatText: 'ďalšie internetové zásuvky s iným nastavením' },
    zvycajne: zvycajne([0, 0, 0, 0, 1, 1, 0], 0),
    parametre: [stena(null)],
    sucasti: [
      ...krabica(null),
      riadok('datova', 'Dátová zásuvka', 'Ethernetové pripojenie', Z),
      riadok('kryt', 'Kryt dátovej zásuvky', 'Kryt 2xRJ', Z),
      riadok('ramcek', 'Rámček', RAMCEK, Z),
      riadok('montaz', 'Montáž a zapojenie', 'montáž a zapojenie RJ45 dátových zásuviek', P),
      riadok('kabel', 'Dátový kábel', 'FTP dátový kábel', M, { mnozstvo: naKus('20'), upravitelna: true, znacky: KABEL }),
    ],
  })

  // --- Spotrebiče -------------------------------------------------------------------------------------------------
  const doska = vec({
    id: 'doska',
    nazov: 'Indukčná varná doska (400 V)',
    ikona: 'doska',
    mnozstvo: kusyV({ znacka: 'kuchyna' }),
    sucasti: [
      riadok('zapojenie', 'Zapojenie dosky', 'zapojenie indukčnej varnej dosky 400V', S),
      riadok('kabel', 'Kábel k doske', 'CYKY 5x2,5', M, { mnozstvo: naKus('15'), upravitelna: true, znacky: KABEL }),
      riadok('istic', 'Istič pre dosku', 'B16/3', R),
    ],
  })
  const ventilator = vec({
    id: 'ventilator',
    nazov: 'Ventilátor',
    ikona: 'ventilator',
    mnozstvo: kusyV({ znacka: 'kupelna' }, { znacka: 'wc' }),
    sucasti: [
      riadok('montaz', 'Montáž a zapojenie ventilátora', 'montáž a zapojenie ventilátora', S),
      riadok('kabel', 'Kábel k ventilátoru', 'CYKY 3Cx1,5', M, { mnozstvo: naKus('5'), upravitelna: true, znacky: KABEL }),
    ],
  })
  const led = vec({
    id: 'led',
    nazov: 'LED pás',
    ikona: 'ledpas',
    mnozstvo: kusyV({ znacka: 'kuchyna' }),
    sucasti: [riadok('montaz', 'Montáž a zapojenie LED pásu', 'montáž a zapojenie Led pásu obklad a SDK podhľad', S)],
  })
  const tv = vec({
    id: 'tv',
    nazov: 'TV zásuvka',
    ikona: 'tv',
    mnozstvo: kusyV({ znacka: 'obyvacka' }),
    parametre: [stena(null)],
    sucasti: [...krabica(null), riadok('krytka', 'TV krytka', 'TV krytka', Z), riadok('ramcek', 'Rámček', RAMCEK, Z)],
  })

  // --- Rozvádzač a prívod -----------------------------------------------------------------------------------------
  const rozvadzac = vec({
    id: 'rozvadzac',
    nazov: 'Nový rozvádzač',
    ikona: 'rozvadzac',
    mj: 'set',
    mnozstvo: { druh: 'vypinac' },
    sucasti: [
      riadok('vyroba', 'Osadenie a výroba rozvádzača', 'osadenie a výroba rozvádzača', P),
      riadok('skrina', 'Skriňa rozvádzača', '24 modulová ovrchová skriňa', R),
      riadok('b16', 'Ističe zásuvkových okruhov', 'B16', R, {
        upravitelna: true,
        mnozstvo: { druh: 'kusyDlazdic', znacka: 'zasuvka', tvary: ['zásuvka', 'zásuvky', 'zásuviek'], delitel: '4' },
      }),
      riadok('b10', 'Ističe svetelných okruhov', 'B10', R, {
        upravitelna: true,
        mnozstvo: { druh: 'kusyDlazdic', znacka: 'svetlo', tvary: ['svetlo', 'svetlá', 'svetiel'], delitel: '6' },
      }),
      riadok('rcd', 'Prúdové chrániče', 'RCD 40/1', R, { mnozstvo: naKus('2'), upravitelna: true }),
      riadok('hreben', 'Prepojovací hrebeň', 'hrebeň prepojovací 1F', R),
      riadok('nzb', 'N zbernice', '"N" zbernice', R, { mnozstvo: naKus('2') }),
      // sekcia výslovne (§7.1 bod 4): položka má v cenníku sekciu Materiál – inak by sa zlúčila s pomocným materiálom
      { ...riadok('podr', 'Drobný materiál rozvádzača', 'podružný materiál', { sekcia: SEKCIE_04.rozvadzac, mj: 'set' }), sekcia: SEKCIE_04.rozvadzac },
    ],
  })
  const privod = vec({
    id: 'privod',
    nazov: 'Trojfázový prívod',
    ikona: 'privod',
    mnozstvo: { druh: 'vypinac' },
    sucasti: [
      riadok('uprava', 'Úprava rozvádzača na chodbe', 'úprava chodbového RE rozvádzača pre trojfáz. prívod', P),
      riadok('montaz', 'Montáž novej prípojky', 'montáž novej prípojky pre trojfázový prívod+prieraz muriva, osadenie ochrannej lišty', P),
      riadok('kabel', 'Kábel prípojky', 'CYKY 5x2,5 prípojka', M, { mnozstvo: naKus('15'), upravitelna: true }),
      riadok('lista', 'Ochranná lišta', 'lišta ochranná 30x30 pre prípojku', M, { mnozstvo: naKus('10'), upravitelna: true }),
    ],
  })
  const skrinka = polozkova('skrinka', 'Skrinka pre dátové rozvody', 'skrinka', 'osadenie plastovej skrinky pre dátové rozvody', { druh: 'vypinac' }, P)
  const pospojovanie = vec({
    id: 'pospojovanie',
    nazov: 'Pospojovanie kúpeľne',
    ikona: 'pospojovanie',
    mnozstvo: { druh: 'vypinac' },
    sucasti: [riadok('vodic', 'Vodič pospojovania', 'CY 6', M, { mnozstvo: naKus('15'), upravitelna: true })],
  })

  // --- Sekanie a príprava -----------------------------------------------------------------------------------------
  const drazkovanie = polozkova('drazkovanie', 'Drážkovanie do panelu', 'drazka', 'Drážkovanie do panelu - železobetón', { druh: 'vypinac' }, { sekcia: SEKCIE_04.prace, mj: 'm' })
  const pokladka = polozkova('pokladka', 'Pokládka kabeláže do drážok', 'kabel', 'pokládka kabeláže do drážky a jeho uchytenie', { druh: 'vypinac' }, P)
  const prierazy = polozkova('prierazy', 'Prierazy stien', 'prieraz', 'prieraz stien-betón', { druh: 'kusy', predvolene: '1' }, P)
  const demontaz = polozkova(
    'demontaz',
    'Demontáž pôvodných svietidiel, zásuviek a vypínačov',
    'demontaz',
    // názov je takto v cenníku firmy (preklep „pvodných“ ostáva)
    'Demontáž pvodných svietidiel, zásuviek a vypínačov',
    { druh: 'vypinac' },
    { sekcia: SEKCIE_04.prace, mj: 'set' },
  )

  // --- Na záver ---------------------------------------------------------------------------------------------------
  const pomocny = vec({
    id: 'pomocny',
    nazov: 'Pomocný materiál',
    ikona: 'balik',
    mnozstvo: { druh: 'vypinac' },
    sucasti: [
      riadok('drobny', 'Drobný materiál', 'podružný materiál', { sekcia: SEKCIE_04.material, mj: 'set' }),
      riadok('pena', 'Montážna pena', 'nehorľavá montážna pena', MKS),
      // jedna sadra na každé 3 krabice, ktoré naozaj vznikli (výmena prístroja krabicu nemá)
      riadok('sadra', 'Sadra', 'sádra inštalatérska', MKS, {
        upravitelna: true,
        mnozstvo: { druh: 'kusyDlazdic', znacka: 'krabica', tvary: ['krabica', 'krabice', 'krabíc'], delitel: '3', zRiadkov: true },
      }),
    ],
  })
  const cestovne = polozkova('cestovne', 'Cestovné', 'auto', 'cestovné náklady', { druh: 'rucne', predvolene: '0' }, P)
  const sut = polozkova('sut', 'Likvidácia stavebnej sute', 'sut', 'likvidácia stavebnej sute', { druh: 'vypinac' }, P)

  // --- Odporúčania (§7.6) -----------------------------------------------------------------------------------------
  const novyVyvod: PodmienkaStavu = {
    niektora: [{ dlazdica: 'zasuvky', ak: novy }, { dlazdica: 'vypinace', ak: novy }, { dlazdica: 'svetla' }, { dlazdica: 'internet' }, { dlazdica: 'tv' }],
  }
  const odporucanieRozvadzaca: Odporucanie = {
    podmienka: { vsetky: [novyVyvod, { nie: { dlazdica: 'rozvadzac' } }] },
    text: 'K novým vývodom sa zvyčajne robí nový rozvádzač.',
    dlazdica: 'rozvadzac',
  }
  const odporucaniePrivodu: Odporucanie = {
    podmienka: { vsetky: [{ dlazdica: 'doska' }, { nie: { dlazdica: 'privod' } }] },
    text: 'Indukčná varná doska na 400 V potrebuje trojfázový prívod.',
    dlazdica: 'privod',
  }
  const odporucanieSkrinky: Odporucanie = {
    podmienka: { vsetky: [{ dlazdica: 'internet' }, { nie: { dlazdica: 'skrinka' } }] },
    text: 'K internetovým zásuvkám sa hodí skrinka pre dátové rozvody.',
    dlazdica: 'skrinka',
  }
  const odporucanieDrazok: Odporucanie = {
    podmienka: { vsetky: [novyVyvod, { nie: { dlazdica: 'drazkovanie' } }, { nie: { dlazdica: 'pokladka' } }] },
    text: 'Nové káble idú do drážok – zvyčajne sa ráta drážkovanie aj pokládka kabeláže.',
    dlazdica: 'drazkovanie',
    aj: [vs('pokladka')],
    tlacidlo: 'Pridať oboje',
  }
  const odporucaniePomocneho: Odporucanie = {
    podmienka: { vsetky: [{ niektora: [{ krok: 'miestnosti' }, { krok: 'spotrebice' }, { krok: 'rozvadzac' }, { krok: 'sekanie' }] }, { nie: { dlazdica: 'pomocny' } }] },
    text: 'K montáži sa zvyčajne ráta pomocný materiál.',
    dlazdica: 'pomocny',
  }

  // „Vlastná položka“ na konci kroku ako v ukážke – v mriežke nie (vlastná položka veci je v editore stĺpca)
  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'vlastnaPraca' | 'odporucania'> & Partial<Krok>, zaloha: string): Krok => ({
    sekcia: najcastejsiaSekcia(x.dlazdice) ?? zaloha,
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
    ...x,
  })

  return {
    format: 1,
    modulKod: KOD_MODULU_04,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'miestnosti', nazov: 'Miestnosti', otazka: 'Čo bude v ktorej miestnosti?', dlazdice: [zasuvky, vypinace, svetla, internet], zobrazenie: 'mriezka', vlastnaPraca: false }, SEKCIE_04.zasuvky),
      krok({ id: 'spotrebice', nazov: 'Spotrebiče', otazka: 'Čo ešte treba zapojiť?', dlazdice: [doska, ventilator, led, tv], odporucania: [odporucaniePrivodu] }, SEKCIE_04.svietidla),
      krok(
        {
          id: 'rozvadzac',
          nazov: 'Rozvádzač a prívod',
          otazka: 'Bude nový rozvádzač alebo prívod?',
          dlazdice: [rozvadzac, privod, skrinka, pospojovanie],
          odporucania: [odporucanieRozvadzaca, odporucaniePrivodu, odporucanieSkrinky],
        },
        SEKCIE_04.rozvadzac,
      ),
      krok(
        {
          id: 'sekanie',
          nazov: 'Sekanie a príprava',
          otazka: 'Ako sa povedú káble?',
          dlazdice: [drazkovanie, pokladka, prierazy, demontaz],
          odporucania: [odporucanieDrazok],
          suhrnRiadkov: { znacka: 'kabel', nadpis: 'Káble sa rátajú samy', veta: 'Metre na kus upravíte pri zásuvke, vypínači alebo svetle.' },
        },
        SEKCIE_04.prace,
      ),
      krok({ id: 'zaver', nazov: 'Na záver', otazka: 'Čo ešte patrí k elektroinštalácii?', dlazdice: [pomocny, cestovne, sut], odporucania: [odporucaniePomocneho] }, SEKCIE_04.material),
    ],
    rychleStarty: RYCHLE_STARTY_04,
    prepisPodlaPolozky: true,
    zlucitRiadky: true,
    predajZCennika: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§7.5) – zvyčajné počty podľa značiek miestností zákazky
// ---------------------------------------------------------------------------------------------------------------

const KUCHYNA: VyberMiestnosti = { druh: 'soZnackou', znacky: ['kuchyna'] }

export const RYCHLE_STARTY_04: RychlyStart[] = [
  {
    id: 'kompletna',
    nazov: 'Kompletná elektroinštalácia bytu',
    ikona: 'domov',
    vyskyty: [
      vs('zasuvky', { mnozstvo: ZVYCAJNE }),
      vs('vypinace', { mnozstvo: ZVYCAJNE }),
      vs('svetla', { mnozstvo: ZVYCAJNE }),
      vs('internet', { mnozstvo: ZVYCAJNE }),
      vs('rozvadzac'),
      vs('skrinka', { ak: { dlazdica: 'internet' } }),
      vs('drazkovanie'),
      vs('pokladka'),
      vs('demontaz'),
      vs('pomocny'),
      vs('sut'),
    ],
  },
  {
    id: 'vymena',
    nazov: 'Iba výmena zásuviek a vypínačov',
    ikona: 'zasuvka',
    vyskyty: [vs('zasuvky', { parametre: { co: 'vymena' }, mnozstvo: ZVYCAJNE }), vs('vypinace', { parametre: { co: 'vymena' }, mnozstvo: ZVYCAJNE }), vs('demontaz')],
  },
  {
    id: 'kuchyna',
    nazov: 'Kuchyňa s indukčnou doskou',
    ikona: 'doska',
    vyskyty: [
      vs('zasuvky', { miestnosti: KUCHYNA, mnozstvo: ZVYCAJNE }),
      vs('vypinace', { miestnosti: KUCHYNA, mnozstvo: ZVYCAJNE }),
      vs('svetla', { miestnosti: KUCHYNA, mnozstvo: ZVYCAJNE }),
      vs('doska', { miestnosti: { druh: 'prvaSoZnackou', znacka: 'kuchyna' } }),
      vs('privod', { ak: { dlazdica: 'doska' } }),
    ],
    bezMiesta: 'Zákazka nemá kuchyňu.',
  },
]
