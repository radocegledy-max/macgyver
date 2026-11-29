/**
 * Čo rýchly štart v otvorenej zákazke nepridá a prečo (kolo k18 R3, docs/KOLO-K18.md) – čistá funkcia nad tvarom
 * definície a výsledkom `pridajZoStartu` (to isté jadro ako klik a odhad karty). Štart pridá menej, než by pridal
 * v zákazke so šablónami firmy, keď:
 *
 * - **vec nemá miesto** – návrh podľa okien / dverí, výber miestností, ktorý zákazka nemá (`PreskocenieStartu.bezMiesta`);
 *   v zákazke bez miestností je dôvodom to, že miestnosti nemá;
 * - **miestnosť nemá označenie svojej šablóny** (staršia zákazka – „Spálňa“ bez značky `spalna`): štart sa zopakuje
 *   nad tými istými miestnosťami so značkami šablón (miestnosť sa volá ako šablóna alebo „Šablóna 2“ – rovnako ako ju
 *   pomenuje `nazovNovejMiestnosti`); čo by tam pribudlo navyše, chýba pre označenie. Vec, ktorá iba prejde do inej
 *   miestnosti (WC do kúpeľne), nie je menej;
 * - **zákazka nemá miestnosti** – dlaždica z plôch miestností pribudne, ale nič sa z nej neráta;
 * - **iný konfigurátor nemá, podľa čoho** – výskyt „podľa prepojenia“ v štarte, ktorý pridáva aj iné veci; štart iba
 *   „ako v inom konfigurátore“ jeho obsah zrkadlí – čo tam nie je, sa nepripomína (veta definície, keď nepridá nič);
 * - **miestnosť nemá druh** (kolo k21 B11) – ručná miestnosť („Vlastný názov“: žiadna značka a žiadna šablóna) pri štarte
 *   s výberom podľa druhu (`soZnackou` vo výskyte štartu, predvolené miestnosti dlaždice alebo návrh kusov so značkou):
 *   štart do nej nedal nič, hoci s druhom výberu by do nej niečo dal („Pracovňa nemá druh miestnosti – štart ju
 *   vynecháva, pridajte ju ťuknutím“). Druh jej štart nedáva (otázka pre zadávateľa).
 *
 * Vety skladá `vetyNepridania` (karta štartu pred ťukom aj oznam po ťuku – rovnaké slová).
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { aktivneDlazdice, jePridana, najdiDlazdicu, pridajZoStartu, TEXT_MIESTA_VECI, zdrojPlochVolieb, type MiestoVeci } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, ObsahZakazky, RychlyStart, SablonaMiestnosti, StavDlazdice, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia/typy'
import { modulPodlaKodu } from '@/lib/moduly'

type VysledokStartu = ReturnType<typeof pridajZoStartu>

/** Vstup: to isté, čo dostane `pridajZoStartu` na karte štartu, a šablóny miestností firmy (Správa). */
export type VstupNepridania = {
  definicia: DefiniciaKonfiguratora
  konfig: KonfigModulu
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
  zdroje?: Readonly<Record<string, ZdrojPrac>>
  ine?: Readonly<Record<string, ZdrojPrac>>
  obsah?: ObsahZakazky
  /** aktívne šablóny miestností (názov a značky); bez nich sa označenie miestností neporovnáva */
  sablony?: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]
  /**
   * kódy iných konfigurátorov zákazky, ktoré majú pôvodné položky (riadky bez `konfigKluc`): dôvod „v konfigurátore …
   * zatiaľ nie je nič“ by o nich nebol pravdivý (fáza C k19 – staršia zákazka firmy)
   */
  povodneIne?: ReadonlySet<string>
}

/** Prečo dlaždica štartu nepribudne. */
export type DovodNepridania =
  /** vec nemá kam ísť (miestnosť s oknom, s dverami, vhodná) */
  | { druh: 'miesto'; miesto: MiestoVeci }
  /** zákazka nemá žiadnu miestnosť */
  | { druh: 'bezMiestnosti' }
  /** miestnosti zákazky nemajú označenie týchto šablón (názvy šablón v poradí) */
  | { druh: 'oznacenie'; sablony: string[] }
  /**
   * iný konfigurátor (`modul`) je vypnutý, nemá tie veci (`veci` = ich názvy tam; prázdne = nemá voľby), z nich
   * nič nevyjde (`bezNavrhu`), alebo nemá nič zvolené a má pôvodné položky, z ktorých sa nenavrhuje (`povodne`, fáza C k19)
   */
  | { druh: 'zdroj'; modul: string; stav: 'vypnuty' | 'bezVeci' | 'bezNavrhu' | 'povodne'; veci: string[] }

