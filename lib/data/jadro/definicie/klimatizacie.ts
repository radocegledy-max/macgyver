/**
 * Definícia konfigurátora 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §2.2, §4) – rozpočtár povie, kam pôjdu
 * klimatizácie, a z jednotky sa poskladá všetko: súprava podľa výkonu (navrhne sa podľa plochy miestnosti), medené rúry,
 * kladenie a kondenzát podľa dĺžky trasy, žľaby a tvarovky alebo škatuľa podľa vedenia, konzola podľa toho, kam ide
 * vonkajšia jednotka, a montážne práce. Zdroj pre naplnenie Správy (`lib/data/jadro/naplnenie/klimatizacie.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (`k.kat('…')` – položka cenníka `klimatizacie`, aj nové súpravy
 * `NOVE_POLOZKY_17`); chýbajúca položka = riadok bez ceny. Sekcia a MJ riadku = sekcia a MJ položky cenníka (záloha
 * podľa tabuľky §2.2), sekcia kroku = najčastejšia sekcia jeho riadkov. Klimatizácia (nástenná) a kazetová sú veci po
 * miestnostiach (zdroj `kusyVMiestnostiach`) bez hlavného riadku; výkon má voľbu podľa plochy (`podlaPlochy`), rúry
 * a práce na trase sa násobia číselným parametrom (`hlavne.zParametra`), miesto prvého kusu a návrh „Do každej izby“
 * vynechajú kuchyňu a mokré miestnosti (`okrem`). Riadky sa zlučujú podľa položky (`zlucitRiadky`), predaj z cenníka.
 * Čisté dáta bez DB – testy ich skladajú s vlastným prekladom názvov na id.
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
  PoznamkaVyskytu,
  PravidloSucasti,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyskytStartu,
  ZdrojMnozstva,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'

export const KOD_MODULU_17 = 'klimatizacie'

/** Sekcie cenníka Klimatizácií (Excel hárok Klimatizácie, `sablona_sekcie`) – záloha, keď položka sekciu nemá. */
export const SEKCIE_17 = {
  material: 'Klimatizácie – príslušenstvo a materiál',
  prace: 'Montážne práce – klimatizácie',
} as const

/** Značka miestnosti Spálňa – šablóna „Spálňa“ ju dostane pri prvom naplnení 17 (K3). */
export const ZNACKA_SPALNA = 'spalna'

