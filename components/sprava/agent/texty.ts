/**
 * Správa → Agent – texty obrazoviek bez Reactu a servera (testuje ich texty.test.ts): použitie skriptu, odkiaľ vznikol,
 * položky kroku ako vety, štatistika mesiaca, návrhy zo zvyklostí slovami a čas prepočtu. Čísla formátuje
 * lib/kalkulacia/format, kroky skriptu ako vety `vetaKroku` (lib/agent/texty).
 */
import type { KrokSkriptu, PolozkaKroku, PovodSkriptu } from '@/lib/agent/kroky'
import { nazovUcelu, type RozpisNakladu } from '@/lib/ai/naklad'
import { percenta, vetaKroku, vKonfiguratore, zoznam, type NazovKonfiguratora } from '@/lib/agent/texty'
import type { Dokaz, ObsahNavrhu } from '@/lib/agent/zvyklosti'
import type { KonfiguratorEditora, ParameterEditora } from '@/lib/data/agent/zvyklosti'
import type { Cislo, Miestnost, Platba, Termin } from '@/lib/kalkulacia'
import { jeViditelny, textMiestnosti, vyberMiestnosti, type HodnotyVyskytu, type VyberMiestnosti, type VyskytStartu } from '@/lib/kalkulacia/konfigurator'
import { d } from '@/lib/kalkulacia/desatinne'
import { NB, plural, usd } from '@/lib/kalkulacia/format'
import { formatujCas } from '@/lib/store/texty'
import { textPravidla } from '@/lib/zostavy/texty'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import { nazovZnacky } from '../ciselniky/znacky'

/** Dátum v Europe/Bratislava bez času: „24. 11. 2026“. */
export function datum(iso: string): string {
  return formatujCas(iso).split(' o ')[0] ?? ''
}

/** Koľkokrát a kedy naposledy bol skript použitý: „3-krát · naposledy 24. 11. 2026“; nepoužitý „zatiaľ nepoužitý“. */
export function textPouzitia(pouzity: number, naposledy: string | null): string {
  if (pouzity === 0 || naposledy === null) return 'zatiaľ nepoužitý'
  return `${pouzity}-krát · naposledy ${datum(naposledy)}`
}

/** Odkiaľ skript vznikol (tichý štítok v zozname); ručne v Správe bez štítka. */
export const STITOK_POVODU: Readonly<Record<PovodSkriptu, string | null>> = {
  rucne: null,
  zakazka: 'zo zákazky',
  ai: 'z AI',
  zvyklost: 'zo zvyklostí',
}

/** Počet skriptov pod tabuľkou: „3 skripty · 1 vypnutý“. */
export function textPoctuSkriptov(skripty: readonly { aktivny: boolean }[]): string {
  const vypnute = skripty.filter((s) => !s.aktivny).length
  const pocet = plural(skripty.length, 'skript', 'skripty', 'skriptov')
  return vypnute > 0 ? `${pocet} · ${plural(vypnute, 'vypnutý', 'vypnuté', 'vypnutých')}` : pocet
}

/** Položka kroku ako veta: názov a množstvo slovami („Penetrácia stien – z výmery Plocha stien“). */
export function vetaPolozky(p: PolozkaKroku, mj: string, nazovVymery: (kod: string) => string): string {
  return `${p.nazov || 'Položka bez názvu'} – ${textMnozstva(p.pravidlo, mj, nazovVymery)}`
}

/**
 * Položky kroku skriptu zo zvyklosti, ktoré dávajú dlaždice konfigurátora (kolo k24 b-A5): skript zo zvyklosti ich
 * v novej zákazke nepridá (`vetyVDlazdici`). Všetky → „Tieto položky dávajú dlaždice – v nových zákazkách ich skript
 * nepridá.“; časť menom („Položky „HÁČIKY“ a „Zrkadlo“ dávajú dlaždice – …“, jedna „Položku „HÁČIKY“ dáva dlaždica –
 * v nových zákazkách ju skript nepridá.“); žiadna = null.
 */
