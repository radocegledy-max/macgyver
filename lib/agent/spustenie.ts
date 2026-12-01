/**
 * Spustenie skriptu firmy (docs/AGENT.md §3) – čistá funkcia nad rozpočtom zákazky a cenníkmi: kroky idú po poradí
 * nad priebežným stavom a výsledok je **jedna dávka** operácií (`lib/operacie`) = jedno Vrátiť. Beží bez AI.
 *
 * Skript nič nemaže ani neprepisuje: položka, ktorá v konfigurátore už je, sa preskočí; dlaždica, ktorá už má výskyt,
 * ostane; prirážku a texty mení iba krok, ktorý to výslovne hovorí. Čo pribudlo, čo sa preskočilo a prečo, povie
 * `VysledokSpustenia` – vetu pre panel skladá `vetyVysledku` (čísla z enginu – `rozdielDavky`).
 */
import type { Cislo, Miestnost, Rozpocet, Vymera } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { norm } from '@/lib/kalkulacia/format'
import { aktivneDlazdice, modulyVazieb, najdiDlazdicu, obsahDefinicie, pridajZoStartu, rozdelenieNavrhu, type MiestoVeci } from '@/lib/kalkulacia/konfigurator'
import { modulyNaCitanie, zdrojeDefinicie, zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, NavrhMnozstva, Rozmiestnenie, RychlyStart, SnimkaCeny, Uuid, VyskytStartu, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, konfigModulu } from '@/lib/konfigurator/dynamicky/akcie'
import { podobaKonfiguratora, vPodobe } from '@/lib/konfigurator/dynamicky/podoba'
import { vetaBezPrepojenia } from '@/lib/konfigurator/dynamicky/prace'
import { doplnZavisle, operacieKonfiguratora, type Definicie } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, naPresnost } from '@/lib/operacie'
import type { PolozkaKonfiguratora, SekciaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { operacieZostavy, predvoleneVolby, rozvinZostavu, vybraneRiadky } from '@/lib/zostavy'
import type { BeznaVymera, PolozkaZostavy } from '@/lib/zostavy/typy'
import type { KrokSkriptu, MiestaKusov, MiestoKusov, PovodSkriptu } from './kroky'
import { druhDlazdice } from './texty'
import { katalogyDlazdic } from './upravy'
import { jeKusNaMieste, vlastneZoStartu } from './zo-zakazky'

/** Cenník konfigurátora (aktívne položky) v tvare, s ktorým pracujú zostavy. */
export type CennikKonfiguratora = { sekcie: readonly SekciaKonfiguratora[]; podlaId: ReadonlyMap<string, PolozkaKonfiguratora> }

export type KontextSpustenia = {
  /** cenník každého konfigurátora, ktorého sa skript týka */
  cenniky: Readonly<Record<string, CennikKonfiguratora>>
  /** zostavy krokov `zostava` podľa id (aj neaktívne – skript ich použije, ak existujú) */
  zostavy: Readonly<Record<string, Zostava>>
  /** položky cenníka skriptu, ktoré sú archivované (dôvod preskočenia) */
  archivovane: ReadonlySet<string>
  /** revízie definícií (pripnuté aj aktívne) a aktívna revízia podľa konfigurátora */
  definicie: Definicie
  aktivneDefinicie: Readonly<Record<string, Uuid>>
  /** aktuálne ceny položiek cenníka definície podľa konfigurátora (snímka do volieb) */
  cenyDefinicii: Readonly<Record<string, Readonly<Record<Uuid, SnimkaCeny>>>>
  /** bežné výmery firmy (názov a MJ výmery, ktorú zákazka nemá) */
  bezneVymery: readonly BeznaVymera[]
  noveId: () => string
  /**
   * kolo k22 (A5, R5): odkiaľ skript je – skript zo zvyklosti (`zvyklost`, položky naučené zo starších ponúk) v konfigurátore
   * s dlaždicami nepridá pôvodnú položku, ktorú rieši dlaždica; skript zo zákazky ju nesie verne (chýba = zo zákazky)
   */
  povod?: PovodSkriptu
}

export type DovodPreskocenia =
  /** položka cenníka v konfigurátore zákazky už je */
  | 'uzVZakazke'
  | 'archivovana'
  /** položka už nie je v cenníku tohto konfigurátora */
  | 'mimoKonfiguratora'
  | 'neznamyKonfigurator'
  | 'zostavaNeexistuje'
  /** konfigurátor nemá dlaždice (nie je dynamický) */
  | 'bezDefinicie'
  | 'rychlyStartNeexistuje'
  /** dlaždica už má výskyt – skript ju nemení */
  | 'dlazdicaUzMaVyskyt'
  /** skupina materiálu (02) už je v zákazke – skript ju nemení */
  | 'materialUzPridany'
  /** skupina materiálu, ktorej práca v zdrojovom konfigurátore (`zdroj`) nie je – materiál by sa nerátal */
  | 'bezPrace'

/** `zdroj` = kód zdrojového konfigurátora pri dôvode `bezPrace` („práca v Stavbe – práca nie je“). */
export type Preskocena = { dovod: DovodPreskocenia; nazov: string; modul: string | null; zdroj?: string }

/**
 * Kusy veci zo skriptu v tejto zákazke (kolo k22 A1, R3) – čo povie veta: miestnosť pôvodnej zákazky, ktorú táto
 * nemá (`chyba` – kusy sa vynechali), počet zo skriptu spred k22 nahradený návrhom dlaždice (`navrh`), alebo počet,
 * ktorý ostal na predvolenom mieste, lebo skript nevie, kde boli kusy (`predvolene`).
 */
export type KusyZoSkriptu =
  | { druh: 'chyba'; modul: string; vec: string; miestnost: string; kusy: Cislo }
  | { druh: 'navrh'; modul: string; vec: string; skript: Cislo; tu: Cislo; navrh: Pick<NavrhMnozstva, 'velicina' | 'text'> }
  | { druh: 'predvolene'; modul: string; vec: string; kusy: Cislo }

/**
 * Pôvodná položka kroku, ktorú v konfigurátore s dlaždicami rieši dlaždica (kolo k22 A5) – nepridala sa; `zapnuta` =
 * tá dlaždica už v zákazke je.
 */
export type PolozkaVDlazdici = { modul: string; nazov: string; dlazdica: string; zapnuta: boolean }

export type VysledokSpustenia = {
  operacie: Operacia[]
  /** pridané položky podľa konfigurátora (v poradí prvého pridania) */
  pridane: { modul: string; pocet: number }[]
  /** konfigurátory, ktoré skript zapol */
  zapnute: string[]
  /** výskyty dlaždíc z rýchleho štartu podľa konfigurátora */
  vyskyty: { modul: string; pocet: number }[]
  /** koľko z výskytov sú veci (kusy po miestnostiach – kolo k20, C2: „84 prác“ → „62 prác a 22 vecí“); chýba = 0 */
  veci?: number
  /** koľko z výskytov sú položky – materiál a výrobky (`druhDlazdice`, kolo k21 C12: nie „10 prác v Stavbe – materiál“); chýba = 0 */
  polozky?: number
  prirazky: { modul: string; pred: Cislo; po: Cislo }[]
  texty: { modul: string; polia: ('poznamky' | 'termin' | 'platby')[] }[]
  /** výmery bez hodnoty, na ktoré pridané položky čakajú (aj nové, ktoré skript pridal bez hodnoty) */
  cakajuNaVymery: { kod: string; nazov: string; polozky: number }[]
  /** pridané položky bez množstva (výmera × koeficient bez hodnoty výmery) */
  bezMnozstva: number
  /** zákazka nemá miestnosti – riadky prác (nie vecí) ostanú bez množstva, kým ich krok Výmery nedoplní */
  bezMiestnosti: boolean
  /** zákazka nemá miestnosti a skript pridal veci (kusy po miestnostiach) – kusy sú pod týmto miestom („Inde“) */
  veciInde: string | null
  /**
   * veci, ktoré skript nemal kam dať (návrh „do každej miestnosti s oknom“ bez takej miestnosti …); kolo k16: aj podlaha
   * bez miestnosti výberu – `veta` = prečo, keď to nie je miestnosť (podlaha ako pokládka bez pokládky v 01); kolo k20
   * (C10): `zdroj` = dlaždica iného konfigurátora (kód a názov), z ktorej sa navrhuje – je zvolená, ale bez miestností
   * („plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti“)
   */
  bezMiesta: { nazov: string; modul: string; miesto: MiestoVeci; veta?: string; zdroj?: { modul: string; dlazdica: string } }[]
  preskocene: Preskocena[]
  /** kolo k22 (A1): kusy vecí, ktoré skript nedal tam, kde boli v pôvodnej zákazke (vety) */
  kusyVeci?: KusyZoSkriptu[]
  /** kolo k22 (A5): pôvodné položky kroku, ktoré rieši dlaždica konfigurátora (nepridali sa) */
  vDlazdici?: PolozkaVDlazdici[]
}

/** Operácia skriptu sa nedala aplikovať (nemalo by nastať – kroky sa skladajú nad priebežným stavom). */
export class ChybaSkriptu extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaSkriptu'
  }
}