/** Názvy položiek cenníka 17 (firmy aj nové súpravy – `kat(…)`). */
export const POLOZKY_17 = {
  n25: 'Klimatizácia nástenná 2,5 kW – súprava (vnútorná + vonkajšia jednotka)',
  n35: 'Klimatizácia nástenná 3,5 kW – súprava (vnútorná + vonkajšia jednotka)',
  n50: 'Klimatizácia nástenná 5 kW – súprava (vnútorná + vonkajšia jednotka)',
  k35: 'Klimatizácia kazetová 3,5 kW – súprava (vnútorná kazeta s panelom + vonkajšia jednotka)',
  k50: 'Klimatizácia kazetová 5 kW – súprava (vnútorná kazeta s panelom + vonkajšia jednotka)',
  cerpadlo: 'Čerpadielko kondenzátu Wipcool P22i Slim',
  hadicka6: 'PVC Hadička 6mm na odvod kondenzátu ku čerpadielku',
  hadica16: 'PVC Hadica 16mm na odvod kondenzátu pre vnutorné nástenné jednotky bez čerpadielka',
  hadica20: 'PVC Hadica 20mm na odvod kondenzátu pre vnutorné jednotky kazetové',
  skatula: 'Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu',
  zlab: 'Žľab PVC 80x60x2000mm',
  prechod: 'PVC prechod do steny 80x60',
  kryt: 'PVC Kryt prechodu stenou 80x60',
  uholL: 'PVC ľavý vertikálny Uhol 80x60',
  uholP: 'PVC pravý vertikálny uhol 80x60',
  koleno: 'PVC ploché koleno nastaviteľné 80x60',
  kut: 'PVC vnútorný kút nastaviteľný 80x60',
  roh: 'PVC vonkajší roh nastaviteľný 80x60',
  spojka: 'PVC spojka žľabu 80x60',
  rura14: 'Medená rúra Ebrille Coveral s uv ochranou 1/4 pre všetky do 5kw',
  rura38: 'Medená rúra Ebrille Coveral s uv ochranou 3/8 do 3,5kw',
  rura12: 'Medená rúra Ebrille Coveral s uv ochranou 1/2 od 3,5-5kw',
  strop: 'Stropná konzola Rodigas MC700',
  silentbloky: 'Antivibračné silentbloky 19x40mm pod vonkajšiu jednotku 4ks',
  stena35: 'Konzola na stenu nastaviteľná 465x800mm pre vonkajšiu jednotku pre klimy do 3,5kw',
  stena50: 'Konzola na stenu nastaviteľná 550x800mm pre vonkajšiu jednotku pre klimy do 5 kw',
  hmozdinka: 'Hmoždinka so šróbom rámová 10x290mm pre nástenné konzoly (4ks na konzolu)',
  strecha35: 'Strešná konzola 420x800 pod vonkajšiu jednotku pre klimy do 3,5kw',
  strecha50: 'Strešná konzola 520x800 pod vonkajšiu jednotku pre klimy do 5kw',
  zem35: 'Antivibračný podstavec 450mm pod vonkajšiu jednotku na zem pre klimy do 3,5kw 2ks',
  zem50: 'Antivibračný podstavec 600mm pod vonkajšiu jednotku na zem pre klimy do 5kw 2ks',
  montazVnut: 'Montáž vnútornej jednotky (nástenná/kazetová)',
  montazVonk: 'Montáž vonkajšej jednotky na konzolu / podstavec',
  kladenie: 'Kladenie medeného potrubia, izolácia a spoje (rozvod chladiva)',
  montazKond: 'Montáž odvodu kondenzátu (hadica / čerpadielko)',
  montazZlabov: 'Montáž PVC žľabov a prechodov cez stenu',
  vykruzenie: 'vykruženie otvoru pre inštalačnú krabicu do betónu',
  prieraz: 'prieraz stien-betón',
  tlakova: 'tlaková skúška, vákuovanie, uvedenie do prevádzky',
  cestovne: 'cestovné náklady',
  sut: 'likvidácia stavebnej sute',
} as const

/** Súprava „príklad“: sekcia materiálu, MJ ks, predaj = nákup × 1,1 (prirážka modulu – riadok inherit), bez údajov. */
const suprava = (nazov: string, nakup: Cislo, predaj: Cislo): NovaPolozkaModulu => ({ nazov, mj: 'ks', sekcia: SEKCIE_17.material, cena: { druh: 'priklad', nakup, predaj } })

/** 5 nových položiek cenníka (§4.1) – súpravy vnútorná + vonkajšia jednotka s cenou „príklad“ (odhad trhu 2025 – 2026). */
export const NOVE_POLOZKY_17: readonly NovaPolozkaModulu[] = [
  suprava(POLOZKY_17.n25, '560', '616'),
  suprava(POLOZKY_17.n35, '640', '704'),
  suprava(POLOZKY_17.n50, '920', '1012'),
  suprava(POLOZKY_17.k35, '1250', '1375'),
  suprava(POLOZKY_17.k50, '1550', '1705'),
]