export function vetaPoloziekDlazdic(polozky: readonly Pick<PolozkaKroku, 'katalogPolozkaId' | 'nazov'>[], katalogy: readonly string[] | undefined): string | null {
  const tie = polozky.filter((p) => katalogy?.includes(p.katalogPolozkaId))
  if (tie.length === 0) return null
  const jedna = tie.length === 1
  const koniec = `v nových zákazkách ${jedna ? 'ju' : 'ich'} skript nepridá.`
  if (tie.length === polozky.length) return jedna ? `Túto položku dáva dlaždica – ${koniec}` : `Tieto položky dávajú dlaždice – ${koniec}`
  const mena = zoznam(tie.map((p) => `„${p.nazov || 'Položka bez názvu'}“`))
  return jedna ? `Položku ${mena} dáva dlaždica – ${koniec}` : `Položky ${mena} dávajú dlaždice – ${koniec}`
}

/** Množstvo položky skriptu slovami („ako v cenníku“, „vždy 2 ks“, „z výmery Plocha stien × 1,1“). */
export function textMnozstva(pravidlo: PravidloMnozstva, mj: string, nazovVymery: (kod: string) => string): string {
  return pravidlo.druh === 'pevne' ? `vždy ${textPravidla(pravidlo, mj, nazovVymery)}` : textPravidla(pravidlo, mj, nazovVymery)
}

/** Splátky slovami: „30 % po podpise, 70 % po odovzdaní“. */
export function textSplatok(platby: readonly Platba[]): string {
  if (platby.length === 0) return 'bez splátok'
  return platby.map((p) => `${percenta(p.podiel)}${p.udalost ? ` ${p.udalost}` : ''}`).join(', ')
}

/** Termín slovami („dohodou“, „cca 5 týždňov“, „1. 3. 2026 – 15. 3. 2026“). */
export function textTerminu(t: Termin): string {
  if (t.rezim === 'datumy' && (t.od || t.do)) return [t.od, t.do].map((x) => (x ? x.split('-').reverse().map(Number).join('. ') : '…')).join(' – ')
  return t.text.trim() || 'dohodou'
}

/** Riadky textov kroku (poznámky, termín, splátky) na rozbalenie. */
export function riadkyTextov(k: Extract<KrokSkriptu, { druh: 'texty' }>): string[] {
  const out: string[] = []
  if (k.poznamky !== undefined) out.push(k.poznamky.length ? `Poznámky: ${k.poznamky.join(' · ')}` : 'Poznámky: bez poznámok')
  if (k.termin !== undefined) out.push(`Termín: ${textTerminu(k.termin)}`)
  if (k.platby !== undefined) out.push(`Splátky: ${textSplatok(k.platby)}`)
  return out
}

/**
 * Krok skriptu jednou vetou (z jadra) – názov konfigurátora z editora; `veci` = id dlaždíc, ktoré sú veci, po
 * konfigurátoroch (aktívne definície) – „Zvoliť 2 práce a 3 veci v konfigurátore Zdravotechnika“ ako panel Agent (fáza C
 * k20); `polozky` = id dlaždíc, ktoré sú materiál či výrobok – „Zvoliť 10 položiek v Stavbe – materiál“ (kolo k21 C12).
 */
export function vetaKrokuSpravy(k: KrokSkriptu, nazov: NazovKonfiguratora, veci: Readonly<Record<string, readonly string[]>> = {}, polozky: Readonly<Record<string, readonly string[]>> = {}): string {
  return vetaKroku(
    k,
    nazov,
    (modul, dlazdica) => veci[modul]?.includes(dlazdica) ?? false,
    (modul, dlazdica) => polozky[modul]?.includes(dlazdica) ?? false,
  )
}

/** Veci konfigurátorov editora (kód → id dlaždíc vecí) pre `vetaKrokuSpravy`. */
export function veciEditora(konfiguratory: readonly { kod: string; veci: readonly string[] }[]): Record<string, readonly string[]> {
  return Object.fromEntries(konfiguratory.map((k) => [k.kod, k.veci]))
}