/** Jedna časť toho, čo štart nepridá. */
export type CastNepridania =
  /** tieto dlaždice štart nepridá vôbec */
  | { druh: 'dlazdice'; dlazdice: Dlazdica[]; dovod: DovodNepridania }
  /** do miestnosti štart nepridá nič (`nic`) alebo menej, lebo nemá označenie šablóny `sablona` */
  | { druh: 'miestnost'; miestnost: Pick<Miestnost, 'kod' | 'nazov'>; nic: boolean; sablona: string }
  /** dlaždice z plôch miestností pribudnú, ale v zákazke bez miestností sa z nich nič neráta */
  | { druh: 'nulove'; dlazdice: Dlazdica[] }
  /** ručné miestnosti bez druhu (bez značky aj šablóny), ktoré štart s výberom podľa druhu vynechal (kolo k21 B11) */
  | { druh: 'bezDruhu'; miestnosti: Pick<Miestnost, 'kod' | 'nazov'>[] }

export type NepridaneZoStartu = {
  /** štart by nepridal nič */
  nic: boolean
  casti: CastNepridania[]
  /**
   * dlaždice štartu „podľa prepojenia“, ktoré modul už má (karty z plôch práce – 09 Dlažba a obklad) a štart im nič
   * nepridal: patria do „Už sú v zákazke“, nie medzi nepridané (kolo k19 A3); jadro (`pridajZoStartu`) ich medzi
   * preskočené nedáva – zlučuje ich do kariet
   */
  uz: Dlazdica[]
  /**
   * štart „ako v inom konfigurátore“, ktorý nepridá nič: zapnuté zdrojové konfigurátory s pôvodnými položkami – veta
   * definície („V Zdravotechnike zatiaľ nie je nič …“) by o nich nebola pravdivá (fáza C k19)
   */
  povodneZdroja?: string[]
}

/** Deterministické id pre opakovanie štartu (výskyty sa neukladajú). */
function idOdhadu(): () => string {
  let n = 0
  return () => `nepridane-${++n}`
}

const normalizuj = (x: string) => x.trim().toLocaleLowerCase('sk')

/**
 * Šablóna, podľa ktorej miestnosť vznikla: rovnaký názov alebo „Názov N“ (`nazovNovejMiestnosti` – druhá miestnosť
 * z tej istej šablóny); prvá v poradí šablón.
 */
export function sablonaMiestnosti<S extends Pick<SablonaMiestnosti, 'nazov'>>(m: Pick<Miestnost, 'nazov'>, sablony: readonly S[]): S | null {
  const nazov = normalizuj(m.nazov)
  return (
    sablony.find((s) => {
      const zaklad = normalizuj(s.nazov)
      return zaklad !== '' && (nazov === zaklad || (nazov.startsWith(`${zaklad} `) && /^\d+$/.test(nazov.slice(zaklad.length + 1))))
    }) ?? null
  )
}

/**
 * Miestnosti zákazky so značkami ich šablón (staršia zákazka – miestnosť, ktorej šablóna medzičasom dostala značku):
 * `zmenene` = kódy miestností, ktorým značka pribudla, a ich šablóna.
 */
export function miestnostiSoZnackamiSablon(
  miestnosti: readonly Miestnost[],
  sablony: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[],
): { miestnosti: Miestnost[]; zmenene: Map<string, Pick<SablonaMiestnosti, 'nazov' | 'znacky'>> } {
  const zmenene = new Map<string, Pick<SablonaMiestnosti, 'nazov' | 'znacky'>>()
  const out = miestnosti.map((m) => {
    const s = sablonaMiestnosti(m, sablony)
    const chybaju = s ? s.znacky.filter((z) => !m.znacky.includes(z)) : []
    if (!s || chybaju.length === 0) return m
    zmenene.set(m.kod, s)
    return { ...m, znacky: [...m.znacky, ...chybaju] }
  })
  return { miestnosti: out, zmenene }
}

const SPOLU = '\u0000spolu'
const INDE = '\u0000inde'