type Priebeh = {
  r: Rozpocet
  v: VysledokSpustenia
}

function pridajOperacie(p: Priebeh, nove: readonly Operacia[]): void {
  if (nove.length === 0) return
  const a = aplikujDavku(p.r, nove)
  if (!a.ok) throw new ChybaSkriptu(a.chyba.sprava)
  p.r = a.rozpocet
  p.v.operacie.push(...nove)
}

function pripocitaj(zoznam: { modul: string; pocet: number }[], modul: string, pocet: number): void {
  if (pocet === 0) return
  const x = zoznam.find((z) => z.modul === modul)
  if (x) x.pocet += pocet
  else zoznam.push({ modul, pocet })
}

/** Zapne konfigurátor (ak je vypnutý); neznámy → false a preskočený krok. */
function zapni(p: Priebeh, kod: string, nazovKroku: string): boolean {
  const m = p.r.moduly.find((x) => x.kod === kod)
  if (!m) {
    p.v.preskocene.push({ dovod: 'neznamyKonfigurator', nazov: nazovKroku, modul: kod })
    return false
  }
  if (!m.zapnuty) {
    pridajOperacie(p, [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: true } }])
    if (!p.v.zapnute.includes(kod)) p.v.zapnute.push(kod)
  }
  return true
}

/** Výmera, ktorú zákazka nemá: pridá sa bez hodnoty (názov a MJ z bežných výmer, inak z MJ položky). */
function novaVymera(kod: string, nazov: string, mj: string): Operacia {
  return { typ: 'vymera.pridaj', vymera: { kod, nazov: nazov.slice(0, 200), mj: mj.slice(0, 20), hodnota: null, vyraz: null } }
}

