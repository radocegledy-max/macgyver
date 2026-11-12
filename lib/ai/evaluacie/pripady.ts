/**
 * Evaluácie AI (PROMPT bod 6): sprievodca pre 3-izbový byt 68 m² (kompletná rekonštrukcia, stredný štandard),
 * garzónku (iba zariadenie) a samostatnú kúpeľňu, plus jeden príkaz poradcu. Očakávané konfigurátory a kontroly
 * vyhodnotí `vyhodnotPlan` / `vyhodnotPrikaz`; skript `corepack pnpm ai:evaluacie` ich spustí proti skutočnému API.
 */
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku } from '@/lib/operacie'

import { prazdnyRozpocet } from '@/lib/data/jadro/zakazky'

import { obsahujeInternyKod, obsahujeNazovNastroja, obsahujeSumu } from '../ocista'
import type { PlanSprievodcu, VstupSprievodcu, VysledokPrikazu } from '../typy'

export type Rozsah = { kod: string; min: number; max: number }

export type PripadSprievodcu = {
  kod: string
  nazov: string
  vstup: VstupSprievodcu
  ocakavane: {
    zapnute: string[]
    vypnute: string[]
    vymery: Rozsah[]
    minOtazok: number
  }
}

export type PripadPoradcu = {
  kod: string
  nazov: string
  modul: string
  prikaz: string
  /** časť predmetu pridanej položky (bez diakritiky) */
  ocakavanaPolozka: string
}

export const PRIPADY_SPRIEVODCU: PripadSprievodcu[] = [
  {
    kod: 'byt-68',
    nazov: '3-izbový byt 68 m², kompletná rekonštrukcia, stredný štandard',
    vstup: { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1, rozpocet: '85000', termin: null, poznamka: '' },
    ocakavane: {
      zapnute: ['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha', 'baterie-sanita-obklad-dlazba-radiatory', 'dvere', 'svietidla', 'rezijne-naklady'],
      vypnute: [],
      vymery: [
        { kod: 'steny', min: 100, max: 230 },
        { kod: 'stropy', min: 55, max: 75 },
        { kod: 'podlahy_spolu', min: 55, max: 75 },
        { kod: 'dlazba', min: 3, max: 25 },
        { kod: 'obklad_120x60', min: 10, max: 50 },
      ],
      minOtazok: 3,
    },
  },
  {
    kod: 'garzonka-zariadenie',
    nazov: 'Garzónka, iba zariadenie',
    vstup: { typ: 'byt – garzónka', rozsah: 'iba zariadenie', standard: 'stredný', plocha: '30', vyska: '2.6', izby: 1, kupelne: 1, wc: 0, rozpocet: null, termin: null, poznamka: '' },
    ocakavane: {
      zapnute: ['vstavany-nabytok', 'elektrospotrebice', 'mobiliar', 'svietidla', 'rezijne-naklady'],
      vypnute: ['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha', 'okna', 'baterie-sanita-obklad-dlazba-radiatory', 'klimatizacie'],
      vymery: [],
      minOtazok: 3,
    },
  },
  {
    kod: 'kupelna',
    nazov: 'Samostatná kúpeľňa',
    vstup: { typ: 'kúpeľňa', rozsah: 'samostatná kúpeľňa', standard: 'stredný', plocha: '5', vyska: '2.6', izby: 0, kupelne: 1, wc: 0, rozpocet: null, termin: null, poznamka: 'vaňa sa mení za sprchový kút' },
    ocakavane: {
      zapnute: ['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory', 'rezijne-naklady'],
      vypnute: ['podlaha', 'okna', 'vstavany-nabytok', 'elektrospotrebice', 'calunenie', 'mobiliar', 'klimatizacie', 'drez-bateria-a-vybavenie-kuchyne'],
      vymery: [
        { kod: 'dlazba', min: 3, max: 8 },
        { kod: 'obklad_120x60', min: 8, max: 40 },
        { kod: 'podlaha_laminat', min: 0, max: 0 },
      ],
      minOtazok: 3,
    },
  },
]

export const PRIPADY_PORADCU: PripadPoradcu[] = [
  {
    kod: 'poradca-hydroizolacia',
    nazov: 'Poradca: „pridaj hydroizoláciu do sprchového kúta“ (vzorová Stavba)',
    modul: 'stavba-praca',
    prikaz: 'pridaj hydroizoláciu do sprchového kúta',
    ocakavanaPolozka: 'hydroizol',
  },
]

export type Kontrola = { nazov: string; ok: boolean; detail: string }

const n = (x: string | null | undefined) => (x === null || x === undefined ? NaN : Number(x))

/**
 * Kontroly textu pre rozpočtára (prompty.ts, pravidlá 2 a 3): bez názvov nástrojov a interných kódov (tie by
 * zachytila aj serverová poistka `ocista.ts`) a bez peňažných súm (tie poistka nemení – overuje sa prompt).
 */