/**
 * Koľko dlaždica po štarte má po miestnostiach: kusy veci (aj „Inde“), miestnosť výskytu z plôch = 1, plocha práce
 * = 1, výskyt bez miestnosti (kusy, vlastné množstvo) = jeho kusy alebo 1.
 */
function mnozstva(stav: StavDlazdice | undefined): Map<string, ReturnType<typeof d>> {
  const out = new Map<string, ReturnType<typeof d>>()
  const pridaj = (k: string, n: ReturnType<typeof d>) => out.set(k, (out.get(k) ?? d('0')).plus(n))
  for (const v of stav?.zapnuta ? stav.vyskyty : []) {
    if (v.rozmiestnenie) {
      for (const [kod, n] of Object.entries(v.rozmiestnenie.miestnosti)) pridaj(kod, d(n))
      if (d(v.rozmiestnenie.inde).gt(0)) pridaj(INDE, d(v.rozmiestnenie.inde))
    } else if (v.plochy && v.plochy.length > 0) v.plochy.forEach((x) => pridaj(`plocha:${x}`, d('1')))
    else if (v.vlastne === null && v.miestnosti.length > 0) v.miestnosti.forEach((kod) => pridaj(kod, d('1')))
    else pridaj(SPOLU, d(v.kusy ?? '1'))
  }
  return out
}

const sucet = (m: ReadonlyMap<string, ReturnType<typeof d>>) => [...m.values()].reduce((s, x) => s.plus(x), d('0'))

/** Prvá zhoda dlaždice v časti „dlaždice“ s rovnakým dôvodom (zoskupenie v poradí štartu). */
function pridajDlazdicu(casti: CastNepridania[], dl: Dlazdica, dovod: DovodNepridania): void {
  const kluc = JSON.stringify(dovod)
  const ta = casti.find((c): c is Extract<CastNepridania, { druh: 'dlazdice' }> => c.druh === 'dlazdice' && JSON.stringify(c.dovod) === kluc)
  if (ta) {
    if (!ta.dlazdice.some((x) => x.id === dl.id)) ta.dlazdice.push(dl)
  } else casti.push({ druh: 'dlazdice', dlazdice: [dl], dovod })
}

/** Stav iného konfigurátora pre výskyt „podľa prepojenia“, z ktorého nič nevyšlo. */
function dovodZdroja(dl: Dlazdica, ine: Readonly<Record<string, ZdrojPrac>> | undefined, povodneIne?: ReadonlySet<string>): Extract<DovodNepridania, { druh: 'zdroj' }> {
  const p = dl.prepojenie as NonNullable<Dlazdica['prepojenie']>
  const z = ine?.[p.modul]
  if (!z?.zapnuty) return { druh: 'zdroj', modul: p.modul, stav: 'vypnuty', veci: [] }
  // zdroj bez tej veci, ale s pôvodnými položkami: „zatiaľ nie je nič“ by nebola pravda – návrh sa z nich iba nerobí
  const bezVeci = (veci: string[]): Extract<DovodNepridania, { druh: 'zdroj' }> => ({ druh: 'zdroj', modul: p.modul, stav: povodneIne?.has(p.modul) ? 'povodne' : 'bezVeci', veci: povodneIne?.has(p.modul) ? [] : veci })
  if (z.definicia === null || z.konfig === null) return bezVeci([])
  const tam = najdiDlazdicu(z.definicia, p.dlazdica)
  if (!tam || !aktivneDlazdice(z.definicia, z.konfig).has(tam.id)) return bezVeci(tam ? [tam.nazov] : [])
  return { druh: 'zdroj', modul: p.modul, stav: 'bezNavrhu', veci: [] }
}

/**
 * Veta frázy alebo pásu prepojenia, ktoré nič nepridali, keď zdroj tú vec nemá, ale má pôvodné položky (fáza C k19 –
 * staršia zákazka: „dlažba a obklad podľa stavby“ vo VZOR); inak null (ostáva veta definície `vetaBezPrepojenia`).
 */
export function vetaPrepojeniaPriPovodnych(dl: Dlazdica, ine: Readonly<Record<string, ZdrojPrac>> | undefined, povodneIne: ReadonlySet<string>): string | null {
  if (!dl.prepojenie || !povodneIne.has(dl.prepojenie.modul)) return null
  const d = dovodZdroja(dl, ine, povodneIne)
  return d.stav === 'povodne' ? `${velkym(textDovodu(d))}.` : null
}