/**
 * Položky zostavy alebo kroku `polozky` do konfigurátora – rovnako ako panel zostavy s predvoleným výberom:
 * rozvinutie nad cenníkom a výmerami, chýbajúce výmery sa pridajú bez hodnoty (naviazané položky na ne počkajú),
 * položky, ktoré už v konfigurátore sú, a vynechané sa preskočia.
 */
function pridajPolozky(p: Priebeh, modul: string, vsetky: readonly PolozkaZostavy[], k: KontextSpustenia): void {
  // kolo k22 (A5, R5): skript zo zvyklosti v konfigurátore s dlaždicami nepridá pôvodnú položku, ktorú rieši dlaždica
  // (podľa položky cenníka, nie názvu) – zdvojila by montáž; výsledok povie, ktorá dlaždica ju rieši
  const vDlazdici = k.povod === 'zvyklost' ? dlazdicePoloziek(p.r, modul, k) : new Map<string, { dlazdica: string; zapnuta: boolean }>()
  const polozky = vsetky.filter((x) => {
    const dl = vDlazdici.get(x.katalogPolozkaId)
    if (dl === undefined) return true
    ;(p.v.vDlazdici ??= []).push({ modul, nazov: x.nazov, ...dl })
    return false
  })
  if (polozky.length === 0) return
  const cennik = k.cenniky[modul]
  if (!cennik) {
    for (const x of polozky) p.v.preskocene.push({ dovod: 'mimoKonfiguratora', nazov: x.nazov, modul })
    return
  }
  const kontext = () => {
    const m = p.r.moduly.find((x) => x.kod === modul)
    return { cennik: cennik.podlaId, polozkyModulu: m?.polozky ?? [], vymery: p.r.vymery, bezneVymery: k.bezneVymery }
  }
  let navrh = rozvinZostavu({ polozky }, kontext())
  for (const x of navrh.vynechane) p.v.preskocene.push({ dovod: x.dovod, nazov: x.nazov, modul })
  for (const r of navrh.riadky) if (r.predvolene && r.pocetVPonuke > 0) p.v.preskocene.push({ dovod: 'uzVZakazke', nazov: r.polozka.nazov, modul })

  // výmery, ktoré zákazka nemá a vybraný riadok ich potrebuje → pridať bez hodnoty a rozvinúť znova (väzba)
  const potrebne = new Set(vybraneRiadky(navrh, predvoleneVolby(navrh)).flatMap((v) => (v.riadok.zdroj.druh === 'vymera' ? [v.riadok.zdroj.kod] : [])))
  const chybajuce = navrh.chybajuceVymery.filter((ch) => !ch.existuje && potrebne.has(ch.kod))
  if (chybajuce.length > 0) {
    pridajOperacie(
      p,
      chybajuce.map((ch) => novaVymera(ch.kod, ch.nazov, ch.mj)),
    )
    navrh = rozvinZostavu({ polozky }, kontext())
  }
  const vybrane = vybraneRiadky(navrh, predvoleneVolby(navrh))
  if (vybrane.length === 0) return
  const pridanie = operacieZostavy(p.r, modul, cennik.sekcie, vybrane, [], k.noveId)
  if (!pridanie) return
  pridajOperacie(p, pridanie.operacie)
  pripocitaj(p.v.pridane, modul, pridanie.polozky.length)
  const hodnoty = new Map<string, Vymera>(p.r.vymery.map((x) => [x.kod, x]))
  for (const v of vybrane) {
    if (v.vazba !== null && v.mnozstvo === null) {
      const vym = hodnoty.get(v.vazba)
      const x = p.v.cakajuNaVymery.find((c) => c.kod === v.vazba)
      if (x) x.polozky += 1
      else p.v.cakajuNaVymery.push({ kod: v.vazba, nazov: vym?.nazov ?? v.vazba, polozky: 1 })
    } else if (v.vazba === null && v.mnozstvo === null) p.v.bezMnozstva += 1
  }
}

/**
 * Položky cenníka, z ktorých sa skladá niektorá dlaždica konfigurátora (kolo k22 A5, R5): hlavný riadok, súčasti, cenové
 * voľby a pásma (`katalogyDlazdic` so všetkými súčasťami) → názov dlaždice (zapnutá v zákazke má prednosť, inak prvá
 * v poradí definície) a či v zákazke je. Skrytá dlaždica, ktorú zákazka nemá, sa nepočíta (nedá sa pridať); skupina
 * materiálu z prác iného konfigurátora (`zPrace`) iba keď v zákazke je (pridať sa dá iba cez prácu). Konfigurátor bez
 * definície = prázdne.
 */
