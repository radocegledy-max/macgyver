/**
 * Definícia konfigurátora 03 Zdravotechnika (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.5, §7.2 – §7.6; schválená ukážka
 * `ukazka-03-zdravotechnika.html`) – rozpočtár povie, čo v byte bude (WC, umývadlo, radiátor …), montáž sa poskladá
 * z cenníka sama. Zdroj pre seed (`definicie-seed.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (ako 01 a 02): `kat('…')` – položka cenníka `zdravotechnika` (aktívna,
 * názov po `trim()`), chýbajúca → riadok bez ceny; `nova('…')` – nová položka (`NOVE_POLOZKY_03`), seed ju založí
 * s cenou „príklad“. Sekcia riadku = sekcia položky cenníka (`sekcia(nazov)` – v seede z DB), aby ponuka mala členenie
 * Excelu; sekcia kroku = najčastejšia sekcia jeho riadkov.
 *
 * Čisté dáta bez DB – testy ich skladajú s vlastným prekladom názvov na id.
 */
import type {
  CastSablony,
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  MiestoKusu,
  Odporucanie,
  Parameter,
  PodmienkaVyskytu,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyskytStartu,
  ZdrojMnozstva,
} from '@/lib/kalkulacia/konfigurator/typy'
import { KOD_MODULU_01, type NovaPolozkaCennika, type OdkazyKatalogu } from './stavba-praca'

export const KOD_MODULU_03 = 'zdravotechnika'

/** Sekcie cenníka zo vzoru (Excel hárok Zdravotechnika) – záloha, keď položka sekciu nemá. */
export const SEKCIE_03 = {
  rozvody: 'Izolácie tepelné, zdravotechnika - vnútorná kanalizácia, zdravotechnika - vnútorný vodovod',
  predmety: 'Zdravotechnika - zariaďovacie predmety',
  armatury: 'Ústredné kúrenie - armatúry',
  telesa: 'Ústredné kúrenie - vykurovacie telesá',
  sadzby: 'Hodinové zúčtovacie sadzby',
} as const

/** 3 nové položky cenníka (§7.3) – predaj z ukážky (príklad); seed ho prepočíta na nákup na 4 desatinné miesta. */
export const NOVE_POLOZKY_03: readonly NovaPolozkaCennika[] = [
  { nazov: 'Rozvod vody a odpadu k jednému pripojeniu', mj: 'ks', sekcia: SEKCIE_03.rozvody, prikladPredaj: '145' },
  { nazov: 'Montáž vane', mj: 'ks', sekcia: SEKCIE_03.predmety, prikladPredaj: '95' },
  { nazov: 'Montáž batérie vaňovej', mj: 'ks', sekcia: SEKCIE_03.predmety, prikladPredaj: '38.5' },
]

/** Značka dlaždíc, ktoré sa pripájajú na vodu a odpad (Rozvody „Podľa počtu pripojení“). */
export const ZNACKA_PRIPOJENIA = 'pripojenie'

/** Značka miestnosti WC (šablóna „WC“ ju dostane pri prvom naplnení 03 – §7.4). */
export const ZNACKA_WC = 'wc'

/** Odkazy na cenník a sekcie položiek (seed: databáza, testy: pevná mapa). */
export type OdkazyKatalogu03 = OdkazyKatalogu & {
  /** sekcia položky cenníka podľa názvu (`katalog_polozka.sekcia`); null = položka nie je alebo sekciu nemá */
  sekcia(nazov: string): string | null
}

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci (predvolené hodnoty polí)
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog: null, rozmer: null }
}

const kusyV = (...predvolene: MiestoKusu[]): ZdrojMnozstva => ({ druh: 'kusyVMiestnostiach', predvolene })
const naKus = (krat: string) => ({ druh: 'hlavne' as const, krat })