/**
 * Čo štart `start` v zákazke `z` nepridá a prečo; `p` = výsledok `pridajZoStartu` nad tým istým vstupom (karta ho už
 * má – vynechané = spočíta sa). Zákazka so šablónami firmy (miestnosti majú značky šablón) a štart, ktorý pridá všetko,
 * dajú prázdne `casti`.
 */
export function nepridaneZoStartu(z: VstupNepridania, start: RychlyStart, p?: VysledokStartu): NepridaneZoStartu {
  const vysledok = p ?? pridajZoStartu(z.definicia, start, z.konfig, z.miestnosti, z.vypocet, idOdhadu(), z.zdroje, z.ine, z.obsah)
  const pridane = new Set(vysledok.pridane.map((x) => x.dlazdica))
  const casti: CastNepridania[] = []
  const bezMiestnosti = z.miestnosti.length === 0
  // štart, ktorý pridáva aj iné veci než „podľa prepojenia“ – výskyt prepojenia bez zdroja sa povie
  const zmiesany = start.vyskyty.some((vs) => vs.ak === undefined && vs.podlaPrepojenia !== true)
  const podlaPrepojenia = new Set(start.vyskyty.filter((vs) => vs.podlaPrepojenia === true).map((vs) => vs.dlazdica))
  const vysvetlene = new Set<Id>()
  const uz: Dlazdica[] = []

  // 1. označenie miestností podľa šablón – štart nad miestnosťami so značkami šablón
  const hyp = miestnostiSoZnackamiSablon(z.miestnosti, z.sablony ?? [])
  const strateneMiestnosti = new Map<string, string>()
  if (hyp.zmenene.size > 0) {
    const ph = pridajZoStartu(z.definicia, start, z.konfig, hyp.miestnosti, z.vypocet, idOdhadu(), z.zdroje, z.ine, z.obsah)
    for (const { dlazdica: id } of ph.pridane) {
      const mh = mnozstva(ph.konfig.dlazdice[id])
      const ma = pridane.has(id) ? mnozstva(vysledok.konfig.dlazdice[id]) : new Map<string, ReturnType<typeof d>>()
      if (!sucet(ma).lt(sucet(mh))) continue
      const stratene = [...hyp.zmenene.keys()].filter((kod) => (ma.get(kod) ?? d('0')).lt(mh.get(kod) ?? d('0')))
      if (stratene.length === 0) continue
      const dl = najdiDlazdicu(z.definicia, id) as Dlazdica
      if (!pridane.has(id)) {
        const sablony = [...new Set(stratene.map((kod) => (hyp.zmenene.get(kod) as Pick<SablonaMiestnosti, 'nazov'>).nazov))]
        pridajDlazdicu(casti, dl, { druh: 'oznacenie', sablony })
        vysvetlene.add(id)
      } else for (const kod of stratene) strateneMiestnosti.set(kod, (hyp.zmenene.get(kod) as Pick<SablonaMiestnosti, 'nazov'>).nazov)
    }
  }

  // 2. vec bez miesta (jadro), bez miestností je dôvodom zákazka bez miestností; prepojenie v zmiešanom štarte inak
  for (const x of vysledok.preskocene) {
    if (x.dovod !== 'bezMiesta' || vysvetlene.has(x.dlazdica.id)) continue
    if (podlaPrepojenia.has(x.dlazdica.id) && vysledok.pridane.length > 0) continue
    pridajDlazdicu(casti, x.dlazdica, bezMiestnosti && x.miesto === 'vhodna' ? { druh: 'bezMiestnosti' } : { druh: 'miesto', miesto: x.miesto })
    vysvetlene.add(x.dlazdica.id)
  }

  // 3. výskyt podľa iného konfigurátora, z ktorého nič nevyšlo (iba v štarte, ktorý pridáva aj iné veci)
  if (zmiesany && vysledok.pridane.length > 0) {
    for (const vs of start.vyskyty) {
      if (vs.podlaPrepojenia !== true || vs.ak !== undefined || pridane.has(vs.dlazdica) || vysvetlene.has(vs.dlazdica)) continue
      const dl = najdiDlazdicu(z.definicia, vs.dlazdica)
      if (!dl?.prepojenie || dl.skryta || vysledok.preskocene.some((x) => x.dlazdica.id === dl.id && x.dovod !== 'bezMiesta')) continue
      // dlaždica už v module je (karta z plôch práce, ktorej štart nič nepridal) – „Už sú v zákazke“, nie „Nepridané“
      if (jePridana(z.definicia, z.konfig, dl.id)) {
        if (!uz.some((x) => x.id === dl.id)) uz.push(dl)
        vysvetlene.add(dl.id)
        continue
      }
      const dovod = dovodZdroja(dl, z.ine, z.povodneIne)
      // jeden dôvod za konfigurátor: veci tam sa zlúčia
      const ten = casti.find((c): c is Extract<CastNepridania, { druh: 'dlazdice' }> => c.druh === 'dlazdice' && c.dovod.druh === 'zdroj' && c.dovod.modul === dovod.modul && c.dovod.stav === dovod.stav)
      if (ten && ten.dovod.druh === 'zdroj') {
        ten.dlazdice.push(dl)
        ten.dovod.veci = [...new Set([...ten.dovod.veci, ...dovod.veci])]
      } else casti.push({ druh: 'dlazdice', dlazdice: [dl], dovod })
      vysvetlene.add(dl.id)
    }
  }

  // 3b. štart, ktorý nepridal nič (všetko už je): zapnuté karty prepojenia patria aj tak do „Už sú v zákazke“ (fáza C k19 –
  // „kúpeľňa s vaňou“ po druhýkrát menovala všetko okrem Dlažby a Obkladu)
  if (zmiesany && vysledok.pridane.length === 0) {
    for (const vs of start.vyskyty) {
      const dl = vs.podlaPrepojenia === true && vs.ak === undefined ? najdiDlazdicu(z.definicia, vs.dlazdica) : undefined
      if (dl?.prepojenie && !dl.skryta && !uz.some((x) => x.id === dl.id) && jePridana(z.definicia, z.konfig, dl.id)) uz.push(dl)
    }
  }

  // 4. miestnosti, do ktorých pribudne menej pre chýbajúce označenie
  for (const [kod, sablona] of strateneMiestnosti) {
    const m = z.miestnosti.find((x) => x.kod === kod) as Miestnost
    const nic = [...pridane].every((id) => !(mnozstva(vysledok.konfig.dlazdice[id]).get(kod) ?? d('0')).gt(0))
    casti.push({ druh: 'miestnost', miestnost: { kod: m.kod, nazov: m.nazov }, nic, sablona })
  }

  // 5. zákazka bez miestností: dlaždice z plôch miestností (aj z plôch práce iného konfigurátora – tie sú z jeho
  // miestností) pribudnú bez miestnosti; výskyt s vlastným množstvom (aj plocha tam) sa ráta
  if (bezMiestnosti) {
    const nulove = vysledok.pridane.flatMap(({ dlazdica: id }) => {
      const dl = najdiDlazdicu(z.definicia, id) as Dlazdica
      const vyskyty = (vysledok.konfig.dlazdice[id] as StavDlazdice).vyskyty
      if (dl.mnozstvo.druh === 'plochyPrace') {
        const tam = zdrojPlochVolieb(dl.mnozstvo.modul, z.zdroje, z.ine)?.[dl.mnozstvo.modul]?.konfig
        const vlastne = new Set(Object.values(tam?.dlazdice ?? {}).flatMap((s) => s.vyskyty.filter((v) => v.vlastne !== null).map((v) => v.id)))
        return vyskyty.every((v) => v.vlastne === null && !(v.plochy ?? []).some((x) => vlastne.has(x))) ? [dl] : []
      }
      return dl.mnozstvo.druh === 'miestnosti' && vyskyty.every((v) => v.vlastne === null && v.miestnosti.length === 0) ? [dl] : []
    })
    if (nulove.length > 0) casti.push({ druh: 'nulove', dlazdice: nulove })
  }

  // 6. ručné miestnosti bez druhu, ktoré výber podľa druhu vynechal (kolo k21 B11)
  const bezDruhu = miestnostiBezDruhu(z, start, vysledok, pridane)
  if (bezDruhu.length > 0) casti.push({ druh: 'bezDruhu', miestnosti: bezDruhu })

  // štart iba „ako v inom konfigurátore“, ktorý nepridá nič: zapnuté zdroje bez tej veci, ale s pôvodnými položkami
  // (veta definície „V Zdravotechnike zatiaľ nie je nič …“ by klamala)
  const povodneZdroja: string[] = []
  if (vysledok.pridane.length === 0 && z.povodneIne && z.povodneIne.size > 0) {
    for (const vs of start.vyskyty) {
      const p = vs.podlaPrepojenia === true ? najdiDlazdicu(z.definicia, vs.dlazdica)?.prepojenie : undefined
      if (!p || povodneZdroja.includes(p.modul) || !z.povodneIne.has(p.modul) || z.ine?.[p.modul]?.zapnuty !== true) continue
      if (dovodZdroja(najdiDlazdicu(z.definicia, vs.dlazdica) as Dlazdica, z.ine, z.povodneIne).stav === 'povodne') povodneZdroja.push(p.modul)
    }
  }
  return { nic: vysledok.pridane.length === 0, casti, uz, ...(povodneZdroja.length > 0 ? { povodneZdroja } : {}) }
}