/** Ceny „príklad“ šiestim montážnym prácam, ktoré v cenníku firmy nemajú žiadnu cenu (§4.2; predaj = nákup × 1,1). */
export const PRIKLADY_17: Readonly<Record<string, { nakup: Cislo; predaj: Cislo }>> = {
  [POLOZKY_17.montazVnut]: { nakup: '60', predaj: '66' },
  [POLOZKY_17.montazVonk]: { nakup: '60', predaj: '66' },
  [POLOZKY_17.kladenie]: { nakup: '12', predaj: '13.2' },
  [POLOZKY_17.montazKond]: { nakup: '15', predaj: '16.5' },
  [POLOZKY_17.montazZlabov]: { nakup: '8', predaj: '8.8' },
  [POLOZKY_17.tlakova]: { nakup: '50', predaj: '55' },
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

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const kusyV = (...predvolene: MiestoKusu[]): ZdrojMnozstva => ({ druh: 'kusyVMiestnostiach', predvolene })
/** Množstvo na trase: kusy × dĺžka trasy (parameter `trasa`), voliteľne s deliteľom (žľab má 2 m). */
const naTrase = (x: Omit<Extract<PravidloSucasti, { druh: 'hlavne' }>, 'druh' | 'zParametra'> = {}): PravidloSucasti => ({ druh: 'hlavne', zParametra: 'trasa', ...x })
const naKus = (krat: Cislo): PravidloSucasti => ({ druh: 'hlavne', krat })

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

// --- podmienky nad voľbami výskytu ------------------------------------------------------------------------------
const DO35: PodmienkaVyskytu = { parameter: 'vykon', znacka: 'do35' }
const DO5: PodmienkaVyskytu = { parameter: 'vykon', znacka: 'do5' }
const ZLAB: PodmienkaVyskytu = { parameter: 'vedenie', je: ['zlab'] }
const DRAZKA: PodmienkaVyskytu = { parameter: 'vedenie', je: ['drazka'] }
const ZEM: PodmienkaVyskytu = { parameter: 'vonku', je: ['zem'] }
const STENA: PodmienkaVyskytu = { parameter: 'vonku', je: ['stena'] }

/** Tiché vety v bloku klimatizácie (§2.1 bod 7) – drážka iba pri vedení v drážke, prívod vždy. */
const VETA_DRAZKA: PoznamkaVyskytu = {
  ak: DRAZKA,
  text: 'Drážku pre potrubie a jej vyspravenie zarátajte v Elektroinštalácii (Drážkovanie do panelu) alebo v Stavbe – práca (Drážky po rozvodoch).',
}
const VETA_PRIVOD: PoznamkaVyskytu = { text: 'Elektrický prívod ku klimatizácii (kábel a istič) sa ráta v Elektroinštalácii.' }
const VETA_PODHLAD: PoznamkaVyskytu = { text: 'Kazetová jednotka sa osádza do podhľadu – podhľad sa ráta v Stavbe – práca.' }

// ---------------------------------------------------------------------------------------------------------------
// Definícia
// ---------------------------------------------------------------------------------------------------------------

/** Definícia 17 nad odkazmi na cenník (`k.kat` – položky firmy aj nové súpravy, `k.sekcia`, `k.mj` – sekcia a MJ položky). */
export function definiciaKlimatizacie(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const cena = (nazov: string): Cena => {
    const id = k.kat(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  const sekcia = (nazov: string, zaloha: string) => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return s === '' ? zaloha : s.slice(0, 200)
  }
  const mj = (nazov: string, zaloha: string) => {
    const m = k.mj(nazov)?.trim() ?? ''
    return m === '' ? zaloha : m.slice(0, 20)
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

  type Zaloha = { sekcia: string; mj: string }
  const M: Zaloha = { sekcia: SEKCIE_17.material, mj: 'ks' }
  const MM: Zaloha = { sekcia: SEKCIE_17.material, mj: 'm' }
  const MB: Zaloha = { sekcia: SEKCIE_17.material, mj: 'bal' }
  const P: Zaloha = { sekcia: SEKCIE_17.prace, mj: 'ks' }
  const PM: Zaloha = { sekcia: SEKCIE_17.prace, mj: 'm' }

  /** Súčasť: riadok s položkou cenníka (názov riadku = názov položky – záloha zlúčeného riadku), sekcia a MJ položky. */
  function riadok(id: string, nazov: string, polozka: string, zaloha: Zaloha, x: Partial<Sucast> = {}): Sucast {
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
  /** Súčasť s cenou podľa voľby parametra (sekcia a MJ prvej položky mapy, názov riadku = ľudský názov). */
  function riadokPodla(id: string, nazov: string, parameter: string, mapa: Record<string, string>, zaloha: Zaloha, x: Partial<Sucast> = {}): Sucast {
    const prva = Object.values(mapa)[0] as string
    return { ...riadok(id, nazov, prva, zaloha, x), nazovRiadku: [nazov], cena: podla(parameter, mapa) }
  }

  // --- parametre jednotky (spoločné pre nástennú a kazetovú) --------------------------------------------------------
  const vonku: Parameter = {
    typ: 'info',
    id: 'vonku',
    nazov: 'Vonkajšia jednotka',
    podmienka: null,
    predvolena: 'stena',
    volby: [
      volba('stena', 'Na stenu', { neutralna: true }),
      volba('strop', 'Pod strop', { kratko: 'pod strop' }),
      volba('strecha', 'Na strechu', { kratko: 'na strechu' }),
      volba('zem', 'Na zem alebo balkón', { kratko: 'na zemi' }),
    ],
  }
  const trasa: Parameter = { typ: 'cislo', id: 'trasa', nazov: 'Dĺžka trasy', podmienka: null, jednotka: 'm', predvolene: '5', popis: 'na jednotku – od vnútornej po vonkajšiu' }

  /**
   * Súčasti jednotky v poradí bloku (jednotka · potrubie · kondenzát · vedenie · vonkajšia jednotka · práce – §2.2):
   * nástenná má kondenzát samospádom alebo čerpadielkom, kazetová hadicu 20 mm (čerpadlo má v sebe).
   */
  function sucastiJednotky(kazeta: boolean): Sucast[] {
    const kondenzat: Sucast[] = kazeta
      ? [riadok('hadica', 'Hadica kondenzátu', POLOZKY_17.hadica20, MM, { mnozstvo: naTrase() })]
      : [
          riadok('hadica', 'Hadica kondenzátu', POLOZKY_17.hadica16, MM, { mnozstvo: naTrase(), podmienka: { parameter: 'kondenzat', je: ['spad'] } }),
          riadok('cerpadlo', 'Čerpadielko kondenzátu', POLOZKY_17.cerpadlo, M, { podmienka: { parameter: 'kondenzat', je: ['cerpadlo'] } }),
          riadok('hadicka', 'Hadička k čerpadielku', POLOZKY_17.hadicka6, MM, { mnozstvo: naTrase(), podmienka: { parameter: 'kondenzat', je: ['cerpadlo'] } }),
        ]
    return [
      riadokPodla('jednotka', 'Jednotka – vnútorná a vonkajšia', 'vykon', kazeta ? { k35: POLOZKY_17.k35, k5: POLOZKY_17.k50 } : { k25: POLOZKY_17.n25, k35: POLOZKY_17.n35, k5: POLOZKY_17.n50 }, M),
      riadok('rura14', 'Medená rúra 1/4"', POLOZKY_17.rura14, MM, { mnozstvo: naTrase() }),
      riadok('rura38', 'Medená rúra 3/8"', POLOZKY_17.rura38, MM, { mnozstvo: naTrase(), podmienka: DO35 }),
      riadok('rura12', 'Medená rúra 1/2"', POLOZKY_17.rura12, MM, { mnozstvo: naTrase(), podmienka: DO5 }),
      riadok('kladenie', 'Kladenie potrubia', POLOZKY_17.kladenie, PM, { mnozstvo: naTrase() }),
      ...kondenzat,
      riadok('montazKond', 'Montáž odvodu kondenzátu', POLOZKY_17.montazKond, P),
      riadok('zlab', 'Žľab', POLOZKY_17.zlab, M, { mnozstvo: naTrase({ delitel: '2', textDelitela: 'žľab má' }), upravitelna: true, podmienka: ZLAB }),
      riadok('prechod', 'Prechod do steny', POLOZKY_17.prechod, M, { podmienka: ZLAB }),
      riadok('kryt', 'Kryt prechodu', POLOZKY_17.kryt, M, { podmienka: ZLAB }),
      riadok('koleno', 'Ploché koleno', POLOZKY_17.koleno, M, { podmienka: ZLAB }),
      riadok('kut', 'Vnútorný kút', POLOZKY_17.kut, M, { podmienka: ZLAB }),
      riadok('spojka', 'Spojka žľabu', POLOZKY_17.spojka, M, { mnozstvo: naKus('2'), upravitelna: true, podmienka: ZLAB }),
      riadok('roh', 'Vonkajší roh žľabu', POLOZKY_17.roh, M, { zapnuta: false, podmienka: ZLAB }),
      riadok('uholL', 'Ľavý vertikálny uhol žľabu', POLOZKY_17.uholL, M, { zapnuta: false, podmienka: ZLAB }),
      riadok('uholP', 'Pravý vertikálny uhol žľabu', POLOZKY_17.uholP, M, { zapnuta: false, podmienka: ZLAB }),
      riadok('montazZlabov', 'Montáž žľabov', POLOZKY_17.montazZlabov, PM, { mnozstvo: naTrase(), podmienka: ZLAB }),
      riadok('skatula', 'Podomietková škatuľa', POLOZKY_17.skatula, M, { podmienka: DRAZKA }),
      riadok('vykruzenie', 'Vykruženie otvoru pre škatuľu', POLOZKY_17.vykruzenie, P, { podmienka: DRAZKA }),
      riadokPodla('konzola35', 'Konzola vonkajšej jednotky', 'vonku', { stena: POLOZKY_17.stena35, strop: POLOZKY_17.strop, strecha: POLOZKY_17.strecha35 }, M, {
        podmienka: { vsetky: [DO35, { nie: ZEM }] },
      }),
      riadokPodla('konzola5', 'Konzola vonkajšej jednotky', 'vonku', { stena: POLOZKY_17.stena50, strop: POLOZKY_17.strop, strecha: POLOZKY_17.strecha50 }, M, {
        podmienka: { vsetky: [DO5, { nie: ZEM }] },
      }),
      riadok('podstavec35', 'Podstavec vonkajšej jednotky', POLOZKY_17.zem35, MB, { podmienka: { vsetky: [DO35, ZEM] } }),
      riadok('podstavec5', 'Podstavec vonkajšej jednotky', POLOZKY_17.zem50, MB, { podmienka: { vsetky: [DO5, ZEM] } }),
      riadok('hmozdinky', 'Hmoždinky ku konzole', POLOZKY_17.hmozdinka, M, { mnozstvo: naKus('4'), upravitelna: true, podmienka: STENA }),
      riadok('silentbloky', 'Silentbloky', POLOZKY_17.silentbloky, MB, { podmienka: { nie: ZEM } }),
      riadok('montazVonk', 'Montáž vonkajšej jednotky', POLOZKY_17.montazVonk, P),
      riadok('montazVnut', 'Montáž vnútornej jednotky', POLOZKY_17.montazVnut, P),
      riadok('prieraz', 'Prieraz steny', POLOZKY_17.prieraz, P, { mnozstvo: naKus('1'), upravitelna: true }),
      riadok('tlakova', 'Tlaková skúška a uvedenie do prevádzky', POLOZKY_17.tlakova, P),
    ]
  }

  type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mnozstvo' | 'sucasti'> & Partial<Dlazdica>
  /** Vec bez hlavného riadku (všetky riadky sú súčasti s prepínačom), MJ ks, cena dlaždice žiadna. */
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
  /** Dlaždica s hlavným riadkom = jedna položka cenníka (Cestovné, Likvidácia stavebnej sute). */
  function polozkova(id: string, nazov: string, ikona: string, polozka: string, mnozstvo: ZdrojMnozstva): Dlazdica {
    return {
      id,
      nazov,
      ikona,
      mj: mj(polozka, P.mj),
      sekcia: sekcia(polozka, P.sekcia),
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

  // 1) Klimatizácia (nástenná) – výkon podľa plochy miestnosti (≤ 25 m² 2,5 kW, ≤ 35 m² 3,5 kW, inak 5 kW)
  const klima = vec({
    id: 'klima',
    nazov: 'Klimatizácia',
    ikona: 'klima',
    tvary: ['klimatizácia', 'klimatizácie', 'klimatizácií'],
    mnozstvo: kusyV({ znacka: 'obyvacka' }, { znacka: ZNACKA_SPALNA }, { znacka: 'izba', okrem: ['kuchyna', 'mokra'] }),
    opakovanie: { pridatText: 'ďalšiu klimatizáciu s iným nastavením' },
    navrhMnozstva: { text: 'Do každej izby', velicina: 'miestnostiSoZnackou', znacka: 'izba', okrem: ['kuchyna', 'mokra'] },
    parametre: [
      {
        typ: 'cena',
        id: 'vykon',
        nazov: 'Výkon',
        podmienka: null,
        predvolena: 'k35',
        pravidlo: null,
        ukazCenu: true,
        vlastna: null,
        // cenu nesie mapa súčasti „Jednotka“ (vec nemá hlavný riadok) – voľby sú bez položky cenníka
        volby: [
          vCena('k25', 'do 2,5 kW', { kratko: '2,5 kW', znacky: ['do35'] }),
          vCena('k35', 'do 3,5 kW', { kratko: '3,5 kW', znacky: ['do35'] }),
          vCena('k5', 'do 5 kW', { kratko: '5 kW', znacky: ['do5'] }),
        ],
        podlaPlochy: {
          velicina: 'podlaha',
          pasma: [
            { do: '25', volba: 'k25' },
            { do: '35', volba: 'k35' },
            { do: null, volba: 'k5' },
          ],
        },
      },
      vonku,
      trasa,
      {
        typ: 'info',
        id: 'vedenie',
        nazov: 'Vedenie potrubia',
        podmienka: null,
        predvolena: 'zlab',
        volby: [volba('zlab', 'V žľabe na stene', { neutralna: true }), volba('drazka', 'V drážke pod omietkou', { kratko: 'v drážke' })],
      },
      {
        typ: 'info',
        id: 'kondenzat',
        nazov: 'Odvod kondenzátu',
        podmienka: null,
        predvolena: 'spad',
        volby: [volba('spad', 'Samospádom', { neutralna: true }), volba('cerpadlo', 'Čerpadielkom', { kratko: 's čerpadielkom' })],
      },
    ],
    poznamky: [VETA_DRAZKA, VETA_PRIVOD],
    sucasti: sucastiJednotky(false),
  })

  // 2) Kazetová klimatizácia – do podhľadu, 3,5 alebo 5 kW podľa plochy (≤ 35 m²)
  const kazeta = vec({
    id: 'kazeta',
    nazov: 'Kazetová klimatizácia',
    ikona: 'klima',
    tvary: ['kazetová klimatizácia', 'kazetové klimatizácie', 'kazetových klimatizácií'],
    mnozstvo: kusyV({ znacka: 'obyvacka' }, { znacka: 'izba', okrem: ['mokra'] }),
    opakovanie: { pridatText: 'ďalšiu kazetovú klimatizáciu s iným nastavením' },
    parametre: [
      {
        typ: 'cena',
        id: 'vykon',
        nazov: 'Výkon',
        podmienka: null,
        predvolena: 'k35',
        pravidlo: null,
        ukazCenu: true,
        vlastna: null,
        volby: [vCena('k35', 'do 3,5 kW', { kratko: '3,5 kW', znacky: ['do35'] }), vCena('k5', 'do 5 kW', { kratko: '5 kW', znacky: ['do5'] })],
        podlaPlochy: {
          velicina: 'podlaha',
          pasma: [
            { do: '35', volba: 'k35' },
            { do: null, volba: 'k5' },
          ],
        },
      },
      vonku,
      trasa,
      {
        typ: 'info',
        id: 'vedenie',
        nazov: 'Vedenie potrubia',
        podmienka: null,
        predvolena: 'podhlad',
        volby: [
          volba('podhlad', 'Nad podhľadom', { neutralna: true }),
          volba('zlab', 'V žľabe na stene', { kratko: 'v žľabe' }),
          volba('drazka', 'V drážke pod omietkou', { kratko: 'v drážke' }),
        ],
      },
    ],
    poznamky: [VETA_DRAZKA, VETA_PRIVOD, VETA_PODHLAD],
    sucasti: sucastiJednotky(true),
  })

  // 3) Na záver – cestovné (výjazdy) a likvidácia sute z prierazov
  const cestovne = polozkova('cestovne', 'Cestovné', 'auto', POLOZKY_17.cestovne, { druh: 'kusy', predvolene: '1' })
  const sut = polozkova('sut', 'Likvidácia stavebnej sute', 'sut', POLOZKY_17.sut, { druh: 'vypinac' })

  const odporucanie: Odporucanie = {
    podmienka: { vsetky: [{ niektora: [{ dlazdica: 'klima' }, { dlazdica: 'kazeta' }] }, { nie: { dlazdica: 'cestovne' } }, { nie: { dlazdica: 'sut' } }] },
    text: 'K montáži klimatizácie sa ráta cestovné a likvidácia sute z prierazov.',
    dlazdica: 'cestovne',
    aj: [vs('sut')],
    tlacidlo: 'Pridať oboje',
    frazy: ['cestovne a sut', 'cestovne aj sut'],
  }

  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'odporucania'> & Partial<Krok>, zaloha: string): Krok => ({
    sekcia: (najcastejsiaSekcia(x.dlazdice) ?? zaloha).slice(0, 200),
    detaily: null,
    odporucania: [],
    ...x,
  })

  return {
    format: 1,
    modulKod: KOD_MODULU_17,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'jednotky', nazov: 'Jednotky', otazka: 'Kam pôjdu klimatizácie?', dlazdice: [klima, kazeta], vlastnaPraca: false }, SEKCIE_17.material),
      krok({ id: 'zaver', nazov: 'Na záver', otazka: 'Čo ešte patrí ku klimatizácii?', dlazdice: [cestovne, sut], odporucania: [odporucanie], vlastnaPraca: true }, SEKCIE_17.prace),
    ],
    rychleStarty: RYCHLE_STARTY_17,
    prepisPodlaPolozky: true,
    zlucitRiadky: true,
    predajZCennika: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§2.2) – výkon sa v každej miestnosti navrhne podľa jej plochy; Na záver iba s klimatizáciou
// ---------------------------------------------------------------------------------------------------------------

const S_KLIMOU: PodmienkaStavu = { dlazdica: 'klima' }
const NA_ZAVER: VyskytStartu[] = [vs('cestovne', { ak: S_KLIMOU }), vs('sut', { ak: S_KLIMOU })]

export const RYCHLE_STARTY_17: RychlyStart[] = [
  {
    id: 'obyvackaSpalna',
    nazov: 'Obývačka a spálňa',
    ikona: 'klima',
    vyskyty: [vs('klima', { miestnosti: { druh: 'soZnackou', znacky: ['obyvacka', ZNACKA_SPALNA] } }), ...NA_ZAVER],
    bezMiesta: 'Zákazka nemá obývačku ani spálňu.',
  },
  {
    id: 'izby',
    nazov: 'Do každej izby',
    ikona: 'domov',
    vyskyty: [vs('klima', { miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['kuchyna', 'mokra'] } }), ...NA_ZAVER],
    bezMiesta: 'Zákazka nemá izby.',
  },
  {
    id: 'obyvacka',
    nazov: 'Jedna do obývačky',
    ikona: 'klima',
    vyskyty: [vs('klima', { miestnosti: { druh: 'prvaSoZnackou', znacka: 'obyvacka' } }), ...NA_ZAVER],
    bezMiesta: 'Zákazka nemá obývačku.',
  },
]