function dlazdicePoloziek(r: Rozpocet, modul: string, k: KontextSpustenia): Map<string, { dlazdica: string; zapnuta: boolean }> {
  const out = new Map<string, { dlazdica: string; zapnuta: boolean }>()
  const def = definiciaModulu(r, modul, k)
  if (!def) return out
  const konfig = r.moduly.find((m) => m.kod === modul)?.konfig ?? null
  const katalogy = katalogyDlazdic(def.definicia, { vsetkySucasti: true })
  for (const krok of def.definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const zapnuta = konfig !== null && jeZapnuta(konfig, dl.id)
      if ((dl.skryta || dl.mnozstvo.druh === 'zPrace') && !zapnuta) continue
      for (const id of katalogy[dl.id] ?? []) if (!out.has(id) || (zapnuta && !out.get(id)?.zapnuta)) out.set(id, { dlazdica: dl.nazov, zapnuta })
    }
  }
  return out
}

/** Položky kroku ako položky zostavy (všetky predvolene vybrané, bez alternatív). */
function polozkyKroku(krok: Extract<KrokSkriptu, { druh: 'polozky' }>, k: KontextSpustenia): PolozkaZostavy[] {
  return krok.polozky.map((x, i) => ({
    id: `krok-${i}`,
    katalogPolozkaId: x.katalogPolozkaId,
    poradie: i + 1,
    pravidlo: x.pravidlo,
    predvolene: true,
    skupina: '',
    nazov: k.cenniky[krok.modul]?.podlaId.get(x.katalogPolozkaId)?.nazov ?? x.nazov,
    mj: '',
    sekcia: '',
    modulKod: krok.modul,
    aktivna: !k.archivovane.has(x.katalogPolozkaId),
  }))
}

/**
 * Definícia, ktorou sa riadia voľby konfigurátora: pripnutá revízia zákazky, inak aktívna. Konfigurátor bez obsahu
 * z dlaždíc berie najnovšiu aktívnu podobu – to isté pravidlo ako obrazovka (`podobaKonfiguratora`, kolo k24 R8, fáza C;
 * skript beží iba v upraviteľnej verzii).
 */
function definiciaModulu(r: Rozpocet, modul: string, k: KontextSpustenia): { id: Uuid; definicia: DefiniciaKonfiguratora } | null {
  const m = r.moduly.find((x) => x.kod === modul)
  const aktivna = k.aktivneDefinicie[modul]
  const id = m?.konfig ? podobaKonfiguratora(m.konfig, m.konfig.definiciaId, aktivna, true, k.definicie) : (aktivna ?? null)
  const definicia = id ? k.definicie[id] : undefined
  return id && definicia ? { id, definicia } : null
}