/**
 * Značky, podľa ktorých štart vyberá miestnosti (`soZnackou`): výber výskytu štartu, inak predvolené miestnosti dlaždice
 * z plôch miestností, návrh kusov veci so značkou („Do každej izby“). Každá skupina zvlášť (`okrem` sa nedáva). Výber
 * „prvá so značkou“ sa nepočíta – berie jednu miestnosť, ručná ju nemá čím nahradiť.
 */
function znackyVyberov(definicia: DefiniciaKonfiguratora, start: RychlyStart): string[][] {
  const out: string[][] = []
  const pridaj = (znacky: readonly string[]) => {
    if (znacky.length > 0 && !out.some((x) => x.join(',') === znacky.join(','))) out.push([...znacky])
  }
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    if (!dl || vs.podlaPrepojenia === true) continue
    const vyber = vs.miestnosti ?? (dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.predvoleneMiestnosti : null)
    if (vyber?.druh === 'soZnackou') pridaj(vyber.znacky)
    const n = vs.mnozstvo?.druh === 'navrh' ? dl.navrhMnozstva : null
    if (n?.znacka && (n.velicina === 'miestnostiSoZnackou' || n.velicina === 'miestnostiSDverami')) pridaj([n.znacka])
  }
  return out
}

/**
 * Ručné miestnosti zákazky bez druhu (žiadna značka a žiadna šablóna – `sablonaMiestnosti`), do ktorých štart nedal nič,
 * hoci s druhom niektorého výberu štartu (`znackyVyberov`) by do nich niečo dal – to isté jadro ako klik. Bez šablón
 * firmy (vynechané aj prázdne) sa nehodnotí (miestnosť šablóny bez značiek – Chodba – druh má: „žiadny“).
 */
