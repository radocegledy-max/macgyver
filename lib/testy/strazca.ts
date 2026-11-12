/**
 * Strážca údajov pre klienta (iba testy): zoznam nákupných hodnôt zákazky (nákupy, náklady, zisky, prirážky,
 * marže, rabaty) v podobe, v akej by sa mohli objaviť v JSON, HTML alebo v texte PDF, a ich vyhľadanie.
 *
 * Náhodné zhody s predajnými hodnotami sa riešia odčítaním: zakázaná je iba podoba nákupnej hodnoty, ktorá sa
 * nezhoduje so žiadnou podobou hodnoty, ktorú klient vidieť smie (predajné ceny, sumy, množstvá, DPH, splátky,
 * sadzby, percentá splátok). Príklad: pri prirážke 0 % je nákup = predaj (Okná, Mobiliár) – taká cena je
 * predajná a klient ju vidieť musí. Hľadá sa s hranicami čísel (nie „411,32 €“ vo vnútri „7 411,32 €“).
 */
import type { Rozpocet, VysledokZakazky } from '@/lib/kalkulacia'
import { eur, fcislo, fpr, pct, pct2 } from '@/lib/kalkulacia'
import { centy, cislo, d, STO } from '@/lib/kalkulacia/desatinne'
import { textCenyMj, textMnozstva, textPercent } from '@/lib/klient/zobrazenie'

type Druh = 'peniaze' | 'podiel'

/** Pevná medzera a úzka pevná medzera → medzera, viac medzier → jedna. */
export function normalizujText(text: string): string {
  return text.replace(/[  ]/g, ' ').replace(/\s+/g, ' ')
}

function podoby(x: string, druh: Druh): string[] {
  const v = d(x)
  const raw = [cislo(v), centy(v), cislo(v.toDecimalPlaces(4))]
  if (druh === 'peniaze') return [...raw, eur(v), fcislo(v, 2, 2), fpr(v), textCenyMj(cislo(v))].map(normalizujText)
  return [...raw, pct(v), pct2(v), textPercent(cislo(v)), fcislo(v.times(STO), 0, 2)].map(normalizujText)
}

type Hodnota = { x: string; druh: Druh; popis: string }

/** Nákupné hodnoty zákazky (všetko, čo klient nesmie vidieť). */
export function nakupneHodnoty(rozpocet: Rozpocet, v: VysledokZakazky): Hodnota[] {
  const out: Hodnota[] = []
  const pridaj = (x: string | null | undefined, druh: Druh, popis: string) => {
    if (x !== null && x !== undefined) out.push({ x, druh, popis })
  }
  for (const m of rozpocet.moduly) {
    const vm = v.moduly[m.kod]
    if (!vm) continue
    pridaj(m.prirazka, 'podiel', `${m.kod} prirážka modulu`)
    for (const s of ['naklad', 'zisk'] as const) {
      pridaj(vm[s].presne, 'peniaze', `${m.kod} ${s}`)
      pridaj(vm[s].zaokruhlene, 'peniaze', `${m.kod} ${s}`)
    }
    pridaj(vm.prirazka, 'podiel', `${m.kod} prirážka`)
    pridaj(vm.marza, 'podiel', `${m.kod} marža`)
    for (const sek of vm.sekcie) {
      for (const s of ['naklad', 'zisk'] as const) {
        pridaj(sek[s].presne, 'peniaze', `${m.kod}/${sek.nazov} ${s}`)
        pridaj(sek[s].zaokruhlene, 'peniaze', `${m.kod}/${sek.nazov} ${s}`)
      }
      pridaj(sek.prirazka, 'podiel', `${m.kod}/${sek.nazov} prirážka`)
      pridaj(sek.marza, 'podiel', `${m.kod}/${sek.nazov} marža`)
    }
    for (const p of m.polozky) {
      const r = vm.polozky[p.id]
      const kde = `${m.kod}/${p.predmet}`
      pridaj(p.nakupMj, 'peniaze', `${kde} nákup/MJ`)
      pridaj(r?.nakupMj, 'peniaze', `${kde} nákup/MJ`)
      pridaj(r?.nakup, 'peniaze', `${kde} nákup`)
      pridaj(r?.zisk, 'peniaze', `${kde} zisk`)
      pridaj(r?.prirazka, 'podiel', `${kde} prirážka`)
      pridaj(r?.marza, 'podiel', `${kde} marža`)
      pridaj(r?.pouzitaPrirazka, 'podiel', `${kde} prirážka`)
      pridaj(p.vlastnaPrirazka, 'podiel', `${kde} vlastná prirážka`)
      pridaj(p.rabat, 'podiel', `${kde} rabat`)
    }
  }
  for (const s of ['naklad', 'zisk'] as const) {
    for (const sk of [v, v.bezRezie, v.rezia, ...Object.values(v.skupiny)]) {
      pridaj(sk[s].presne, 'peniaze', `zákazka ${s}`)
      pridaj(sk[s].zaokruhlene, 'peniaze', `zákazka ${s}`)
    }
  }
  for (const sk of [v, v.bezRezie, v.rezia, ...Object.values(v.skupiny)]) {
    pridaj(sk.prirazka, 'podiel', 'zákazka prirážka')
    pridaj(sk.marza, 'podiel', 'zákazka marža')
  }
  return out
}