function rychlyStartKroku(p: Priebeh, krok: Extract<KrokSkriptu, { druh: 'rychlyStart' }>, k: KontextSpustenia): void {
  const def = definiciaModulu(p.r, krok.modul, k)
  if (!def) {
    p.v.preskocene.push({ dovod: 'bezDefinicie', nazov: krok.nazov, modul: krok.modul })
    return
  }
  let vyskyty: readonly VyskytStartu[] = []
  let vsetkyZPrace: RychlyStart['vsetkyZPrace']
  let podlaZakazky = false
  if (krok.start.druh === 'definicia') {
    const id = krok.start.id
    const s = def.definicia.rychleStarty.find((x) => x.id === id)
    if (!s) {
      p.v.preskocene.push({ dovod: 'rychlyStartNeexistuje', nazov: krok.nazov, modul: krok.modul })
      return
    }
    vyskyty = s.vyskyty
    vsetkyZPrace = s.vsetkyZPrace
    // štart „Podľa zákazky“ (kolo k17, U11) – v tejto zákazke podľa jej obsahu (kroky skôr v poradí modulov už bežali)
    podlaZakazky = s.podlaZakazky === true
  }
  const m = p.r.moduly.find((x) => x.kod === krok.modul)
  if (!m) return
  const konfig: KonfigModulu = vPodobe(konfigModulu(m, def.id), def.id)
  // kolo k22 (A1): kusy vecí podľa miest z pôvodnej zákazky (skript spred k22 – podľa návrhu dlaždice)
  if (krok.start.druh === 'vyskyty') vyskyty = vyskytyPodlaMiest(p, krok.modul, krok.start, def.definicia, konfig)
  // materiál z prác (02): práce zdrojov v priebežnom stave skriptu (01 pred 02 – poradie konfigurátorov)
  const zdroje = zdrojeDefinicie(def.definicia).length > 0 ? zdrojeGenerovania(p.r, k.definicie, def.definicia) : undefined
  // nové dlaždice z výskytov štartu; dlaždice zákazky ostávajú (štart iba pridáva – `pridajZoStartu`); „Materiál ku
  // všetkým prácam“ sa rozvinie nad aktuálnymi prácami (skupina, ktorú zákazka už má, ostane, ako je)
  // stav konfigurátorov, ktoré definícia iba číta (05 – podlaha ako pokládka podľa 01 tejto zákazky, kolo k16)
  const naCitanie = modulyNaCitanie(def.definicia)
  const ine = naCitanie.length > 0 ? zdrojeGenerovania(p.r, k.definicie, def.definicia, naCitanie) : undefined
  // definícia s kartami (05): podlaha bez miestnosti výberu sa nevloží a veta to povie (ako rýchly štart „nemá kam“)
  const sKartami = def.definicia.kroky.some((x) => [...x.dlazdice, ...(x.detaily?.dlazdice ?? [])].some((dl) => dl.kartyVolieb))
  const start: RychlyStart = {
    id: 'skript',
    nazov: krok.nazov,
    ikona: 'skript',
    vyskyty: [...vyskyty],
    ...(vsetkyZPrace ? { vsetkyZPrace } : {}),
    ...(sKartami ? { bezMiesta: 'Skript nemá kam dať podlahu.' } : {}),
    ...(podlaZakazky ? { podlaZakazky: true as const } : {}),
  }
  // obsah ostatných konfigurátorov zákazky (väzby dlaždíc – kolo k17) v priebežnom stave skriptu
  const obsah = modulyVazieb(def.definicia).length > 0 ? obsahDefinicie(p.r, def.definicia) : undefined
  const pridanie = pridajZoStartu(def.definicia, start, konfig, p.r.miestnosti, p.r.vypocetMiestnosti, k.noveId, zdroje, ine, obsah)
  // pevný počet pri dlaždici odvodenej z kariet (prechodové lišty) = vlastné množstvo („upravené · návrh“)
  const v = { ...pridanie, konfig: vlastneZoStartu(def.definicia, konfig, pridanie.konfig) }
  for (const pr of v.preskocene) {
    const { dlazdica: dl, dovod } = pr
    // vec bez miesta – veta „Nepridané: Radiátor – zákazka nemá miestnosť s oknom.“ (nie medzi preskočenými)
    if (pr.dovod === 'bezMiesta') {
      const podlaPrepojenia = vyskyty.some((x) => x.dlazdica === dl.id && x.podlaPrepojenia === true)
      if (!p.v.bezMiesta.some((y) => y.modul === krok.modul && y.nazov === dl.nazov)) {
        const zdroj = podlaPrepojenia ? zdrojBezMiestnosti(dl, ine, p.r.miestnosti.length) : null
        p.v.bezMiesta.push({ nazov: dl.nazov, modul: krok.modul, miesto: pr.miesto, ...(zdroj ? { zdroj } : podlaPrepojenia ? { veta: vetaBezPrepojenia(def.definicia, dl.id) } : {}) })
      }
      continue
    }
    // skupina, ktorej práca v zákazke nie je, sa nepridá; zapnutá dlaždica ostane – povie sa prečo (raz)
    const x: Preskocena =
      dovod === 'bezPrace'
        ? { dovod: 'bezPrace', nazov: dl.nazov, modul: krok.modul, zdroj: (dl.mnozstvo as Extract<typeof dl.mnozstvo, { druh: 'zPrace' }>).modul }
        : { dovod: dl.mnozstvo.druh === 'zPrace' ? 'materialUzPridany' : 'dlazdicaUzMaVyskyt', nazov: dl.nazov, modul: krok.modul }
    if (!p.v.preskocene.some((y) => y.dovod === x.dovod && y.modul === krok.modul && y.nazov === dl.nazov)) p.v.preskocene.push(x)
  }
  if (v.pridane.length === 0) return
  const ops = operacieKonfiguratora(p.r, k.definicie, { modul: krok.modul, konfig: v.konfig }, k.noveId, { ceny: k.cenyDefinicii[krok.modul] ?? null })
  pridajOperacie(p, ops)
  pripocitaj(
    p.v.vyskyty,
    krok.modul,
    v.pridane.reduce((n, x) => n + x.vyskyty, 0),
  )
  const veci = v.pridane.filter((x) => najdiDlazdicu(def.definicia, x.dlazdica)?.mnozstvo.druh === 'kusyVMiestnostiach')
  const vyskytyVeci = veci.reduce((n, x) => n + x.vyskyty, 0)
  if (vyskytyVeci > 0) p.v.veci = (p.v.veci ?? 0) + vyskytyVeci
  const vyskytyPoloziek = v.pridane.reduce((n, x) => {
    const dl = najdiDlazdicu(def.definicia, x.dlazdica)
    return dl && druhDlazdice(def.definicia, dl) === 'polozka' ? n + x.vyskyty : n
  }, 0)
  if (vyskytyPoloziek > 0) p.v.polozky = (p.v.polozky ?? 0) + vyskytyPoloziek
  if (p.r.miestnosti.length === 0) {
    // bez miestností: práce čakajú na miestnosti, veci (kusy po miestnostiach) idú pod „Inde“; v definícii s vecami bez
    // plôch (03) na miestnosti nečaká nič iné (Rozvody, Pomocný materiál) – veta o prácach by tam nebola pravdivá
    if (veci.length < v.pridane.length && (!maZdroj(def.definicia, ['kusyVMiestnostiach']) || maZdroj(def.definicia, ['miestnosti', 'odvodene']))) p.v.bezMiestnosti = true
    if (veci.length > 0) p.v.veciInde ??= def.definicia.texty.inde ?? 'Inde'
  }
}