/** Položky (materiál, výrobky) konfigurátorov editora (kód → id dlaždíc) pre `vetaKrokuSpravy` (kolo k21 C12). */
export function polozkyEditora(konfiguratory: readonly { kod: string; polozky?: readonly string[] }[]): Record<string, readonly string[]> {
  return Object.fromEntries(konfiguratory.map((k) => [k.kod, k.polozky ?? []]))
}

/**
 * Štatistika úloh agenta za mesiac: „Tento mesiac agent spravil 41 úloh bez AI (skripty a pravidlá) a 6 voľných
 * príkazov s AI.“ Bez príkazu s AI „… a žiadny voľný príkaz s AI.“ – nie „0 s AI“, ktoré vedľa nákladu za AI (sprievodca,
 * texty) pôsobilo ako chyba (kolo k21 C11).
 */
export function textStatistiky(s: { bezAi: number; sAi: number }, rozpis?: RozpisNakladu): string {
  // fáza C k22: rozpis nákladu (`ai_spotreba` – každé volanie AI) môže mať voľné príkazy agenta aj vtedy, keď úloha s AI
  // zapísaná nie je (zrušený príkaz sa ráta ako úloha bez výsledku) – nadpis vtedy nepovie „nič nerobil“ ani „žiadny
  // voľný príkaz“, iba to, čo naozaj ráta: úlohy bez AI (skripty a pravidlá); náklad príkazov povie veta pod ním
  const prikazyVRozpise = s.sAi === 0 && (rozpis?.casti.some((c) => c.nazov === nazovUcelu('agent')) ?? false)
  if (prikazyVRozpise) return s.bezAi === 0 ? 'Tento mesiac agent nespravil žiadnu úlohu bez AI (skripty a pravidlá).' : `Tento mesiac agent spravil ${plural(s.bezAi, 'úlohu', 'úlohy', 'úloh')} bez AI (skripty a pravidlá).`
  if (s.bezAi === 0 && s.sAi === 0) return 'Tento mesiac agent zatiaľ nič nerobil.'
  const sAi = s.sAi === 0 ? 'žiadny voľný príkaz' : plural(s.sAi, 'voľný príkaz', 'voľné príkazy', 'voľných príkazov')
  return `Tento mesiac agent spravil ${plural(s.bezAi, 'úlohu', 'úlohy', 'úloh')} bez AI (skripty a pravidlá) a ${sAi} s${NB}AI.`
}

/**
 * Čo AI tento mesiac stála (súčet `ai_spotreba` za kalendárny mesiac v Bratislave – všetky použitia AI), suma ako
 * v tabuľke Spotreba, a za čo sa platí (kolo k21 C11): „AI tento mesiac stála 0,21 USD – platí sa pri sprievodcovi
 * novej zákazky, textoch ponuky, návrhoch cien a voľných príkazoch agenta.“; nula → „AI tento mesiac nestála nič.“
 * S rozpisom podľa účelu (kolo k22 – `rozpisNakladu`, to isté obdobie) namiesto vety, za čo sa platí, časti so sumami:
 * „AI tento mesiac stála 0,27 USD: sprievodca novej zákazky 0,20 USD, texty ponuky 0,05 USD a voľné príkazy agenta
 * 0,02 USD.“ – celok je súčet častí.
 */
export function textNakladuAi(nakladUsd: Cislo, rozpis?: RozpisNakladu): string {
  const spolu = rozpis?.spolu ?? nakladUsd
  if (d(spolu).isZero()) return 'AI tento mesiac nestála nič.'
  if (!rozpis) return `AI tento mesiac stála ${usd(spolu)} – ${ZA_CO_AI}.`
  if (rozpis.casti.length === 0) return `AI tento mesiac stála ${usd(spolu)}.`
  return `AI tento mesiac stála ${usd(spolu)}: ${zoznam(rozpis.casti.map((c) => `${c.nazov} ${usd(c.nakladUsd)}`))}.`
}

/** Za čo sa AI platí (všetky použitia v `ai_spotreba`) – veta nákladu, keď rozpis podľa účelu nie je po ruke. */
export const ZA_CO_AI = 'platí sa pri sprievodcovi novej zákazky, textoch ponuky, návrhoch cien a voľných príkazoch agenta'

