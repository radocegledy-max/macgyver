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
 *   vynecháva, pridajte ju ťuknutím“). Druh jej štart nedáva (otázka pre zadávateľa). Kolo k22 (B1): iba výber, ktorý ide
 *   do všetkých miestností druhu, aký by ručná miestnosť mohla mať (`druhyRucnejMiestnosti` – izby), nie do kúpeľne,
 *   kuchyne, chodby ani WC; a ráta sa aj počet z návrhu podľa značky („Interiérové dvere · podľa miestností: 6“ bez
 *   Šatníka – „Šatník nemá druh miestnosti – v počte Interiérové dvere (6) sa neráta“). Kolo k24 (a-B3, R6): druh sa dá
 *   nastaviť vo Výmerách – vety sú kratšie („Šatník nemá druh – štart ju vynecháva. Druh nastavíte vo Výmerách“);
 * - **miestnosti rovnakého druhu** (kolo k24 a-A1, R3) – štart dal vec prvej miestnosti druhu (Kúpeľňa) a ďalšie
 *   (Kúpeľňa 2) ju nemajú: „Kúpeľňa 2 a WC 2 nedostanú nič – štart dáva veci iba do prvej miestnosti rovnakého druhu“
 *   (`chybajuceVDruhu` v `druh.ts`; pravidlo „prvá miestnosť kritéria“ ostáva).
 *
 * Vety skladá `vetyNepridania` (karta štartu pred ťukom aj oznam po ťuku – rovnaké slová; miestnosti rovnakého druhu
 * v minulom čase po ťuku).
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import { aktivneDlazdice, jePridana, najdiDlazdicu, pridajZoStartu, rozdelenieNavrhu, TEXT_MIESTA_VECI, zdrojPlochVolieb, type MiestoVeci } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, NavrhMnozstva, ObsahZakazky, RychlyStart, SablonaMiestnosti, StavDlazdice, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia/typy'
import { modulPodlaKodu } from '@/lib/moduly'
import { chybajuceVDruhu, vetaRovnakehoDruhu } from './druh'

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
  /**
   * ručné miestnosti bez druhu, do ktorých štart niečo dal, ale počet z návrhu podľa značky (`dlazdice` – dlaždica
   * a počet, ktorý štart dal) ich neráta (kolo k22 B1 – Interiérové dvere „podľa miestností: 6“ bez Šatníka)
   */
  | { druh: 'bezDruhuVPocte'; miestnosti: Pick<Miestnost, 'kod' | 'nazov'>[]; dlazdice: { dlazdica: Dlazdica; pocet: string }[] }
  /**
   * kolo k24 (a-A1): ďalšie miestnosti rovnakého druhu (`miestnosti`), ktoré nedostali to, čo štart dal prvej miestnosti
   * toho druhu (`vzory` – `chybajuceVDruhu`); `nic` = zo štartu nedostali vôbec nič
   */
  | { druh: 'rovnakyDruh'; miestnosti: Pick<Miestnost, 'kod' | 'nazov'>[]; vzory: Pick<Miestnost, 'kod' | 'nazov'>[]; nic: boolean }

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

  // 5b. miestnosti rovnakého druhu bez vecí, ktoré štart dal prvej miestnosti toho druhu (kolo k24 a-A1 – Kúpeľňa 2 a WC 2
  // pri „kompletnej“ kúpeľni); pravidlo „prvá miestnosť kritéria“ ostáva, iba sa povie. „nič“ iba keď sa dá zistiť po
  // miestnostiach (plochy práce iného konfigurátora – 09 dlažba – miestnosti nemajú, vtedy „to, čo …“)
  const vDruhu = vysledok.pridane.length > 0 ? chybajuceVDruhu(z.definicia, vysledok.konfig, z.miestnosti, pridane) : null
  if (vDruhu) {
    const poMiestnostiach = [...pridane].every((id) => (vysledok.konfig.dlazdice[id]?.vyskyty ?? []).every((v) => !v.plochy || v.plochy.length === 0))
    const nic = poMiestnostiach && vDruhu.miestnosti.every((m) => [...pridane].every((id) => !(mnozstva(vysledok.konfig.dlazdice[id]).get(m.kod) ?? d('0')).gt(0)))
    casti.push({ druh: 'rovnakyDruh', miestnosti: vDruhu.miestnosti, vzory: vDruhu.vzory, nic })
  }

  // 6. ručné miestnosti bez druhu, ktoré výber podľa druhu vynechal (kolo k21 B11), a počty z návrhu, ktoré ich nerátajú
  // (kolo k22 B1)
  const bezDruhu = miestnostiBezDruhu(z, start, vysledok, pridane)
  if (bezDruhu.vynechane.length > 0) casti.push({ druh: 'bezDruhu', miestnosti: bezDruhu.vynechane })
  if (bezDruhu.vPocte) casti.push({ druh: 'bezDruhuVPocte', ...bezDruhu.vPocte })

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

