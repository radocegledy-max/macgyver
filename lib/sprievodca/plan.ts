/**
 * Zobrazenie plánu sprievodcu (čistá logika): z `PlanSprievodcu` (AI vrstva – všetky sumy z enginu) a z voľby
 * konfigurátorov pred použitím zostaví texty karty „AI plán – kontrolný zoznam“ (Main:313–356, rozbor §3.7). Odhad
 * sumy sa ráta zo zapnutých konfigurátorov (kolo k20 B1).
 *
 * Zástupné texty dizajnu (`[ODHAD] m²`, `[ODHAD SUMY] €`, `[ROZPTYL] %`, `[OTÁZKA NA OBHLIADKU 1–3]`,
 * `[ODÔVODNENIE VÝBERU KONFIGURÁTOROV A ZDROJ]`) nahradia skutočné údaje plánu; kde údaj nepríde, zástupný text
 * ostane viditeľný.
 */
import type { ModulPlanu, PlanSprievodcu } from '@/lib/ai/typy'
import { odhadZCasti, porovnanieSRozpoctom, type CastOdhadu } from '@/lib/kalkulacia'
import { eur, fcislo, NB, plural } from '@/lib/kalkulacia/format'
import { MODULY, modulPodlaKodu } from '@/lib/moduly'

export const ZASTUPNE_PLANU = {
  dovodVyberu: '[ODÔVODNENIE VÝBERU KONFIGURÁTOROV A ZDROJ]',
  odhad: '[ODHAD]',
  odhadSumy: '[ODHAD SUMY]',
  rozptyl: '[ROZPTYL]',
  otazka: (i: number) => `[OTÁZKA NA OBHLIADKU ${i}]`,
} as const

export type PohladModuluPlanu = {
  kod: string
  cislo: number
  nazov: string
  zapnuty: boolean
  dovod: string
}

export type PohladVymeryPlanu = { kod: string; nazov: string; hodnota: string; dovod: string }

export type PohladPlanu = {
  ai: boolean
  /** pokojná veta „odhad bez AI“ (AI nedostupná, vypnutá, limit) – riadok `role="status"`; null pri AI pláne */
  bezAi: string | null
  moduly: PohladModuluPlanu[]
  dovodVyberu: string
  /** zadané výmery (dizajn ukazuje iba tie, odvodené počíta engine) – vždy s označením „odhad“ */
  vymery: PohladVymeryPlanu[]
  odhad: {
    /** „41 234,56 €“ – stred odhadu bez DPH */
    suma: string
    /** „15“ alebo „12,5“ (bez znaku %) */
    rozptyl: string
    /** „Bez DPH, s DPH 50 718,51 €. Súčet úvodných položiek pri odhadnutých výmerách. …“ (podľa zapnutých) */
    popis: string
  }
  /** „Rozpočet klienta:“ – suma alebo „—“ */
  rozpocetKlienta: string
  porovnanie: { text: string; ton: 'warn' | 'profit' } | null
  kroky: string[]
  otazky: string[]
  upozornenia: string[]
}

const POROVNANIE: Record<NonNullable<PlanSprievodcu['porovnanieSRozpoctom']>, { text: string; ton: 'warn' | 'profit' }> = {
  nad: { text: 'odhad s DPH je nad rozpočtom', ton: 'warn' },
  'v-rozpocte': { text: 'odhad s DPH je v rozpočte', ton: 'profit' },
  pod: { text: 'odhad s DPH je pod rozpočtom', ton: 'profit' },
}

/** Konfigurátory, ktoré plán zapína (predvolený stav zaškrtávacích políčok). */
export function zapnutePodlaPlanu(plan: Pick<PlanSprievodcu, 'moduly'>): Set<string> {
  return new Set(plan.moduly.filter((m) => m.zapnuty).map((m) => m.kod))
}

/** Voľba pre `pouziPlan` (`VolbyPlanu.zapnuteModuly`) v poradí čísel modulov. */
export function zapnuteNaVolbu(zapnute: ReadonlySet<string>): string[] {
  return MODULY.filter((m) => zapnute.has(m.kod)).map((m) => m.kod)
}

/** Plocha výmery ako v čipe Stavby: „43,50 m²“; bez hodnoty zástupný text „[ODHAD] m²“. */
export function textVymery(hodnota: string | null): string {
  return `${hodnota === null ? ZASTUPNE_PLANU.odhad : fcislo(hodnota, 2, 2)}${NB}m²`
}