/** Definícia 03 s odkazmi na cenník a sekciami položiek podľa `k`. */
export function definiciaZdravotechnika(k: OdkazyKatalogu03): DefiniciaKonfiguratora {
  const nova = (nazov: string) => k.nova(NOVE_POLOZKY_03.find((p) => p.nazov === nazov) as NovaPolozkaCennika)
  const jeNova = (nazov: string) => NOVE_POLOZKY_03.some((p) => p.nazov === nazov)
  const katalog = (nazov: string): Uuid | null => (jeNova(nazov) ? nova(nazov) : k.kat(nazov))
  const cena = (nazov: string): Cena => {
    const id = katalog(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const sekcia = (nazov: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? (NOVE_POLOZKY_03.find((p) => p.nazov === nazov)?.sekcia ?? null) : s.slice(0, 200)
  }

  /** Súčasť veci: riadok s položkou cenníka (názov riadku = názov položky + miestnosti), sekcia podľa položky. */
  function riadok(id: string, nazov: string, polozka: string, x: Partial<Sucast> = {}): Sucast {
    return {
      id,
      nazov,
      nazovRiadku: [polozka, M],
      mj: null,
      sekcia: sekcia(polozka),
      cena: cena(polozka),
      mnozstvo: { druh: 'hlavne' },
      zapnuta: true,
      upravitelna: false,
      ...x,
    }
  }

  type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mnozstvo' | 'sucasti'> & Partial<Dlazdica>

  /** Vec: bez hlavného riadku (všetky riadky sú súčasti s prepínačom), MJ ks, cena dlaždice žiadna. */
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

  /** Dlaždica s hlavným riadkom = jedna položka cenníka (Presun meračov, Pomocný materiál, Doprava). */
  function polozkova(id: string, nazov: string, ikona: string, polozka: string, mnozstvo: ZdrojMnozstva, mj: string): Dlazdica {
    return {
      id,
      nazov,
      ikona,
      mj,
      sekcia: sekcia(polozka),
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

  const pripojenie = { znacky: [ZNACKA_PRIPOJENIA] }
  const RV_MONT = 'Montáž ventilu rohového s pripojovacou rúrkou G 1/2'
  const RV = 'Ventil rohový'
  const BAT_MONT = 'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej'

  // --- Rozvody --------------------------------------------------------------------------------------------------
  const rozvody = vec({
    id: 'rozvody',
    nazov: 'Nové rozvody vody a kanalizácie',
    ikona: 'rozvody',
    mj: 'set',
    mnozstvo: { druh: 'vypinac' },
    parametre: [
      {
        typ: 'info',
        id: 'ako',
        nazov: 'Ako počítať',
        podmienka: null,
        predvolena: 'pausal',
        volby: [volba('pausal', 'Paušálom za byt', { neutralna: true }), volba('pripojenia', 'Podľa počtu pripojení', { kratko: 'podľa pripojení' })],
      },
    ],
    sucasti: [
      riadok('byt', 'Rozvody vody a kanalizácie – celý byt', 'Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu', {
        mj: 'set',
        nazovRiadku: ['Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu'],
        podmienka: { parameter: 'ako', je: ['pausal'] },
      }),
      // ľudský názov krátko – pod ním je položka cenníka „Rozvod vody a odpadu k jednému pripojeniu“
      riadok('pripojenia', 'Pripojenia', 'Rozvod vody a odpadu k jednému pripojeniu', {
        // MJ položky (ks za pripojenie), nie MJ dlaždice (set) – „4 ks × 145,00 €“
        mj: 'ks',
        nazovRiadku: ['Rozvod vody a odpadu k jednému pripojeniu'],
        podmienka: { parameter: 'ako', je: ['pripojenia'] },
        mnozstvo: { druh: 'kusyDlazdic', znacka: ZNACKA_PRIPOJENIA, tvary: ['pripojenie', 'pripojenia', 'pripojení'] },
      }),
    ],
  })
  const merace = polozkova('merace', 'Presun meračov', 'merac', 'Presun meračov v kúpeľni do výšky cca 1400mm', { druh: 'kusy', predvolene: '1' }, 'ks')

  // --- Kúpeľňa a WC ---------------------------------------------------------------------------------------------
  const wc = vec({
    id: 'wc',
    nazov: 'WC závesné',
    ikona: 'wc',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: ZNACKA_WC }, { znacka: 'kupelna' }),
    sucasti: [
      riadok('misa', 'Osadenie misy', 'Montáž záchodovej misy keramickej zavesenej s rovným odpadom'),
      riadok('predstena', 'Predstenový systém', 'Montáž predstenového systému záchodov do ľahkých stien s kovovou konštrukciou'),
      riadok('tlacidlo', 'Splachovacie tlačidlo', 'Montáž tlakového tlačidlového splachovača'),
      riadok('rvMont', 'Rohový ventil – montáž', RV_MONT),
      riadok('rv', 'Rohový ventil', RV),
    ],
  })

  const stoj: PodmienkaVyskytu = { parameter: 'bat', je: ['stoj'] }
  const umyvadlo = vec({
    id: 'umyvadlo',
    nazov: 'Umývadlo',
    ikona: 'umyvadlo',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kupelna' }, { znacka: ZNACKA_WC }),
    opakovanie: { pridatText: 'ďalšie umývadlo s iným nastavením' },
    parametre: [
      {
        typ: 'info',
        id: 'bat',
        nazov: 'Batéria',
        podmienka: null,
        predvolena: 'stoj',
        volby: [
          volba('stoj', 'Stojanková', { kratko: 'stojanková batéria' }),
          volba('podom', 'Podomietková', { kratko: 'podomietková batéria' }),
          volba('bez', 'Bez batérie', { kratko: 'bez batérie' }),
        ],
      },
    ],
    sucasti: [
      riadok('osadenie', 'Osadenie umývadla', 'Montáž nábytkového umývadla'),
      riadok('batMont', 'Batéria – montáž', BAT_MONT, { podmienka: { nie: { parameter: 'bat', je: ['bez'] } } }),
      riadok('rvMont', 'Rohové ventily – montáž', RV_MONT, { podmienka: stoj, mnozstvo: naKus('2') }),
      riadok('rv', 'Rohové ventily', RV, { podmienka: stoj, mnozstvo: naKus('2') }),
      riadok('modul', 'Podomietkový modul', 'Montáž podomietkového modulu pre umývadlo', { podmienka: { parameter: 'bat', je: ['podom'] } }),
    ],
  })
  const sprcha = vec({
    id: 'sprcha',
    nazov: 'Sprchový kút',
    ikona: 'sprcha',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kupelna' }),
    sucasti: [
      riadok('bat', 'Sprchová batéria (podomietkový set)', 'Montáž batérie sprchového podomietkového setu, jednopákového'),
      riadok('zastena', 'Sprchová zástena', 'Montáž sprchovej zásteny jednokrídlovej do výšky 2000 mm a šírky 1100 mm'),
    ],
  })
  const vana = vec({
    id: 'vana',
    nazov: 'Vaňa',
    ikona: 'vana',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kupelna' }),
    sucasti: [riadok('osadenie', 'Osadenie vane', 'Montáž vane'), riadok('bat', 'Vaňová batéria', 'Montáž batérie vaňovej')],
  })
  const pracka = vec({
    id: 'pracka',
    nazov: 'Práčka',
    ikona: 'pracka',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kupelna' }),
    sucasti: [
      riadok('zapojenie', 'Zapojenie práčky', 'Zapojenie do prevádzky vstavanej práčky'),
      riadok('rvMont', 'Rohový ventil – montáž', RV_MONT, { zapnuta: false, cip: 'Rohový ventil s montážou' }),
      riadok('rv', 'Rohový ventil', RV, { zapnuta: false, cip: 'Rohový ventil s montážou' }),
    ],
  })

  // --- Kuchyňa --------------------------------------------------------------------------------------------------
  const drez = vec({
    id: 'drez',
    nazov: 'Drez',
    ikona: 'drez',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kuchyna' }),
    sucasti: [
      riadok('osadenie', 'Osadenie drezu', 'Montáž kuchynských drezov jednoduchých do 600x600 mm, bez výtokových armatúr'),
      riadok('batMont', 'Drezová batéria – montáž', BAT_MONT),
      riadok('rvMont', 'Rohové ventily – montáž', RV_MONT, { mnozstvo: naKus('2') }),
      riadok('rv', 'Rohové ventily', RV, { mnozstvo: naKus('2') }),
    ],
  })
  const umyvacka = vec({
    id: 'umyvacka',
    nazov: 'Umývačka riadu',
    ikona: 'umyvacka',
    ...pripojenie,
    mnozstvo: kusyV({ znacka: 'kuchyna' }),
    sucasti: [riadok('zapojenie', 'Zapojenie umývačky', 'Zapojenie do prevádzky vstavanej umývačky riadu')],
  })

  // --- Kúrenie --------------------------------------------------------------------------------------------------
  const nieZlozit: PodmienkaVyskytu = { nie: { parameter: 'co', je: ['zlozit'] } }
  const TELESO = 'Teleso vykurovacie doskové typ 21 600x1600'
  const teleso = katalog(TELESO)
  const typRadiatora: Parameter = {
    typ: 'cena',
    id: 'typ',
    nazov: 'Radiátor',
    podmienka: nieZlozit,
    predvolena: 'd21',
    pravidlo: null,
    ukazCenu: true,
    vlastna: { druh: 'nazovCena', text: 'vlastný', znacky: [] },
    // cenu nesie mapa súčasti „Radiátor“ (vec nemá hlavný riadok) – voľby sú bez položky cenníka
    volby: [vCena('d21', 'Doskový typ 21, 600 × 1600', { neutralna: true, nazovVRiadku: TELESO }), vCena('klient', 'Dodá klient', { kratko: 'radiátor dodá klient' })],
  }
  const radiator = vec({
    id: 'radiator',
    nazov: 'Radiátor',
    ikona: 'radiator',
    mnozstvo: kusyV({ okno: true }, { kazda: true }),
    opakovanie: { pridatText: 'ďalší radiátor s iným nastavením' },
    navrhMnozstva: { text: 'Do každej miestnosti s oknom', velicina: 'miestnostiSOknom', znacka: null },
    parametre: [
      {
        typ: 'info',
        id: 'co',
        nazov: 'Čo sa s ním robí',
        podmienka: null,
        predvolena: 'vymena',
        volby: [
          volba('vymena', 'Výmena za nový', { kratko: 'výmena za nový' }),
          volba('zlozit', 'Zložiť a vrátiť späť', { kratko: 'zložiť a vrátiť späť' }),
          volba('novy', 'Iba nový', { kratko: 'iba nový' }),
        ],
      },
      typRadiatora,
    ],
    sucasti: [
      riadok('dem', 'Zloženie starého radiátora', 'Demontáž vykurovacích telies', { podmienka: { nie: { parameter: 'co', je: ['novy'] } } }),
      riadok('mont', 'Montáž radiátora', 'Montáž vykurovacieho telesa'),
      riadok('teleso', 'Radiátor', TELESO, {
        // vlastný radiátor má v riadku svoj názov („Radiátor Korado 22 – Obývačka“), doskový typ 21 názov položky
        nazovRiadku: [{ text: 'Radiátor ', ak: { nie: { parameter: 'typ', je: ['d21'] } } }, { parameter: 'typ', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, M],
        podmienka: { vsetky: [nieZlozit, { nie: { parameter: 'typ', je: ['klient'] } }] },
        cena: { druh: 'podlaParametra', parameter: 'typ', volby: teleso === null ? {} : { d21: teleso }, pravidlo: null, inak: null },
      }),
      riadok('tvMont', 'Termostatický ventil – montáž', 'Montáž ventilu závitového termostatického rohového jednoregulačného G 1/2', { podmienka: nieZlozit }),
      riadok('tv', 'Termostatický ventil', 'Ventil termostatický jednoregulačný rohový 1/2”', { podmienka: nieZlozit }),
      riadok('spiat', 'Spiatočková armatúra – montáž', 'Montáž spiatočkovej armatúry', { podmienka: nieZlozit }),
      riadok('hlavMont', 'Termostatická hlavica – montáž', 'Montáž termostatickej hlavice kvapalinovej jednoduchej', { podmienka: nieZlozit }),
      riadok('hlav', 'Termostatická hlavica', 'Termostatická hlavica kvapalinová, M30x1,5, biela', { podmienka: nieZlozit }),
      riadok('pripojka', 'Prerobenie prípojky', 'Prerobenie prípojky k radiátoru', { zapnuta: false }),
    ],
  })
  const rebrik = vec({
    id: 'rebrik',
    nazov: 'Elektrický rebríkový radiátor',
    ikona: 'rebrik',
    mnozstvo: kusyV({ znacka: 'kupelna' }),
    sucasti: [riadok('mont', 'Montáž rebríkového radiátora', 'Montáž vykurovacieho telesa rúrkového elektrického výšky 900 mm')],
  })

  // --- Na záver -------------------------------------------------------------------------------------------------
  const pomocny = polozkova('pomocny', 'Pomocný materiál', 'balik', 'Pomocný materiál', { druh: 'vypinac' }, 'ks')
  const doprava = polozkova('doprava', 'Doprava', 'auto', 'Doprava', { druh: 'rucne', predvolene: '0' }, 'km')

  const odporucanieRadiatorov: Odporucanie = {
    podmienka: { nie: { dlazdica: 'radiator' } },
    zKonfiguratora: { modul: KOD_MODULU_01, podmienka: { vsetky: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] } },
    text: 'V Stavbe – práca sa stierkuje a maľuje – radiátory sa pri tom zvyčajne zložia a vrátia späť.',
    dlazdica: 'radiator',
    vyskyt: { dlazdica: 'radiator', miestnosti: null, parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } },
    tlacidlo: 'Zložiť a vrátiť',
  }
  const odporucaniePomocneho: Odporucanie = {
    podmienka: { vsetky: [{ niektora: [{ krok: 'rozvody' }, { krok: 'kupelna' }, { krok: 'kuchyna' }, { krok: 'kurenie' }] }, { nie: { dlazdica: 'pomocny' } }] },
    text: 'K montáži sa zvyčajne ráta pomocný materiál',
    dlazdica: 'pomocny',
  }

  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'vlastnaPraca' | 'odporucania'> & Partial<Krok>, zaloha: string): Krok => ({
    sekcia: najcastejsiaSekcia(x.dlazdice) ?? zaloha,
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
    ...x,
  })

  return {
    format: 1,
    modulKod: KOD_MODULU_03,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'rozvody', nazov: 'Rozvody', otazka: 'Budú sa robiť nové rozvody vody a odpadu?', dlazdice: [rozvody, merace] }, SEKCIE_03.rozvody),
      krok({ id: 'kupelna', nazov: 'Kúpeľňa a WC', otazka: 'Čo bude v kúpeľni a na WC?', dlazdice: [wc, umyvadlo, sprcha, vana, pracka] }, SEKCIE_03.predmety),
      krok({ id: 'kuchyna', nazov: 'Kuchyňa', otazka: 'Čo sa pripojí v kuchyni?', dlazdice: [drez, umyvacka] }, SEKCIE_03.predmety),
      krok({ id: 'kurenie', nazov: 'Kúrenie', otazka: 'Čo sa bude robiť s radiátormi?', dlazdice: [radiator, rebrik], odporucania: [odporucanieRadiatorov] }, SEKCIE_03.telesa),
      krok({ id: 'zaver', nazov: 'Na záver', otazka: 'Čo ešte patrí k zdravotechnike?', dlazdice: [pomocny, doprava], odporucania: [odporucaniePomocneho] }, SEKCIE_03.telesa),
    ],
    rychleStarty: RYCHLE_STARTY_03,
    prepisPodlaPolozky: true,
  }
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

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§7.5) – miesto = predvolené miesto veci (značky a okná miestností zákazky)
// ---------------------------------------------------------------------------------------------------------------

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const NAVRH = { druh: 'navrh' } as const

export const RYCHLE_STARTY_03: RychlyStart[] = [
  {
    id: 'kompletna',
    nazov: 'Kompletná zdravotechnika bytu',
    ikona: 'domov',
    vyskyty: [
      vs('rozvody', { parametre: { ako: 'pausal' } }),
      vs('wc'),
      vs('umyvadlo'),
      vs('sprcha'),
      vs('pracka'),
      vs('drez'),
      vs('umyvacka'),
      vs('radiator', { mnozstvo: NAVRH }),
      vs('rebrik'),
      vs('pomocny'),
    ],
  },
  { id: 'kupelna', nazov: 'Iba kúpeľňa a WC', ikona: 'wc', vyskyty: [vs('wc'), vs('umyvadlo'), vs('sprcha'), vs('pracka')] },
  { id: 'radiatory', nazov: 'Iba výmena radiátorov', ikona: 'radiator', vyskyty: [vs('radiator', { mnozstvo: NAVRH })] },
]