/**
 * Výskyt štartu veci s kusmi po miestnostiach tejto zákazky (kolo k22 A1). Jadro (`konfigZRychlehoStartu`) vloží výskyt
 * s rozmiestnením, ktoré výskyt štartu nesie – tou istou cestou ide výskyt podľa prepojenia (`VyskytStartuSKodmi`, U4);
 * definícia ani uložený skript ho nemajú (schéma výskytu štartu je striktná). Overuje `skript-miesta.test.ts`.
 */
type VyskytStartuSKusmi = VyskytStartu & { rozmiestnenie: Rozmiestnenie }

const rovnakyNazov = (a: string, b: string) => norm(a.trim()).replace(/\s+/g, ' ') === norm(b.trim()).replace(/\s+/g, ' ')
const rovnakeZnacky = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((z) => b.includes(z))

/** Kam kusy výskytu zo skriptu pôjdu v tejto zákazke: rozmiestnenie a miestnosti pôvodnej zákazky, ktoré tu nie sú. */
export type RozmiestnenieZMiest = { rozmiestnenie: Rozmiestnenie; chybaju: MiestoKusov[] }

/**
 * Miesta kusov zo skriptu (kolo k22 A1, R3) → rozmiestnenie v tejto zákazke pre všetky výskyty jednej veci naraz:
 * 1. miestnosť s rovnakým názvom (bez diakritiky a veľkosti); 2. inak s rovnakým druhom – tie isté značky šablóny
 * (Detská izba → Izba); 3. inak miestnosť z návrhu dlaždice („do každej miestnosti s oknom“), ktorá ešte nemá kus tejto
 * veci z iného výskytu. Každá miestnosť tejto zákazky prijme kusy jednej pôvodnej miestnosti (v rámci výskytu);
 * čo nemá kam, je v `chybaju` (nepridá sa nikam inam). Kusy „Inde“ ostanú „Inde“. Napevno podľa názvu nič – rozhodujú
 * názvy, značky a okná miestností.
 */
export function rozmiestnenieZMiest(miesta: readonly MiestaKusov[], miestnosti: readonly Miestnost[], dl: Pick<Dlazdica, 'navrhMnozstva'>): RozmiestnenieZMiest[] {
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const kam = miesta.map(() => new Map<number, string>())
  const pouzite = miesta.map(() => new Set<string>())
  /** miestnosti, kam už kusy tejto veci idú (ktorýkoľvek výskyt) – návrh ich nedopĺňa (okno navyše) */
  const obsadene = new Set<string>()
  const prirad = (sedi: (e: MiestoKusov, m: Miestnost) => boolean, iba = false) => {
    miesta.forEach((x, v) =>
      x.miestnosti.forEach((e, i) => {
        if (kam[v]?.has(i)) return
        const m = zoradene.find((y) => !pouzite[v]?.has(y.kod) && !(iba && obsadene.has(y.kod)) && sedi(e, y))
        if (!m) return
        kam[v]?.set(i, m.kod)
        pouzite[v]?.add(m.kod)
        obsadene.add(m.kod)
      }),
    )
  }
  prirad((e, m) => rovnakyNazov(e.nazov, m.nazov))
  prirad((e, m) => e.znacky.length > 0 && rovnakeZnacky(e.znacky, m.znacky))
  if (dl.navrhMnozstva) {
    const vNavrhu = new Set(Object.keys(rozdelenieNavrhu(dl.navrhMnozstva, zoradene)))
    prirad((_, m) => vNavrhu.has(m.kod), true)
  }
  return miesta.map((x, v) => {
    const r: Rozmiestnenie = { miestnosti: {}, inde: x.inde }
    const chybaju: MiestoKusov[] = []
    x.miestnosti.forEach((e, i) => {
      const kod = kam[v]?.get(i)
      if (kod) r.miestnosti[kod] = d(r.miestnosti[kod] ?? '0').plus(e.kusy).toString()
      else chybaju.push(e)
    })
    return { rozmiestnenie: r, chybaju }
  })
}

/**
 * Vložené výskyty kroku v tejto zákazke (kolo k22 A1, R3): vec s miestami zo skriptu dostane kusy do miestností tejto
 * zákazky (`rozmiestnenieZMiest`), čo nemá kam, sa vynechá (veta); výskyt bez kusu sa nevloží. Skript spred k22 (krok bez
 * `miesta`) nesie pri kusoch v rôznych miestnostiach iba počet na predvolenom mieste (`jeKusNaMieste`): jediný výskyt
 * veci s návrhom dostane kusy podľa návrhu („v skripte 5, tu 3 miestnosti s oknom – dal som 3“), inak ostane predvolené
 * miesto a veta to povie. Zákazka bez miestností – všetko ako doteraz (kusy „Inde“).
 */
