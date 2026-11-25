/**
 * Kontroly modulu (ANALYZA R30): bez ceny, bez množstva, mimo súčtu, prirážka riadku alebo modulu pod minimom,
 * súčet splátok ≠ 100 % (iba v module s aspoň jednou započítanou položkou), väzba na neexistujúcu výmeru, chyba výrazu
 * výmery, ceny „príklad“ v generovaných riadkoch dynamického konfigurátora (docs/KONFIGURATOR-MATERIAL.md §8.5 –
 * jedno varovanie za modul so skokom na prvý taký riadok, neblokuje).
 * Text v číselnom poli hlási importér (v dátach enginu text v číselnom poli byť nemôže).
 */
import { d } from './desatinne'
import { pct, plural } from './format'
import type { Cislo, Modul, Upozornenie, VysledokPolozky, VysledokSplatok } from './typy'

/**
 * Minimálna prirážka pre kontrolu „pod minimom“: spoločná (Nastavenia; `null` = bez kontroly) alebo spoločná
 * a vlastná pre niektoré konfigurátory (Správa → Konfigurátory; konfigurátor bez vlastnej má spoločnú).
 */
export type MinimalnaPrirazka = Cislo | null | { spolocna: Cislo | null; moduly: Readonly<Record<string, Cislo>> }

/** Minimum pre modul `kod`: vlastné minimum konfigurátora, inak spoločné; neuvedené = bez kontroly. */
export function minimumModulu(minimalna: MinimalnaPrirazka | undefined, kod: string): Cislo | null {
  if (minimalna === undefined || minimalna === null || typeof minimalna === 'string') return minimalna ?? null
  return minimalna.moduly[kod] ?? minimalna.spolocna
}

/** Rovnaké minimá (obchod na klientovi vznikne nanovo iba pri naozajstnej zmene, nie pri novom objekte zo servera). */
export function rovnakeMinimum(a: MinimalnaPrirazka | undefined, b: MinimalnaPrirazka | undefined): boolean {
  const kluc = (m: MinimalnaPrirazka | undefined) => {
    if (m === undefined || m === null || typeof m === 'string') return JSON.stringify(m ?? null)
    return JSON.stringify([m.spolocna, Object.entries(m.moduly).sort(([x], [y]) => (x < y ? -1 : 1))])
  }
  return kluc(a) === kluc(b)
}

export type VstupKontrol = {
  modul: Modul
  polozky: Record<string, VysledokPolozky>
  splatky: VysledokSplatok
  /** minimálna prirážka z Nastavení (napr. „0.1“); null = nekontroluje sa */
  minimalnaPrirazka: Cislo | null
}

export function skontrolujModul({ modul, polozky, splatky, minimalnaPrirazka }: VstupKontrol): Upozornenie[] {
  const min = minimalnaPrirazka === null ? null : d(minimalnaPrirazka)
  const out: Upozornenie[] = []
  let dedi = false
  for (const p of modul.polozky) {
    const v = polozky[p.id] as VysledokPolozky
    const nazov = `„${p.predmet || 'bez názvu'}“`
    const polozkaId = p.id
    if (v.chybaVazby) {
      out.push({ kod: v.chybaVazby.kod, zavaznost: 'chyba', sprava: v.chybaVazby.sprava, polozkaId, vymera: v.chybaVazby.vymera })
    }
    if (v.bezCeny) out.push({ kod: 'bezCeny', zavaznost: 'varovanie', sprava: `Položka ${nazov} nemá cenu.`, polozkaId })
    if (v.bezMnozstva) out.push({ kod: 'bezMnozstva', zavaznost: 'varovanie', sprava: `Položka ${nazov} nemá množstvo.`, polozkaId })
    if (v.mimoSuctu) {
      const sprava = `Položka ${nazov} je mimo súčtu – do ponuky sa nezapočíta.`
      out.push({ kod: 'mimoSuctu', zavaznost: 'varovanie', sprava, polozkaId })
    }
    if (!v.vSucte) continue
    if (p.rezim === 'inherit') {
      dedi = true
    } else if (min && v.prirazka !== null && d(v.prirazka).lt(min)) {
      const sprava = `Prirážka položky ${nazov} je ${pct(v.prirazka)}, minimum je ${pct(min)}.`
      out.push({ kod: 'prirazkaPolozkyPodMinimom', zavaznost: 'varovanie', sprava, polozkaId })
    }
  }
  if (min && dedi && d(modul.prirazka).lt(min)) {
    const sprava = `Prirážka modulu je ${pct(modul.prirazka)}, minimum je ${pct(min)}.`
    out.push({ kod: 'prirazkaModuluPodMinimom', zavaznost: 'varovanie', sprava })
  }
  // súčet splátok sa hlási iba v module, ktorý má čo fakturovať – aspoň jednu započítanú položku (prázdny modul novej
  // zákazky so splátkami 0 % nemá kričať „1 upozornenie“)
  if (splatky.chyba && modul.polozky.some((p) => p.zapocitana)) out.push({ kod: 'sucetSplatok', zavaznost: 'chyba', sprava: splatky.chyba })
  // cena „príklad“ zo snímky konfigurátora (riadok bez prepisu ceny) – pripomienka pred odoslaním ponuky
  const ceny = modul.konfig?.ceny
  if (ceny) {
    const priklady = modul.polozky.filter(
      (p) => p.konfigKluc !== null && p.katalogPolozkaId !== null && p.rezim !== 'fixed' && ceny[p.katalogPolozkaId]?.priklad === true && (polozky[p.id] as VysledokPolozky).vSucte,
    )
    const prva = priklady[0]
    if (prva) {
      const n = priklady.length
      const sprava = `${plural(n, 'položka má', 'položky majú', 'položiek má')} cenu „príklad“ – ${n === 1 ? 'overte ju' : 'overte ich'}.`
      out.push({ kod: 'cenaPriklad', zavaznost: 'varovanie', sprava, polozkaId: prva.id })
    }
  }
  return out
}