function miestnostiBezDruhu(z: VstupNepridania, start: RychlyStart, vysledok: VysledokStartu, pridane: ReadonlySet<Id>): Pick<Miestnost, 'kod' | 'nazov'>[] {
  // bez šablón firmy (aj prázdny zoznam) sa ručná miestnosť od miestnosti šablóny bez značiek nerozlíši
  if (z.sablony === undefined || z.sablony.length === 0) return []
  const sablony = z.sablony
  const bez = [...z.miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => m.znacky.length === 0 && sablonaMiestnosti(m, sablony) === null)
  if (bez.length === 0) return []
  const ma = (konfig: KonfigModulu, ids: Iterable<Id>, kod: string) => [...ids].some((id) => (mnozstva(konfig.dlazdice[id]).get(kod) ?? d('0')).gt(0))
  const vynechane = new Set<string>()
  for (const znacky of znackyVyberov(z.definicia, start)) {
    const kody = new Set(bez.map((m) => m.kod))
    const hyp = z.miestnosti.map((m) => (kody.has(m.kod) ? { ...m, znacky: [...znacky] } : m))
    const ph = pridajZoStartu(z.definicia, start, z.konfig, hyp, z.vypocet, idOdhadu(), z.zdroje, z.ine, z.obsah)
    const idsHyp = ph.pridane.map((x) => x.dlazdica)
    for (const m of bez) if (!ma(vysledok.konfig, pridane, m.kod) && ma(ph.konfig, idsHyp, m.kod)) vynechane.add(m.kod)
  }
  return bez.filter((m) => vynechane.has(m.kod)).map((m) => ({ kod: m.kod, nazov: m.nazov }))
}