/** Čas posledného prepočtu: „Naposledy prepočítané 24. 11. 2026 o 10:05.“; ešte nebol → veta, čo tlačidlo robí. */
export function textPrepoctu(prepocitane: string | null): string {
  return prepocitane ? `Naposledy prepočítané ${formatujCas(prepocitane)}.` : 'Rozbor beží sám po každom odoslaní ponuky – alebo teraz tlačidlom.'
}

/** Nadpis návrhu (tučný riadok): podľa druhu. */
export function nadpisNavrhu(o: ObsahNavrhu, nazov: NazovKonfiguratora): string {
  switch (o.druh) {
    case 'skript':
      return `Nový skript: ${o.nazov}`
    case 'prikaz':
      return `Nový skript z príkazu „${o.text}“`
    case 'zvycajne':
      return `K „${o.ak.nazov}“ zvyčajne aj „${o.pridat.nazov}“`
    case 'prirazka':
      return `Predvolená prirážka ${nazov(o.modul)}: ${percenta(o.prirazka)}`
    case 'texty':
      return `${o.pole === 'poznamky' ? 'Predvolené poznámky' : o.pole === 'termin' ? 'Predvolený termín' : 'Predvolené splátky'} – ${nazov(o.modul)}`
  }
}

/** Prvé písmeno veľké („v konfigurátore …“ na začiatku vety). */
const velkym = (t: string) => t.charAt(0).toLocaleUpperCase('sk') + t.slice(1)

/** Čo sa stane po „Prijať“ – tichá veta pod nadpisom návrhu. */
export function vetaPrijatia(o: ObsahNavrhu, nazov: NazovKonfiguratora): string {
  switch (o.druh) {
    case 'skript':
    case 'prikaz':
      return 'Po prijatí bude v Skriptoch – spustíte ho jedným klikom v paneli Agent, bez AI.'
    case 'zvycajne':
      return `${velkym(vKonfiguratore(nazov(o.modul)))} vám agent v Skladaní pripomenie „${o.pridat.nazov}“, keď v ponuke bude „${o.ak.nazov}“ – bez AI.`
    case 'prirazka':
      return `Nové zákazky dostanú v ${nazov(o.modul)} prirážku ${percenta(o.prirazka)} namiesto ${percenta(o.predvolena)}. Existujúce sa nezmenia.`
    case 'texty':
      return `Nové zákazky ich dostanú v ${nazov(o.modul)} vopred vyplnené. Existujúce sa nezmenia.`
  }
}

/** Hodnota textov návrhu na rozbalenie (nová a doterajšia). */
export function hodnotyTextov(o: Extract<ObsahNavrhu, { druh: 'texty' }>): { nova: string; doterajsia: string } {
  if (o.pole === 'poznamky') return { nova: o.hodnota.join(' · ') || 'bez poznámok', doterajsia: o.predvolena.join(' · ') || 'bez poznámok' }
  if (o.pole === 'termin') return { nova: textTerminu(o.hodnota), doterajsia: textTerminu(o.predvolena) }
  return { nova: textSplatok(o.hodnota), doterajsia: textSplatok(o.predvolena) }
}

/**
 * Rozbalenie dôkazu: „v 5 zo 6 ponúk“ + „Z ktorých ponúk (5)“ – zoznam sú presne ponuky, ktoré dôkaz tvoria (rovnaké
 * číslo). Opakovaný príkaz nerátá ponuky, ale prijatia („Prijatý s AI 3-krát“) – rozbalenie ukáže zákazky, v ktorých
 * ho niekto prijal („V ktorých zákazkách (2)“).
 */
export function textZakaziekDokazu(d: Pick<Dokaz, 'zakazky'>, druh: ObsahNavrhu['druh'] = 'skript'): string {
  return druh === 'prikaz' ? `V ktorých zákazkách (${d.zakazky.length})` : `Z ktorých ponúk (${d.zakazky.length})`
}