export function kontrolyTextu(texty: readonly string[]): Kontrola[] {
  const ukazka = (f: (t: string) => boolean) => texty.filter(f).map((t) => `„${t.slice(0, 90)}“`).join(' · ')
  const nastroje = ukazka(obsahujeNazovNastroja)
  const kody = ukazka(obsahujeInternyKod)
  const sumy = ukazka(obsahujeSumu)
  return [
    { nazov: 'text bez názvov nástrojov', ok: nastroje === '', detail: nastroje },
    { nazov: 'text bez interných kódov a id', ok: kody === '', detail: kody },
    { nazov: 'text bez peňažných súm', ok: sumy === '', detail: sumy },
  ]
}

/** Kontroly plánu: AI beží, očakávané konfigurátory, výmery v rozsahu, otázky, suma z enginu sedí s operáciami plánu. */
export function vyhodnotPlan(p: PripadSprievodcu, plan: PlanSprievodcu, operacie: unknown[] | null): Kontrola[] {
  const zap = new Map(plan.moduly.map((m) => [m.kod, m.zapnuty]))
  const out: Kontrola[] = [{ nazov: 'AI plán (nie šablóna bez AI)', ok: plan.ai, detail: plan.ai ? 'áno' : `stav AI: ${plan.stavAi.stav}` }]
  const chybajuce = p.ocakavane.zapnute.filter((k) => !zap.get(k))
  out.push({ nazov: 'očakávané konfigurátory zapnuté', ok: chybajuce.length === 0, detail: chybajuce.length ? `vypnuté: ${chybajuce.join(', ')}` : 'všetky' })
  const navyse = p.ocakavane.vypnute.filter((k) => zap.get(k))
  out.push({ nazov: 'konfigurátory mimo rozsahu vypnuté', ok: navyse.length === 0, detail: navyse.length ? `zapnuté: ${navyse.join(', ')}` : 'všetky' })
  for (const r of p.ocakavane.vymery) {
    const v = n(plan.vymery.find((x) => x.kod === r.kod)?.hodnota)
    out.push({ nazov: `výmera ${r.kod} v rozsahu ${r.min} – ${r.max} m²`, ok: v >= r.min && v <= r.max, detail: Number.isNaN(v) ? 'chýba' : `${v} m²` })
  }
  out.push({ nazov: 'všetky výmery označené ako odhad', ok: plan.vymery.every((v) => v.odhad), detail: '' })
  out.push({ nazov: `aspoň ${p.ocakavane.minOtazok} otázky na obhliadku`, ok: plan.otazky.length >= p.ocakavane.minOtazok, detail: `${plan.otazky.length}` })
  out.push({ nazov: 'dôvod výberu konfigurátorov', ok: plan.dovodVyberu.trim().length > 20, detail: plan.dovodVyberu.slice(0, 120) })
  out.push({ nazov: 'každý konfigurátor má dôvod', ok: plan.moduly.every((m) => m.dovod.trim().length > 0), detail: '' })
  out.push(...kontrolyTextu([plan.dovodVyberu, ...plan.kroky, ...plan.otazky, ...plan.moduly.map((m) => m.dovod), ...plan.vymery.map((v) => v.dovod)]))
  if (operacie) {
    const prazdny: Rozpocet = prazdnyRozpocet({ sadzbaDph: '0.23', prirazka: '0.2' })
    const a = aplikujDavku(prazdny, operacie as never)
    const suma = a.ok ? vypocitajZakazku(a.rozpocet).dph.zaklad : null
    out.push({ nazov: 'odhad sumy = engine nad operáciami plánu', ok: suma === plan.odhadSumy.bezDph, detail: `${plan.odhadSumy.bezDph} € ± ${plan.odhadSumy.rozptylPercent} %` })
  }
  return out
}

/** Kontroly príkazu poradcu: návrh pridá očakávanú položku do modulu; cena iba so zdrojom. */
export function vyhodnotPrikaz(p: PripadPoradcu, v: VysledokPrikazu): Kontrola[] {
  if (v.stav !== 'navrh') return [{ nazov: 'návrh vznikol', ok: false, detail: `${v.stav}: ${'sprava' in v ? v.sprava : 'text' in v ? v.text : ''}` }]
  const pridane = v.navrh.operacie.filter((o) => o.typ === 'polozka.pridaj') as { modul: string; polozka: { predmet: string; nakupMj: string | null } }[]
  const ciel = pridane.filter((o) => o.modul === p.modul && o.polozka.predmet.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(p.ocakavanaPolozka))
  const sCenou = pridane.filter((o) => o.polozka.nakupMj !== null)
  const zdrojeCien = v.navrh.zdroje.filter((z) => z.typ === 'katalog' || z.typ === 'historia')
  return [
    { nazov: 'návrh vznikol (AI, nástroje)', ok: v.ai, detail: v.navrh.nazov },
    { nazov: 'pridá očakávanú položku do modulu', ok: ciel.length > 0, detail: ciel.map((o) => o.polozka.predmet).join(', ') || 'nič' },
    { nazov: 'cena iba so zdrojom (katalóg / história)', ok: sCenou.length === 0 || zdrojeCien.length > 0, detail: `${sCenou.length} s cenou, ${zdrojeCien.length} zdrojov` },
    { nazov: 'rozdiel počíta engine', ok: v.navrh.rozdiel.moduly.some((m) => m.kod === p.modul), detail: v.riadky.map((r) => `${r.popis} ${r.pred} → ${r.po}`).join('; ') },
    ...kontrolyTextu([v.odovodnenie]),
  ]
}