// ---------------------------------------------------------------------------------------------------------------
// Vety
// ---------------------------------------------------------------------------------------------------------------

/** Zoznam „A, B a C“ (spojka `a` / `ani`). */
const zoznam = (casti: readonly string[], spojka = 'a') => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} ${spojka} ${casti.at(-1)}`)

/** Názov uprostred vety: prvé písmeno malé, iba keď druhé je malé („Spálňa“ → „spálňa“, „WC“ ostane). */
export function malym(x: string): string {
  const [a = '', b = ''] = [...x]
  return b !== '' && b === b.toLocaleLowerCase('sk') && b !== b.toLocaleUpperCase('sk') ? `${a.toLocaleLowerCase('sk')}${x.slice(a.length)}` : x
}

const velkym = (x: string) => (x === '' ? x : `${x[0]!.toLocaleUpperCase('sk')}${x.slice(1)}`)

/** Najviac tri názvy, ďalšie počtom („Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4“). */
function kratkyZoznam(nazvy: readonly string[]): string {
  return nazvy.length <= 3 ? zoznam(nazvy) : `${nazvy.slice(0, 3).join(', ')} a ďalšie ${nazvy.length - 3}`
}

/**
 * Iný konfigurátor bez zvolených vecí, ale s pôvodnými položkami (fáza C k19): „v konfigurátore „Stavba – práca“ nie je
 * zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú“ (rovnaké slová ako 02 pri materiáli – A4).
 */
const vetaPovodnehoZdroja = (nazov: string) => `v konfigurátore ${nazov} nie je zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú`

const oznacena = (sablony: readonly string[]) => `v zákazke nie je miestnosť označená ako ${zoznam(sablony.map(malym), 'ani')}`

/**
 * Ručné miestnosti bez druhu, ktoré štart vynecháva (kolo k21 B11): „Pracovňa nemá druh miestnosti – štart ju vynecháva,
 * pridajte ju ťuknutím“, viac „Pracovňa a Šatník nemajú druh miestnosti – štart ich vynecháva, pridajte ich ťuknutím“
 * (karta pred ťukom aj oznam po ňom – rovnaké slová).
 */
export function vetaBezDruhu(miestnosti: readonly Pick<Miestnost, 'nazov'>[]): string {
  const jedna = miestnosti.length === 1
  return `${kratkyZoznam(miestnosti.map((m) => m.nazov))} ${jedna ? 'nemá' : 'nemajú'} druh miestnosti – štart ${jedna ? 'ju' : 'ich'} vynecháva, pridajte ${jedna ? 'ju' : 'ich'} ťuknutím`
}

/** Dôvod za pomlčkou: „zákazka nemá miestnosť s oknom“, „v zákazke nie je miestnosť označená ako spálňa“. */
export function textDovodu(dovod: DovodNepridania): string {
  switch (dovod.druh) {
    case 'miesto':
      return `zákazka nemá ${TEXT_MIESTA_VECI[dovod.miesto]}`
    case 'bezMiestnosti':
      return 'zákazka nemá miestnosti'
    case 'oznacenie':
      return oznacena(dovod.sablony)
    case 'zdroj': {
      const nazov = `„${modulPodlaKodu(dovod.modul)?.nazov ?? dovod.modul}“`
      if (dovod.stav === 'vypnuty') return `konfigurátor ${nazov} je v tejto zákazke vypnutý`
      if (dovod.stav === 'bezNavrhu') return `v konfigurátore ${nazov} zatiaľ nie je nič, podľa čoho by sa to dalo navrhnúť`
      if (dovod.stav === 'povodne') return vetaPovodnehoZdroja(nazov)
      return `v konfigurátore ${nazov} zatiaľ nie je ${dovod.veci.length > 0 ? zoznam(dovod.veci.map(malym), 'ani') : 'nič'}`
    }
  }
}

/**
 * Vety štartu: `nepridane` = čo štart nepridá, bez zhody slovesa s názvom (názov z definície môže byť v množnom čísle –
 * „Otočné dvere“; definícia gramatické číslo nemá): zoznam za dvojbodkou ako oznamy obrazovky („Pridané: …“) –
 * „Nepridané: Radiátor – zákazka nemá miestnosť s oknom; Otočné dvere – zákazka nemá miestnosť s dverami“, dlaždice
 * z plôch v zákazke bez miestností „Bez výmery: Dlažba a Obklad stien – zákazka nemá miestnosti“, miestnosť bez
 * označenia vlastnou vetou („Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“); druhy oddelí bodka.
 * `nedostupny` = štart by nepridal nič – veta definície (`RychlyStart.bezMiesta`), pri chýbajúcom označení „V zákazke
 * nie je miestnosť označená ako kuchyňa.“ (veta definície „Zákazka nemá kuchyňu.“ by bola nepravdivá), inak „Najprv
 * pridajte …“. Ručná miestnosť bez druhu (kolo k21 B11) vetou `vetaBezDruhu` – za ostatnými, pri stíšenej karte za
 * vetou, čo treba urobiť. Bez ničoho null / null.
 */
export function vetyNepridania(n: Pick<NepridaneZoStartu, 'nic' | 'casti' | 'povodneZdroja'>, start: Pick<RychlyStart, 'bezMiesta'>): { nepridane: string | null; nedostupny: string | null } {
  if (n.casti.length === 0) return { nepridane: null, nedostupny: null }
  if (n.nic) {
    // ručná miestnosť bez druhu (kolo k21 B11): veta za vetou, čo treba urobiť
    const bez = n.casti.flatMap((c) => (c.druh === 'bezDruhu' ? c.miestnosti : []))
    const ine = n.casti.filter((c) => c.druh !== 'bezDruhu')
    const v = vetyNedostupneho({ ...n, casti: ine }, start)
    return { nepridane: null, nedostupny: bez.length === 0 ? v : `${v ?? ''}${v ? ' ' : ''}${vetaBezDruhu(bez)}.` }
  }
  const dlazdice = n.casti.flatMap((c) => (c.druh === 'dlazdice' ? [`${zoznam(c.dlazdice.map((x) => x.nazov))} – ${textDovodu(c.dovod)}`] : []))
  const vety = dlazdice.length > 0 ? [`Nepridané: ${dlazdice.join('; ')}`] : []
  for (const c of n.casti) {
    // miestnosť je v zákazke – chýba iba jej označenie („Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“)
    if (c.druh === 'miestnost') vety.push(`Do miestnosti ${c.miestnost.nazov} sa ${c.nic ? 'nepridá' : 'pridá menej'} – nie je označená ako ${malym(c.sablona)}`)
    else if (c.druh === 'nulove') vety.push(`Bez výmery: ${kratkyZoznam(c.dlazdice.map((x) => x.nazov))} – zákazka nemá miestnosti`)
    else if (c.druh === 'bezDruhu') vety.push(vetaBezDruhu(c.miestnosti))
  }
  return { nepridane: vety.join('. '), nedostupny: null }
}

/** Veta stíšenej karty – štart by nepridal nič (bez ručných miestností bez druhu); bez dôvodu null. */
function vetyNedostupneho(n: Pick<NepridaneZoStartu, 'casti' | 'povodneZdroja'>, start: Pick<RychlyStart, 'bezMiesta'>): string | null {
  if (n.casti.length === 0) return start.bezMiesta ?? null
  const oznacenie = [...new Set(n.casti.flatMap((c) => (c.druh === 'dlazdice' && c.dovod.druh === 'oznacenie' ? c.dovod.sablony : [])))]
  if (oznacenie.length > 0) return `${velkym(oznacena(oznacenie))}.`
  // zdroj s pôvodnými položkami (staršia zákazka): veta definície „V Zdravotechnike zatiaľ nie je nič …“ by klamala
  if (n.povodneZdroja && n.povodneZdroja.length > 0) return `${velkym(vetaPovodnehoZdroja(zoznam(n.povodneZdroja.map((m) => `„${modulPodlaKodu(m)?.nazov ?? m}“`))))}.`
  if (start.bezMiesta !== undefined) return start.bezMiesta
  // štart, ktorý nepridá nič, má iba časti „dlaždice“ s dôvodom miesta (označenie vybavila prvá veta)
  const miesta = [...new Set(n.casti.flatMap((c) => (c.druh === 'dlazdice' && c.dovod.druh === 'miesto' ? [TEXT_MIESTA_VECI[c.dovod.miesto]] : ['miestnosti'])))]
  return `Najprv pridajte ${zoznam(miesta)}.`
}