/**
 * Všetky podoby hodnôt, ktoré klient vidieť smie – iba z predajnej strany výsledku enginu (nie z hotovej ponuky,
 * inak by únik nákupnej hodnoty do ponuky „povolil“ sám seba). `dalsie` = známe odvodené sumy (zaokrúhlenie).
 */
export function povolenePodoby(rozpocet: Rozpocet, v: VysledokZakazky, dalsie: readonly string[] = []): Set<string> {
  const povolene = new Set<string>()
  const peniaze = (x: string | null | undefined) => x != null && podoby(x, 'peniaze').forEach((p) => povolene.add(p))
  const podiel = (x: string | null | undefined) => x != null && podoby(x, 'podiel').forEach((p) => povolene.add(p))
  for (const m of rozpocet.moduly) {
    const vm = v.moduly[m.kod]
    if (!vm) continue
    for (const x of [vm.predaj, ...vm.sekcie.map((s) => s.predaj)]) {
      peniaze(x.presne)
      peniaze(x.zaokruhlene)
    }
    for (const x of [vm.dph.zaklad, vm.dph.dph, vm.dph.sDph, vm.dph.sDphPresne, ...vm.splatky.splatky.map((s) => s.suma)]) peniaze(x)
    podiel(vm.dph.sadzba)
    vm.splatky.splatky.forEach((s) => podiel(s.podiel))
    for (const p of m.polozky) {
      const r = vm.polozky[p.id]
      peniaze(r?.predajMj)
      peniaze(r?.predaj)
      peniaze(r?.mnozstvo)
      peniaze(p.cennikovaCena)
      peniaze(p.pevnaCena)
      if (r) povolene.add(normalizujText(textMnozstva({ mnozstvo: r.mnozstvo, mj: p.mj })))
    }
  }
  for (const x of [v.predaj, v.bezRezie.predaj, v.rezia.predaj, ...Object.values(v.skupiny).map((s) => s.predaj)]) {
    peniaze(x.presne)
    peniaze(x.zaokruhlene)
  }
  for (const x of [v.dph.zaklad, v.dph.dph, v.dph.sDph, v.dph.sDphPresne]) peniaze(x)
  podiel(v.sadzbaDph)
  // rozpočítané sumy riadkov a sekcií sa od samostatne zaokrúhlených líšia najviac o cent (lib/klient/zaokruhlenie.ts)
  for (const m of rozpocet.moduly) {
    const vm = v.moduly[m.kod]
    for (const x of [...Object.values(vm?.polozky ?? {}).map((r) => r.predaj), ...(vm?.sekcie ?? []).map((s) => s.predaj.presne)]) {
      if (x === null) continue
      for (const o of ['-0.01', '0', '0.01']) peniaze(centy(d(x).plus(d(o))))
    }
  }
  dalsie.forEach(peniaze)
  return povolene
}