/** Hláška po prijatí návrhu. */
export function hlaskaPrijatia(o: ObsahNavrhu, nazov: NazovKonfiguratora, nazovSkriptu?: string): string {
  switch (o.druh) {
    case 'skript':
    case 'prikaz':
      return `Skript „${nazovSkriptu ?? ''}“ je v Skriptoch.`
    case 'zvycajne':
      return `Pravidlo je prijaté – ${vKonfiguratore(nazov(o.modul))} ho agent v Skladaní ukáže v Súvislostiach.`
    case 'prirazka':
      return `Predvolená prirážka ${nazov(o.modul)} je ${percenta(o.prirazka)}.`
    case 'texty':
      return `Predvolené texty ${nazov(o.modul)} sú zmenené.`
  }
}

/** Zoznam konfigurátorov slovami („Stavba – práca a Okná“). */
export function textKonfiguratorov(kody: readonly string[], nazov: NazovKonfiguratora): string {
  return zoznam(kody.map(nazov))
}

// ---------------------------------------------------------------------------------------------------------------
// Práce kroku „Zvoliť N prác“ (vložené výskyty – kolo k20 C3)
// ---------------------------------------------------------------------------------------------------------------

/** Miestnosť šablóny pre text miestností výskytu (názov a značky). */
export type MiestnostSablony = { nazov: string; znacky: readonly string[] }

/** Hodnoty parametrov výskytu ako v zákazke (chýba = predvolená voľba, prepínač vypnutý) – iba voľby a prepínače. */
function hodnotyStartu(parametre: readonly ParameterEditora[], v: VyskytStartu): HodnotyVyskytu {
  const out: HodnotyVyskytu = {}
  for (const p of parametre) {
    const raw = Object.hasOwn(v.parametre, p.id) ? v.parametre[p.id] : undefined
    if (p.typ === 'prepinac') out[p.id] = { typ: 'prepinac', hodnota: raw === true }
    else {
      const id = typeof raw === 'string' ? raw : p.predvolena
      out[p.id] = { typ: 'volba', volba: p.volby.find((o) => o.id === id) ?? null, vlastna: false }
    }
  }
  return out
}

/** Voľby výskytu slovami ako krátky popis v konfigurátore: nie neutrálne voľby viditeľných parametrov, zapnuté prepínače. */
function volbyStartu(parametre: readonly ParameterEditora[], v: VyskytStartu): string[] {
  const h = hodnotyStartu(parametre, v)
  return parametre.flatMap((p) => {
    if (!jeViditelny(p, h)) return []
    const x = h[p.id]
    if (p.typ === 'prepinac') return x?.typ === 'prepinac' && x.hodnota ? [p.kratko] : []
    return x?.typ === 'volba' && x.volba && !x.volba.neutralna ? [x.volba.kratko ?? x.volba.nazov] : []
  })
}

/**
 * Miestnosti výskytu slovami: „celý byt“ / „bez miestnosti“ (texty definície), výber podľa značiek menami miestností
 * šablóny („Kúpeľňa, WC“, „Obývačka, Spálňa a 3 ďalšie“); šablóna bez takej miestnosti → značky ľudsky („mokrá
 * miestnosť“, „okrem: vonkajšia“). Predvolené miestnosti dlaždice (null) = nič.
 */
export function textMiestnostiStartu(vyber: VyberMiestnosti | null, texty: KonfiguratorEditora['textyMiestnosti'], sablona: readonly MiestnostSablony[]): string | null {
  if (vyber === null) return null
  const vsetky = texty?.vsetky ?? 'všetky miestnosti'
  if (vyber.druh === 'vsetky') return vsetky
  if (vyber.druh === 'ziadne') return texty?.ziadne ?? 'bez miestnosti'
  const miestnosti: Miestnost[] = sablona.map((s, i) => ({ kod: String(i), nazov: s.nazov, poradie: i, dlzka: null, sirka: null, vyska: null, dvere: 0, okna: 0, znacky: [...s.znacky] }))
  const mena = vyberMiestnosti(vyber, miestnosti).map((kod) => miestnosti[Number(kod)]?.nazov ?? kod)
  if (mena.length > 0) return textMiestnosti(mena, miestnosti.length, { vsetkyMiestnosti: vsetky })
  const znacky = (z: readonly string[]) => z.map((x) => nazovZnacky(x, sablona)).join(', ')
  if (vyber.druh === 'prvaSoZnackou') return nazovZnacky(vyber.znacka, sablona)
  if (vyber.druh === 'bezZnaciek') return `okrem: ${znacky(vyber.znacky)}`
  return vyber.okrem?.length ? `${znacky(vyber.znacky)} okrem: ${znacky(vyber.okrem)}` : znacky(vyber.znacky)
}