/** Výber miestností podľa druhu: aspoň jedna z `znacky` a žiadna z `okrem`. */
type VyberDruhu = { znacky: readonly string[]; okrem: readonly string[] }

/**
 * Výbery podľa druhu, ktorými štart vyberá miestnosti (`soZnackou`): výber výskytu štartu, inak predvolené miestnosti
 * dlaždice z plôch miestností, návrh kusov veci so značkou („Do každej izby“). Výber „prvá so značkou“ sa nepočíta –
 * berie jednu miestnosť, ručná ju nemá čím nahradiť.
 */
function vyberyDruhu(definicia: DefiniciaKonfiguratora, start: RychlyStart): VyberDruhu[] {
  const out: VyberDruhu[] = []
  const pridaj = (znacky: readonly string[], okrem: readonly string[] = []) => {
    if (znacky.length > 0 && !out.some((x) => x.znacky.join(',') === znacky.join(',') && x.okrem.join(',') === okrem.join(','))) out.push({ znacky, okrem })
  }
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    if (!dl || vs.podlaPrepojenia === true) continue
    const vyber = vs.miestnosti ?? (dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.predvoleneMiestnosti : null)
    if (vyber?.druh === 'soZnackou') pridaj(vyber.znacky, vyber.okrem)
    const n = vs.mnozstvo?.druh === 'navrh' ? dl.navrhMnozstva : null
    if (n?.znacka && (n.velicina === 'miestnostiSoZnackou' || n.velicina === 'miestnostiSDverami')) pridaj([n.znacka], n.okrem)
  }
  return out
}

/**
 * Druhy, ktoré by ručná miestnosť mohla mať (kolo k22 B1): značky šablón firmy, ktoré nemajú vlastnú značku – každú ich
 * značku má aj iná šablóna (Detská izba = `izba`). Ručná miestnosť („Šatník“, „Pracovňa“) je ako taká šablóna; kúpeľňou,
 * kuchyňou, chodbou ani WC nebude – tie majú vlastnú šablónu aj značku (`kupelna`, `kuchyna`, `chodba`, `wc`). Šablóny
 * bez názvu sa nerátajú; každý druh raz, v poradí šablón.
 */
export function druhyRucnejMiestnosti(sablony: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]): string[][] {
  const pomenovane = sablony.filter((s) => s.nazov.trim() !== '')
  const pocet = new Map<string, number>()
  for (const s of pomenovane) for (const z of new Set(s.znacky)) pocet.set(z, (pocet.get(z) ?? 0) + 1)
  const out: string[][] = []
  for (const s of pomenovane) {
    const znacky = [...new Set(s.znacky)]
    if (znacky.length === 0 || znacky.some((z) => (pocet.get(z) ?? 0) < 2)) continue
    if (!out.some((x) => [...x].sort().join(',') === [...znacky].sort().join(','))) out.push(znacky)
  }
  return out
}

/** Druh (značky) patrí do výberu: má niektorú jeho značku a žiadnu z `okrem`. */
const voVybere = (druh: readonly string[], v: VyberDruhu) => druh.some((z) => v.znacky.includes(z)) && !druh.some((z) => v.okrem.includes(z))