function modulPlanu(m: ModulPlanu, zapnute: ReadonlySet<string>): PohladModuluPlanu {
  const katalog = modulPodlaKodu(m.kod)
  return {
    kod: m.kod,
    cislo: katalog?.cislo ?? m.cislo,
    nazov: katalog?.nazov ?? m.nazov,
    zapnuty: zapnute.has(m.kod),
    dovod: m.dovod.trim(),
  }
}

/** Veta o položkách zapnutých konfigurátorov bez ceny pod odhadom („3 položky bez ceny v odhade chýbajú.“); bez nich prázdna. */
export function vetaBezCeny(n: number): string {
  return n > 0 ? `${plural(n, 'položka bez ceny v odhade chýba', 'položky bez ceny v odhade chýbajú', 'položiek bez ceny v odhade chýba')}.` : ''
}

/** Veta pod odhadom plánu spred kola k20 (bez častí po konfigurátoroch) – odhad sa vypnutím konfigurátora nezmení. */
export const VETA_ODHADU_VSETKYCH = 'Odhad je pri všetkých navrhnutých konfigurátoroch.'

/**
 * Odhad sumy podľa zapnutých konfigurátorov (kolo k20 B1): z častí plánu (`odhadSumy.casti`) zrátané iba zapnuté
 * konfigurátory (`odhadZCasti` – ten istý výpočet ako na serveri), porovnanie s rozpočtom klienta a veta o položkách bez
 * ceny zo zapnutých. Plán bez častí ostáva pri všetkých navrhnutých konfigurátoroch a povie to vetou.
 */
function odhadPodlaZapnutych(plan: PlanSprievodcu, zapnute: ReadonlySet<string>) {
  const o = plan.odhadSumy
  if (!o.casti) {
    const veta = o.bezDph ? VETA_ODHADU_VSETKYCH : ''
    return { ...o, porovnanie: plan.porovnanieSRozpoctom, metoda: [o.metoda.trim(), veta].filter(Boolean).join(' ') }
  }
  const casti = o.casti
  const vybrane = MODULY.flatMap((m) => (zapnute.has(m.kod) && casti.moduly[m.kod] ? [casti.moduly[m.kod] as CastOdhadu] : []))
  const odhad = odhadZCasti(vybrane, casti.sadzbaDph, casti.minRozptyl)
  const bezCeny = plan.polozky.reduce((n, p) => n + (zapnute.has(p.modul) ? p.bezCeny : 0), 0)
  return {
    ...odhad,
    porovnanie: porovnanieSRozpoctom(odhad.sDph, plan.rozpocetKlienta),
    metoda: [o.metoda.trim(), vetaBezCeny(bezCeny)].filter(Boolean).join(' '),
  }
}

export function pohladPlanu(plan: PlanSprievodcu, zapnute: ReadonlySet<string>): PohladPlanu {
  const o = odhadPodlaZapnutych(plan, zapnute)
  const maSumu = o.bezDph !== '' && o.bezDph !== null
  const otazky = plan.otazky.map((x) => x.trim()).filter(Boolean)
  const sprava = 'sprava' in plan.stavAi ? plan.stavAi.sprava : null
  return {
    ai: plan.ai,
    bezAi: plan.ai ? null : [`${plan.oznacenie}.`, sprava].filter(Boolean).join(' '),
    moduly: [...plan.moduly].sort((a, b) => a.cislo - b.cislo).map((m) => modulPlanu(m, zapnute)),
    dovodVyberu: plan.dovodVyberu.trim() || ZASTUPNE_PLANU.dovodVyberu,
    vymery: plan.vymery
      .filter((v) => v.vyraz === null)
      .map((v) => ({ kod: v.kod, nazov: v.nazov, hodnota: textVymery(v.hodnota), dovod: v.dovod.trim() })),
    odhad: {
      suma: maSumu ? eur(o.bezDph) : `${ZASTUPNE_PLANU.odhadSumy}${NB}€`,
      rozptyl: o.rozptylPercent ? fcislo(o.rozptylPercent, 0, 1) : ZASTUPNE_PLANU.rozptyl,
      popis: [maSumu ? `Bez DPH, s DPH ${eur(o.sDph)}.` : '', o.metoda.trim()].filter(Boolean).join(' '),
    },
    rozpocetKlienta: plan.rozpocetKlienta === null ? '—' : eur(plan.rozpocetKlienta),
    porovnanie: o.porovnanie ? POROVNANIE[o.porovnanie] : null,
    kroky: plan.kroky.map((x) => x.trim()).filter(Boolean),
    otazky: otazky.length > 0 ? otazky : [1, 2, 3].map(ZASTUPNE_PLANU.otazka),
    upozornenia: plan.upozornenia.map((x) => x.trim()).filter(Boolean),
  }
}