export type Zakazane = { podoba: string; popis: string; vyraz: RegExp }

/** Zakázané podoby nákupných hodnôt (bez náhodných zhôd s predajom), každá s regulárnym výrazom s hranicami čísel. */
export function zakazanePodoby(rozpocet: Rozpocet, v: VysledokZakazky, dalsie: readonly string[] = []): Zakazane[] {
  const povolene = povolenePodoby(rozpocet, v, dalsie)
  const videne = new Set<string>()
  const out: Zakazane[] = []
  for (const h of nakupneHodnoty(rozpocet, v)) {
    for (const p of podoby(h.x, h.druh)) {
      // krátke celé čísla („4“, „20“) sú všade (dátumy, čísla položiek) – tie stráži kontrola kľúčov a JSON
      if (povolene.has(p) || videne.has(p) || /^-?\d{1,3}$/.test(p)) continue
      videne.add(p)
      const vyraz = new RegExp(`(?<![\\d.,])(?<!\\d )${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d])`)
      out.push({ podoba: p, popis: h.popis, vyraz })
    }
  }
  return out
}

/** Nájdené zakázané podoby v texte (normalizovanom). */
export function najdiZakazane(text: string, zakazane: readonly Zakazane[]): Zakazane[] {
  const t = normalizujText(text)
  return zakazane.filter((z) => z.vyraz.test(t))
}

/** Text HTML bez štýlov, skriptov a značiek (entity dekódované). */
export function textHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

/** Kľúče objektov (rekurzívne) – kontrola, že objekt pre klienta nemá žiadne nákupné pole. */
export function klucePonuky(o: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(o)) o.forEach((x) => klucePonuky(x, out))
  else if (o && typeof o === 'object') {
    for (const [k, x] of Object.entries(o)) {
      out.add(k)
      klucePonuky(x, out)
    }
  }
  return out
}

/** Hodnoty listov (reťazce s číslom), pre kontrolu JSON. */
export function ciselneListy(o: unknown, out: string[] = []): string[] {
  if (typeof o === 'string' && /^-?\d+(\.\d+)?$/.test(o)) out.push(cislo(d(o)))
  else if (Array.isArray(o)) o.forEach((x) => ciselneListy(x, out))
  else if (o && typeof o === 'object') Object.values(o).forEach((x) => ciselneListy(x, out))
  return out
}

/** Obsah modulu pre klienta – stačí to, čo majú náhľad (`ModulPreKlienta`) aj ponuka (`PonukaPreKlienta.moduly`). */
type ModulSUdajmi = { sekcie: readonly { polozky: readonly { udaje: readonly { popis: string; hodnota: string }[] }[] }[] }

/**
 * Ďalšie údaje položiek (R54) ako text „popis hodnota“ (normalizovaný). Sú to údaje z hárku, ktoré klient vidieť má
 * (čísla miestností „1.02“, rozmery, kódy) a ktoré sa môžu náhodou zhodovať s podobou nákupnej hodnoty („1.02“ =
 * nákup / MJ inej položky). Že v údajoch nie je nič iné než polia z `udajePolozky`, overuje strážny test zvlášť.
 */
export function textyUdajov(moduly: readonly ModulSUdajmi[]): string[] {
  const out = new Set<string>()
  for (const m of moduly) for (const s of m.sekcie) for (const r of s.polozky) for (const u of r.udaje) out.add(normalizujText(`${u.popis} ${u.hodnota}`))
  // dlhšie skôr („Miestnosť 1.02 A“ pred „Miestnosť 1.02“)
  return [...out].sort((a, b) => b.length - a.length)
}

/**
 * Text bez ďalších údajov položiek – pred hľadaním zakázaných podôb. Vyreže sa vždy celý „popis hodnota“ (napr.
 * „Miestnosť 1.02“), takže tá istá hodnota inde v texte (podstrčený nákup „1.02“) sa stále nájde.
 */
export function bezUdajov(text: string, udaje: readonly string[]): string {
  let t = normalizujText(text)
  for (const u of udaje) t = t.split(u).join(' ‹údaj› ')
  return t
}
