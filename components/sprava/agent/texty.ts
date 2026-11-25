/**
 * Správa → Agent – texty obrazoviek bez Reactu a servera (testuje ich texty.test.ts): použitie skriptu, odkiaľ vznikol,
 * položky kroku ako vety, štatistika mesiaca, návrhy zo zvyklostí slovami a čas prepočtu. Čísla formátuje
 * lib/kalkulacia/format, kroky skriptu ako vety `vetaKroku` (lib/agent/texty).
 */
import type { KrokSkriptu, PolozkaKroku, PovodSkriptu } from '@/lib/agent/kroky'
import { percenta, vetaKroku, zoznam, type NazovKonfiguratora } from '@/lib/agent/texty'
import type { Dokaz, ObsahNavrhu } from '@/lib/agent/zvyklosti'
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB, plural, usd } from '@/lib/kalkulacia/format'
import { formatujCas } from '@/lib/store/texty'
import { textPravidla } from '@/lib/zostavy/texty'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'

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

/** Krok skriptu jednou vetou (z jadra) – názov konfigurátora z editora. */
export function vetaKrokuSpravy(k: KrokSkriptu, nazov: NazovKonfiguratora): string {
  return vetaKroku(k, nazov)
}

/** Štatistika úloh mesiaca: „Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.“ */
export function textStatistiky(s: { bezAi: number; sAi: number }): string {
  if (s.bezAi === 0 && s.sAi === 0) return 'Tento mesiac agent zatiaľ nič nerobil.'
  return `Tento mesiac: ${plural(s.bezAi, 'úloha', 'úlohy', 'úloh')} bez AI (skripty a pravidlá), ${fcislo(String(s.sAi), 0, 0)}${NB}s AI.`
}

/**
 * Čo AI tento mesiac stála (súčet `ai_spotreba` za kalendárny mesiac v Bratislave – všetky použitia AI), suma ako
 * v tabuľke Spotreba: „AI tento mesiac stála 0,21 USD (všetky použitia vrátane sprievodcu a textov).“; nula → „AI
 * tento mesiac nestála nič.“
 */
export function textNakladuAi(nakladUsd: Cislo): string {
  if (d(nakladUsd).isZero()) return 'AI tento mesiac nestála nič.'
  return `AI tento mesiac stála ${usd(nakladUsd)} (všetky použitia vrátane sprievodcu a textov).`
}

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

/** Čo sa stane po „Prijať“ – tichá veta pod nadpisom návrhu. */
export function vetaPrijatia(o: ObsahNavrhu, nazov: NazovKonfiguratora): string {
  switch (o.druh) {
    case 'skript':
    case 'prikaz':
      return 'Po prijatí bude v Skriptoch – spustíte ho jedným klikom v paneli Agent, bez AI.'
    case 'zvycajne':
      return `V Skladaní ${nazov(o.modul)} vám agent pripomenie „${o.pridat.nazov}“, keď v ponuke bude „${o.ak.nazov}“ – bez AI.`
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
      return `Pravidlo je prijaté – v Skladaní ${nazov(o.modul)} ho agent ukáže v Súvislostiach.`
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