/** Ručné miestnosti zákazky bez druhu: žiadna značka a žiadna šablóna (`sablonaMiestnosti`), v poradí zákazky. */
export function rucneBezDruhu(miestnosti: readonly Miestnost[], sablony: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]): Miestnost[] {
  return [...miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => m.znacky.length === 0 && sablonaMiestnosti(m, sablony) === null)
}

type BezDruhu = {
  /** ručné miestnosti, do ktorých štart nedal nič */
  vynechane: Pick<Miestnost, 'kod' | 'nazov'>[]
  /** ručné miestnosti, ktoré nerátajú počty z návrhu (štart do nich niečo dal) */
  vPocte: { miestnosti: Pick<Miestnost, 'kod' | 'nazov'>[]; dlazdice: { dlazdica: Dlazdica; pocet: string }[] } | null
}

/**
 * Ručné miestnosti zákazky bez druhu (`rucneBezDruhu`), ktoré štart obišiel, hoci s druhom, aký by mohli mať
 * (`druhyRucnejMiestnosti`, iba ak je vo výbere štartu – `vyberyDruhu`), by ich nevynechal – to isté jadro ako klik:
 * - `vynechane` – štart do nich nedal nič (kolo k21 B11);
 * - `vPocte` – počet výskytu bez miestností (návrh „podľa miestností“) by s druhom vyšiel vyšší; miestnosti, ktoré návrh
 *   dlaždice s druhom ráta (kolo k22 B1).
 * Bez šablón firmy (vynechané aj prázdne) sa nehodnotí (miestnosť šablóny bez značiek – Chodba – druh má: „žiadny“).
 */
function miestnostiBezDruhu(z: VstupNepridania, start: RychlyStart, vysledok: VysledokStartu, pridane: ReadonlySet<Id>): BezDruhu {
  const nic: BezDruhu = { vynechane: [], vPocte: null }
  // bez šablón firmy (aj prázdny zoznam) sa ručná miestnosť od miestnosti šablóny bez značiek nerozlíši
  if (z.sablony === undefined || z.sablony.length === 0) return nic
  const bez = rucneBezDruhu(z.miestnosti, z.sablony)
  if (bez.length === 0) return nic
  const vybery = vyberyDruhu(z.definicia, start)
  const druhy = druhyRucnejMiestnosti(z.sablony).filter((druh) => vybery.some((v) => voVybere(druh, v)))
  const ma = (konfig: KonfigModulu, ids: Iterable<Id>, kod: string) => [...ids].some((id) => (mnozstva(konfig.dlazdice[id]).get(kod) ?? d('0')).gt(0))
  const vynechane = new Set<string>()
  const vPocte = new Set<string>()
  const pocty = new Map<Id, { dlazdica: Dlazdica; pocet: string }>()
  for (const znacky of druhy) {
    const kody = new Set(bez.map((m) => m.kod))
    const hyp = z.miestnosti.map((m) => (kody.has(m.kod) ? { ...m, znacky: [...znacky] } : m))
    const ph = pridajZoStartu(z.definicia, start, z.konfig, hyp, z.vypocet, idOdhadu(), z.zdroje, z.ine, z.obsah)
    const idsHyp = ph.pridane.map((x) => x.dlazdica)
    for (const m of bez) if (!ma(vysledok.konfig, pridane, m.kod) && ma(ph.konfig, idsHyp, m.kod)) vynechane.add(m.kod)
    // počet bez miestností (kusy z návrhu „podľa miestností“) – s druhom by bol vyšší
    for (const id of idsHyp) {
      if (!pridane.has(id)) continue
      const tu = mnozstva(vysledok.konfig.dlazdice[id]).get(SPOLU) ?? d('0')
      if (!(mnozstva(ph.konfig.dlazdice[id]).get(SPOLU) ?? d('0')).gt(tu)) continue
      const dl = najdiDlazdicu(z.definicia, id) as Dlazdica
      if (!pocty.has(id)) pocty.set(id, { dlazdica: dl, pocet: tu.toString() })
      // miestnosti, ktoré návrh dlaždice s druhom ráta (bez návrhu všetky ručné)
      const navrh = dl.navrhMnozstva
      const rata = navrh ? new Set(Object.keys(rozdelenieNavrhu(navrh, hyp))) : kody
      for (const m of bez) if (rata.has(m.kod)) vPocte.add(m.kod)
    }
  }
  const zoznamMiestnosti = (kody: ReadonlySet<string>) => bez.filter((m) => kody.has(m.kod)).map((m) => ({ kod: m.kod, nazov: m.nazov }))
  // miestnosť, ktorú štart vynechal celú, povie prvá veta – v počte sa neopakuje
  for (const kod of vynechane) vPocte.delete(kod)
  return {
    vynechane: zoznamMiestnosti(vynechane),
    vPocte: vPocte.size > 0 && pocty.size > 0 ? { miestnosti: zoznamMiestnosti(vPocte), dlazdice: [...pocty.values()] } : null,
  }
}