function vyskytyPodlaMiest(
  p: Priebeh,
  modul: string,
  start: Extract<KrokSkriptu, { druh: 'rychlyStart' }>['start'] & { druh: 'vyskyty' },
  definicia: DefiniciaKonfiguratora,
  konfig: KonfigModulu,
): readonly VyskytStartu[] {
  const miestnosti = p.r.miestnosti
  if (miestnosti.length === 0) return start.vyskyty
  // vec, ktorú zákazka už má (skript ju preskočí – „práca už je zvolená“), sa nerozmiestňuje ani nehlási
  const vec = (vs: VyskytStartu) => {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    return dl?.mnozstvo.druh === 'kusyVMiestnostiach' && (dl.kartyVolieb !== undefined || !jeZapnuta(konfig, dl.id)) ? dl : null
  }
  const out: (VyskytStartu | null)[] = [...start.vyskyty]
  const kusy: KusyZoSkriptu[] = []
  if (start.miesta) {
    // skript od k22: miesta – všetky výskyty jednej veci naraz (návrh dopĺňa až po názvoch a druhoch všetkých)
    const podlaVeci = new Map<string, number[]>()
    start.vyskyty.forEach((vs, i) => {
      if (start.miesta?.[i] && vec(vs)) podlaVeci.set(vs.dlazdica, [...(podlaVeci.get(vs.dlazdica) ?? []), i])
    })
    for (const indexy of podlaVeci.values()) {
      const dl = vec(start.vyskyty[indexy[0] as number] as VyskytStartu) as Dlazdica
      const r = rozmiestnenieZMiest(
        indexy.map((i) => start.miesta?.[i] as MiestaKusov),
        miestnosti,
        dl,
      )
      indexy.forEach((i, j) => {
        const x = r[j] as RozmiestnenieZMiest
        for (const e of x.chybaju) kusy.push({ druh: 'chyba', modul, vec: dl.nazov, miestnost: e.nazov, kusy: e.kusy })
        const spolu = Object.values(x.rozmiestnenie.miestnosti).reduce((s, n) => s.plus(n), d(x.rozmiestnenie.inde))
        const vs = start.vyskyty[i] as VyskytStartu
        const sKusmi: VyskytStartuSKusmi = { ...vs, miestnosti: null, mnozstvo: null, rozmiestnenie: x.rozmiestnenie }
        out[i] = spolu.gt(0) ? sKusmi : null
      })
    }
  } else {
    // skript spred k22: počet na predvolenom mieste – jediný výskyt veci s návrhom podľa návrhu, inak veta
    start.vyskyty.forEach((vs, i) => {
      const dl = vec(vs)
      if (!dl || !jeKusNaMieste(definicia, vs) || vs.mnozstvo?.druh !== 'pevne') return
      const pocet = vs.mnozstvo.hodnota
      const jediny = start.vyskyty.filter((x) => x.dlazdica === vs.dlazdica).length === 1
      const tu = dl.navrhMnozstva ? Object.values(rozdelenieNavrhu(dl.navrhMnozstva, miestnosti)).reduce((s, n) => s.plus(n), d('0')) : d('0')
      if (dl.navrhMnozstva && jediny && tu.gt(0)) {
        out[i] = { ...vs, mnozstvo: { druh: 'navrh' } }
        if (!tu.eq(pocet)) kusy.push({ druh: 'navrh', modul, vec: dl.nazov, skript: pocet, tu: tu.toString(), navrh: { velicina: dl.navrhMnozstva.velicina, text: dl.navrhMnozstva.text } })
        return
      }
      kusy.push({ druh: 'predvolene', modul, vec: dl.nazov, kusy: pocet })
    })
  }
  if (kusy.length > 0) p.v.kusyVeci = [...(p.v.kusyVeci ?? []), ...kusy]
  return out.filter((x): x is VyskytStartu => x !== null)
}

/**
 * Dlaždica iného konfigurátora, podľa ktorej sa vec navrhuje (prepojenie), je zvolená, ale bez miestností (kolo k20,
 * C10 – skript v zákazke bez miestností, alebo pokládka, ktorej miestnosti ešte nikto nepriradil): kód a názov zdroja
 * pre vetu „plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti“. Zdroj tú dlaždicu nemá (vypnutý, bez výskytu),
 * alebo má výskyt s miestnosťou → null (ostáva veta definície „V Stavbe – práca sa podlaha nekladie.“).
 */