/**
 * Práce kroku „Zvoliť N prác“ do rozbalenia (v poradí výskytov kroku): názov dlaždice (aj z detailov kroku). Dlaždica
 * vo viacerých výskytoch dostane odlíšenie – voľby a miestnosti, ktoré nemajú všetky jej výskyty („Maľba – Biela ·
 * celý byt“, „Maľba – Farebná · 1 stena · Obývačka“); rovnaký text ešte poradie „(2)“. Dlaždica, ktorú konfigurátor
 * už neponúka (zmazaná alebo skrytá), sa do zoznamu nedá – štart ju preskočí (`preskocene`).
 */
/**
 * Nadpis zoznamu prác kroku podľa toho, čo v ňom je (fáza C k20 – ladí s vetou kroku „Zvoliť 2 práce a 3 veci …“):
 * „Práce (5)“, „Práce a veci (5)“, iba veci „Veci (3)“; materiál a výrobky „Položky (10)“, „Položky a veci (4)“ (kolo
 * k21 C12). Rátajú sa výskyty, ktoré zoznam ukáže (dlaždica v podkladoch).
 */
export function nadpisPracKroku(vyskyty: readonly Pick<VyskytStartu, 'dlazdica'>[], konf: Pick<KonfiguratorEditora, 'dlazdice' | 'veci' | 'polozky'> | undefined): string {
  const zname = vyskyty.filter((v) => konf?.dlazdice[v.dlazdica] !== undefined)
  const veci = zname.filter((v) => konf?.veci.includes(v.dlazdica)).length
  const polozky = zname.filter((v) => !konf?.veci.includes(v.dlazdica) && (konf?.polozky?.includes(v.dlazdica) ?? false)).length
  const prace = zname.length - veci - polozky
  const casti = [...(prace > 0 ? ['práce'] : []), ...(polozky > 0 ? ['položky'] : []), ...(veci > 0 ? ['veci'] : [])]
  const nazov = casti.length === 0 ? 'Práce' : zoznam(casti)
  return `${nazov.charAt(0).toLocaleUpperCase('sk')}${nazov.slice(1)} (${zname.length})`
}

export function praceKroku(vyskyty: readonly VyskytStartu[], konf: KonfiguratorEditora | undefined, sablona: readonly MiestnostSablony[]): { prace: string[]; preskocene: number } {
  const zname = vyskyty.flatMap((v) => {
    const nazov = konf?.dlazdice[v.dlazdica]
    if (nazov === undefined) return []
    const casti = [...volbyStartu(konf?.parametreDlazdic[v.dlazdica] ?? [], v), textMiestnostiStartu(v.miestnosti, konf?.textyMiestnosti ?? null, sablona)]
    return [{ dlazdica: v.dlazdica, nazov, casti: casti.filter((x): x is string => x !== null && x !== '') }]
  })
  const nazvy = zname.map((x) => {
    const vyskytyDlazdice = zname.filter((y) => y.dlazdica === x.dlazdica)
    if (vyskytyDlazdice.length < 2) return x.nazov
    // časť, ktorú majú všetky výskyty dlaždice, nič neodlišuje
    const odlisne = x.casti.filter((c) => !vyskytyDlazdice.every((y) => y.casti.includes(c)))
    return odlisne.length > 0 ? `${x.nazov} – ${odlisne.join(' · ')}` : x.nazov
  })
  const prace = nazvy.map((n, i) => (nazvy.filter((x) => x === n).length > 1 ? `${n} (${nazvy.slice(0, i).filter((x) => x === n).length + 1})` : n))
  return { prace, preskocene: vyskyty.length - zname.length }
}