/**
 * Ručné miestnosti bez druhu, ktoré návrh množstva podľa značky (`miestnostiSoZnackou`, `miestnostiSDverami`) neráta,
 * hoci s druhom, aký by mohli mať (`druhyRucnejMiestnosti`), by ich rátal (kolo k22 B1): „Rátajú sa: Obývačka, Kuchyňa,
 * Spálňa, Detská izba, Kúpeľňa a WC. Šatník nemá druh miestnosti – neráta sa.“ Veta pri počte s čipom návrhu
 * (Interiérové dvere „podľa miestností: 6“). Bez šablón firmy, bez návrhu podľa značky alebo bez takej miestnosti null.
 */
export function vetaNavrhuBezDruhu(miestnosti: readonly Miestnost[], sablony: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[] | undefined, navrh: NavrhMnozstva | null): string | null {
  if (!navrh?.znacka || (navrh.velicina !== 'miestnostiSoZnackou' && navrh.velicina !== 'miestnostiSDverami') || !sablony || sablony.length === 0) return null
  const vyber: VyberDruhu = { znacky: [navrh.znacka], okrem: navrh.okrem ?? [] }
  const druhy = druhyRucnejMiestnosti(sablony).filter((druh) => voVybere(druh, vyber))
  const bez = rucneBezDruhu(miestnosti, sablony).filter((m) => druhy.some((druh) => Object.keys(rozdelenieNavrhu(navrh, [{ ...m, znacky: druh }])).length > 0))
  if (bez.length === 0) return null
  const rata = new Set(Object.keys(rozdelenieNavrhu(navrh, miestnosti)))
  const nazvy = [...miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => rata.has(m.kod)).map((m) => m.nazov)
  const jedna = bez.length === 1
  const ktore = nazvy.length > 0 ? `Rátajú sa: ${zoznam(nazvy)}. ` : ''
  return `${ktore}${kratkyZoznam(bez.map((m) => m.nazov))} ${jedna ? 'nemá' : 'nemajú'} druh – ${jedna ? 'neráta' : 'nerátajú'} sa. ${VETA_KDE_DRUH}.`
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
 * Kde sa druh vlastnej miestnosti nastaví (kolo k24 a-B3, R6 – voľba „Ako s ňou majú počítať štarty?“ v editore
 * miestností): veta za vetami o miestnostiach bez druhu – karta štartu, oznam, Dvere aj panel Agent.
 */
export const VETA_KDE_DRUH = 'Druh nastavíte vo Výmerách'

/**
 * Ručné miestnosti bez druhu, ktoré štart vynecháva (kolo k21 B11, kolo k24 kratšie – a-B3): „Pracovňa nemá druh – štart
 * ju vynecháva“, viac „Pracovňa a Šatník nemajú druh – štart ich vynecháva“ (karta pred ťukom aj oznam po ňom – rovnaké
 * slová; kde druh nastaviť povie `VETA_KDE_DRUH` raz za vetami).
 */
export function vetaBezDruhu(miestnosti: readonly Pick<Miestnost, 'nazov'>[]): string {
  const jedna = miestnosti.length === 1
  return `${kratkyZoznam(miestnosti.map((m) => m.nazov))} ${jedna ? 'nemá' : 'nemajú'} druh – štart ${jedna ? 'ju' : 'ich'} vynecháva`
}

/**
 * Ručné miestnosti bez druhu, ktoré počet z návrhu neráta (kolo k22 B1, kolo k24 kratšie): „Šatník nemá druh – v počte
 * Interiérové dvere (6) sa neráta“, viac „Šatník a Pracovňa nemajú druh – v počtoch Interiérové dvere (6) a Osadenie (6)
 * sa nerátajú“ (karta pred ťukom aj oznam po ňom – rovnaké slová; názov dlaždice bez skloňovania).
 */
export function vetaBezDruhuVPocte(miestnosti: readonly Pick<Miestnost, 'nazov'>[], dlazdice: readonly { dlazdica: Pick<Dlazdica, 'nazov'>; pocet: string }[]): string {
  const jedna = miestnosti.length === 1
  const pocty = zoznam(dlazdice.map((x) => `${x.dlazdica.nazov} (${fcislo(x.pocet, 0, 3)})`))
  return `${kratkyZoznam(miestnosti.map((m) => m.nazov))} ${jedna ? 'nemá' : 'nemajú'} druh – v ${dlazdice.length === 1 ? 'počte' : 'počtoch'} ${pocty} sa ${jedna ? 'neráta' : 'nerátajú'}`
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
 * vetou, čo treba urobiť. Kolo k24 (a-A1): miestnosti rovnakého druhu bez vecí zo štartu (`vetaRovnakehoDruhu`) – karta
 * v budúcom čase (`cas: 'pred'`), oznam po ťuku a panel Agent v minulom (`'po'`). Bez ničoho null / null.
 */
export function vetyNepridania(
  n: Pick<NepridaneZoStartu, 'nic' | 'casti' | 'povodneZdroja'>,
  start: Pick<RychlyStart, 'bezMiesta'>,
  cas: 'pred' | 'po' = 'pred',
): { nepridane: string | null; nedostupny: string | null } {
  if (n.casti.length === 0) return { nepridane: null, nedostupny: null }
  if (n.nic) {
    // ručná miestnosť bez druhu (kolo k21 B11): veta za vetou, čo treba urobiť
    const bez = n.casti.flatMap((c) => (c.druh === 'bezDruhu' ? c.miestnosti : []))
    const ine = n.casti.filter((c) => c.druh !== 'bezDruhu' && c.druh !== 'bezDruhuVPocte')
    const v = vetyNedostupneho({ ...n, casti: ine }, start)
    return { nepridane: null, nedostupny: bez.length === 0 ? v : `${v ?? ''}${v ? ' ' : ''}${vetaBezDruhu(bez)}. ${VETA_KDE_DRUH}.` }
  }
  const dlazdice = n.casti.flatMap((c) => (c.druh === 'dlazdice' ? [`${zoznam(c.dlazdice.map((x) => x.nazov))} – ${textDovodu(c.dovod)}`] : []))
  const vety = dlazdice.length > 0 ? [`Nepridané: ${dlazdice.join('; ')}`] : []
  for (const c of n.casti) {
    // miestnosť je v zákazke – chýba iba jej označenie („Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“)
    if (c.druh === 'miestnost') vety.push(`Do miestnosti ${c.miestnost.nazov} sa ${c.nic ? 'nepridá' : 'pridá menej'} – nie je označená ako ${malym(c.sablona)}`)
    else if (c.druh === 'nulove') vety.push(`Bez výmery: ${kratkyZoznam(c.dlazdice.map((x) => x.nazov))} – zákazka nemá miestnosti`)
    else if (c.druh === 'rovnakyDruh') vety.push(vetaRovnakehoDruhu(c, cas))
    else if (c.druh === 'bezDruhu') vety.push(vetaBezDruhu(c.miestnosti))
    else if (c.druh === 'bezDruhuVPocte') vety.push(vetaBezDruhuVPocte(c.miestnosti, c.dlazdice))
  }
  // kde sa druh nastaví – raz za vetami o miestnostiach bez druhu (kolo k24 a-B3)
  if (n.casti.some((c) => c.druh === 'bezDruhu' || c.druh === 'bezDruhuVPocte')) vety.push(VETA_KDE_DRUH)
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