function zdrojBezMiestnosti(dl: Dlazdica, ine: Readonly<Record<string, ZdrojPrac>> | undefined, miestnostiZakazky: number): { modul: string; dlazdica: string } | null {
  const p = dl.prepojenie
  const z = p ? ine?.[p.modul] : undefined
  if (!p || !z?.zapnuty || !z.definicia || !z.konfig || !aktivneDlazdice(z.definicia, z.konfig).has(p.dlazdica)) return null
  const vyskyty = z.konfig.dlazdice[p.dlazdica]?.vyskyty ?? []
  const sMiestnostou = (v: (typeof vyskyty)[number]) => v.miestnosti.length > 0 || Object.keys(v.rozmiestnenie?.miestnosti ?? {}).length > 0 || (v.plochy?.length ?? 0) > 0
  if (vyskyty.length === 0 || (miestnostiZakazky > 0 && vyskyty.some(sMiestnostou))) return null
  return { modul: p.modul, dlazdica: najdiDlazdicu(z.definicia, p.dlazdica)?.nazov ?? p.dlazdica }
}

/** Niektorá dlaždica definície má zdroj množstva z `zdroje` (veci: kusy po miestnostiach; plochy: miestnosti, odvodené). */
function maZdroj(definicia: DefiniciaKonfiguratora, zdroje: readonly string[]): boolean {
  return definicia.kroky.some((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((dl) => zdroje.includes(dl.mnozstvo.druh)))
}

const rovnakyJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Spustí skript nad rozpočtom: jedna dávka operácií a čo sa stalo. Výnimka `ChybaSkriptu` = operácia sa nedala
 * aplikovať (volajúci povie „Skript sa nepodarilo spustiť“); `ChybaZosuladenia` = chýba revízia definície.
 */
export function spustiSkript(rozpocet: Rozpocet, kroky: readonly KrokSkriptu[], k: KontextSpustenia): VysledokSpustenia {
  const p: Priebeh = {
    r: rozpocet,
    v: { operacie: [], pridane: [], zapnute: [], vyskyty: [], prirazky: [], texty: [], cakajuNaVymery: [], bezMnozstva: 0, bezMiestnosti: false, veciInde: null, bezMiesta: [], preskocene: [] },
  }
  for (const krok of kroky) {
    switch (krok.druh) {
      case 'konfiguratory':
        for (const kod of krok.kody) zapni(p, kod, kod)
        break
      case 'zostava': {
        const z = k.zostavy[krok.zostavaId]
        if (!z) {
          p.v.preskocene.push({ dovod: 'zostavaNeexistuje', nazov: krok.nazov, modul: krok.modul })
          break
        }
        if (zapni(p, krok.modul, krok.nazov)) pridajPolozky(p, krok.modul, z.polozky, k)
        break
      }
      case 'polozky':
        if (zapni(p, krok.modul, krok.modul)) pridajPolozky(p, krok.modul, polozkyKroku(krok, k), k)
        break
      case 'rychlyStart':
        if (zapni(p, krok.modul, krok.nazov)) rychlyStartKroku(p, krok, k)
        break
      case 'prirazka': {
        const m = p.r.moduly.find((x) => x.kod === krok.modul)
        if (!m) {
          p.v.preskocene.push({ dovod: 'neznamyKonfigurator', nazov: krok.modul, modul: krok.modul })
          break
        }
        const nova = naPresnost(krok.prirazka, 'prirazka')
        if (d(nova).eq(m.prirazka)) break
        pridajOperacie(p, [{ typ: 'modul.uprav', modul: krok.modul, zmeny: { prirazka: nova } }])
        p.v.prirazky.push({ modul: krok.modul, pred: m.prirazka, po: nova })
        break
      }
      case 'texty': {
        const m = p.r.moduly.find((x) => x.kod === krok.modul)
        if (!m) {
          p.v.preskocene.push({ dovod: 'neznamyKonfigurator', nazov: krok.modul, modul: krok.modul })
          break
        }
        const zmeny: { poznamky?: string[]; termin?: typeof m.termin; platby?: typeof m.platby } = {}
        const polia: ('poznamky' | 'termin' | 'platby')[] = []
        if (krok.poznamky !== undefined && !rovnakyJson(krok.poznamky, m.poznamky)) {
          zmeny.poznamky = [...krok.poznamky]
          polia.push('poznamky')
        }
        if (krok.termin !== undefined && !rovnakyJson(krok.termin, m.termin)) {
          zmeny.termin = { ...krok.termin }
          polia.push('termin')
        }
        if (krok.platby !== undefined && !rovnakyJson(krok.platby, m.platby)) {
          zmeny.platby = krok.platby.map((x) => ({ ...x }))
          polia.push('platby')
        }
        if (polia.length === 0) break
        pridajOperacie(p, [{ typ: 'modul.uprav', modul: krok.modul, zmeny }])
        p.v.texty.push({ modul: krok.modul, polia })
        break
      }
    }
  }
  // zapnutie zdroja krokom `konfiguratory` (01 bol vypnutý) prepočíta materiál z jeho prác (02) v tej istej dávke;
  // dávka, ktorá závislé moduly už zosúladila, ostane bez zmeny (docs/KONFIGURATOR-MATERIAL.md §4.3, §9)
  p.v.operacie = doplnZavisle(rozpocet, k.definicie, p.v.operacie, k.noveId)
  return p.v
}

/** Nič nepribudlo ani sa nezmenilo. */
export function jePrazdny(v: VysledokSpustenia): boolean {
  return v.operacie.length === 0
}
