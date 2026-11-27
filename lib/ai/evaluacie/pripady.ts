/**
 * Evaluácie AI (PROMPT bod 6): sprievodca pre 3-izbový byt 68 m² (kompletná rekonštrukcia, stredný štandard),
 * garzónku (iba zariadenie), samostatnú kúpeľňu, kuchyňu a podlahy s maľovaním, príkazy poradcu (Stavba, Batérie a sanita, cieľový zisk vo
 * Vstavanom nábytku) a návrh cien s AI vo Vstavanom nábytku. Očakávané konfigurátory a kontroly vyhodnotí
 * `vyhodnotPlan` / `vyhodnotPrikaz` / `vyhodnotCeny`; skript `corepack pnpm ai:evaluacie` ich spustí proti
 * skutočnému API.
 */
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku, type Operacia } from '@/lib/operacie'

import { prazdnyRozpocet } from '@/lib/data/jadro/zakazky'

import { obsahujeInternyKod, obsahujeNazovNastroja, obsahujeSumu } from '../ocista'
import type { PlanSprievodcu, VstupSprievodcu, VysledokNavrhovCien, VysledokPrikazu } from '../typy'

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
} & (
  | {
      /** časť predmetu pridanej položky (bez diakritiky) */
      ocakavanaPolozka: string
    }
  | {
      /** príkaz, ktorý deterministický rozbor nepozná – AI ho má previesť na cieľ prirážky modulu (engine) */
      ocakavanyCiel: { druh: 'predaj' | 'zisk'; hodnota: string }
    }
)

/** Návrh cien s AI párovaním (moduly 2 – 18): cena iba zo zdroja toho istého výrobku, inak bez ceny. */
export type PripadCien = {
  kod: string
  nazov: string
  modul: string
  /** predmety položiek, ktoré v katalógu a histórii vzoru nemajú ten istý výrobok – nesmú dostať cenu */
  bezZdroja: string[]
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
  {
    kod: 'kuchyna',
    nazov: 'Kuchyňa v byte (nová linka, spotrebiče, obklad za linkou)',
    vstup: { typ: 'byt', rozsah: 'kuchyňa', standard: 'stredný', plocha: '12', vyska: '2.6', izby: 0, kupelne: 0, wc: 0, rozpocet: null, termin: null, poznamka: 'nová kuchynská linka so spotrebičmi, drez ostáva na mieste' },
    ocakavane: {
      zapnute: ['vstavany-nabytok', 'drez-bateria-a-vybavenie-kuchyne', 'elektrospotrebice', 'zdravotechnika', 'elektroinstalacia', 'rezijne-naklady'],
      vypnute: ['podlaha', 'okna', 'dvere', 'kovovyroba', 'calunenie', 'klimatizacie'],
      vymery: [
        { kod: 'dlazba', min: 6, max: 16 },
        { kod: 'obklad_120x60', min: 1, max: 8 },
        { kod: 'podlaha_laminat', min: 0, max: 0 },
      ],
      minOtazok: 3,
    },
  },
  {
    kod: 'podlahy-malovanie',
    nazov: 'Podlahy a maľovanie v 2-izbovom byte',
    vstup: { typ: 'byt', rozsah: 'podlahy a maľovanie', standard: 'stredný', plocha: '55', vyska: '2.6', izby: 2, kupelne: 1, wc: 0, rozpocet: null, termin: null, poznamka: '' },
    ocakavane: {
      zapnute: ['podlaha', 'stavba-praca', 'stavba-material', 'rezijne-naklady'],
      vypnute: ['zdravotechnika', 'elektroinstalacia', 'okna', 'baterie-sanita-obklad-dlazba-radiatory', 'dvere', 'vstavany-nabytok', 'elektrospotrebice', 'klimatizacie'],
      vymery: [
        { kod: 'podlaha_laminat', min: 35, max: 55 },
        { kod: 'steny', min: 80, max: 160 },
        { kod: 'stropy', min: 45, max: 60 },
        { kod: 'obklad_120x60', min: 0, max: 0 },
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
  {
    kod: 'poradca-sanita-hadica',
    nazov: 'Poradca v Batériách a sanite: „pridaj do sprchového kúta sprchovú hadicu s držiakom“',
    modul: 'baterie-sanita-obklad-dlazba-radiatory',
    prikaz: 'pridaj do sprchového kúta sprchovú hadicu s držiakom',
    ocakavanaPolozka: 'hadic',
  },
  {
    kod: 'poradca-nabytok-zisk',
    nazov: 'Poradca vo Vstavanom nábytku: cieľový zisk slovami (nie deterministický príkaz)',
    modul: 'vstavany-nabytok',
    prikaz: 'nastav prirážku vstavaného nábytku tak, aby zisk z neho bol 4 500 eur',
    ocakavanyCiel: { druh: 'zisk', hodnota: '4500.00' },
  },
]

export const PRIPADY_CIEN: PripadCien[] = [
  {
    kod: 'ceny-nabytok',
    nazov: 'Návrh cien s AI vo Vstavanom nábytku: batérie, drezy a koše iného typu než v katalógu',
    modul: 'vstavany-nabytok',
    bezZdroja: [
      'BATÉRIA BLANCO AMBIS',
      'DREZ BLANCO S VANIČKOU VĽAVO ELON 45 S',
      'KOŠOVÝ SYSTÉM BLANCO FLEXON II 45/2',
      'BATÉRIA BLANCO LINUS',
      'DREZ BLANCO S VANIČKOU VĽAVO ZIA 45 S COMPACT',
      'KOŠOVÝ SYSTÉM S KRYTOM FLEXON II 60/2',
    ],
  },
]

/**
 * Agent mimo konfigurátora (účel `agent`, kolo k10): voľný príkaz v zákazke, ktorý nevyriešil skript ani pravidlo.
 * Očakáva sa návrh z nástrojov (miestnosti, zapnutie konfigurátorov, cieľ prirážky) s rozdielom z enginu.
 */
export type PripadAgenta = {
  kod: string
  nazov: string
  obrazovka: string
  prikaz: string
  ocakavane: {
    /** časť názvu pridanej miestnosti (bez diakritiky) */
    miestnost?: string
    /** konfigurátory, ktoré návrh zapne */
    zapnute?: string[]
    /** cieľ prirážky konfigurátora – po prijatí presne táto hodnota (engine) */
    ciel?: { modul: string; druh: 'predaj' | 'zisk'; hodnota: string }
  }
}

/**
 * Príprava zákazky pred príkazom agenta (operácie, ktoré skript evaluácií uloží ako bežnú dávku): konfigurátory,
 * ktoré má návrh zapnúť, sa najprv vypnú – zákazka zo vzoru má zapnutých všetkých 18 a model by správne odpovedal,
 * že zapnuté už sú (kontrola „zapne …“ by potom nemala čo overiť).
 */
export function pripravaAgenta(p: PripadAgenta, r: Rozpocet): Operacia[] {
  return (p.ocakavane.zapnute ?? []).flatMap((kod): Operacia[] => (r.moduly.find((m) => m.kod === kod)?.zapnuty ? [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: false } }] : []))
}

export const PRIPADY_AGENTA: PripadAgenta[] = [
  {
    kod: 'agent-kupelna',
    nazov: 'Agent vo Výmerach: „pribudne druhá kúpeľňa 2 × 2,5 m, pridaj ju a zapni čalúnenie“ (čalúnenie pred príkazom vypnuté)',
    obrazovka: 'vymery',
    prikaz: 'pribudne druhá kúpeľňa 2 × 2,5 m, pridaj ju a zapni aj čalúnenie',
    ocakavane: { miestnost: 'kupel', zapnute: ['calunenie'] },
  },
  {
    kod: 'agent-ciel-nabytok',
    nazov: 'Agent na Ponuke: cieľový zisk konfigurátora slovami',
    obrazovka: 'ponuka',
    prikaz: 'na vstavanom nábytku chcem zarobiť presne 4 000 eur, uprav tomu prirážku',
    ocakavane: { ciel: { modul: 'vstavany-nabytok', druh: 'zisk', hodnota: '4000.00' } },
  },
]

export type Kontrola = { nazov: string; ok: boolean; detail: string }

const n = (x: string | null | undefined) => (x === null || x === undefined ? NaN : Number(x))

/**
 * Kontroly textu pre rozpočtára (prompty.ts, pravidlá 2 a 3): bez názvov nástrojov a interných kódov (tie by
 * zachytila aj serverová poistka `ocista.ts`) a bez peňažných súm (tie poistka nemení – overuje sa prompt).
 */
export function kontrolyTextu(texty: readonly string[]): Kontrola[] {
  // f iba s textom – filter by inak podal index ako druhý argument (obsahujeInternyKod ho berie ako mapu kódov)
  const ukazka = (f: (t: string) => boolean) => texty.filter((t) => f(t)).map((t) => `„${t.slice(0, 90)}“`).join(' · ')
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

/**
 * Kontroly príkazu poradcu: návrh pridá očakávanú položku do modulu (cena iba so zdrojom), alebo cieľ zisku či predaja
 * prevedie na prirážku modulu, ktorú spočíta engine (po prijatí presne cieľ).
 */
export function vyhodnotPrikaz(p: PripadPoradcu, v: VysledokPrikazu): Kontrola[] {
  if (v.stav !== 'navrh') return [{ nazov: 'návrh vznikol', ok: false, detail: `${v.stav}: ${'sprava' in v ? v.sprava : 'text' in v ? v.text : ''}` }]
  if ('ocakavanyCiel' in p) {
    const m = v.navrh.rozdiel.moduly.find((x) => x.kod === p.modul)
    const po = m ? (p.ocakavanyCiel.druh === 'zisk' ? m.po.zisk : m.po.predaj) : null
    const lenPrirazka = v.navrh.operacie.every((o) => o.typ === 'modul.uprav' && o.modul === p.modul && Object.keys(o.zmeny).every((k) => k === 'prirazka'))
    return [
      { nazov: 'návrh vznikol (AI, nástroje)', ok: v.ai, detail: v.navrh.nazov },
      { nazov: 'mení iba prirážku modulu', ok: v.navrh.operacie.length > 0 && lenPrirazka, detail: v.navrh.operacie.map((o) => o.typ).join(', ') },
      { nazov: `${p.ocakavanyCiel.druh} modulu po prijatí presne ${p.ocakavanyCiel.hodnota} € (engine)`, ok: po === p.ocakavanyCiel.hodnota, detail: `${po ?? '—'}` },
      { nazov: 'zdroj: výpočtový engine', ok: v.navrh.zdroje.some((z) => z.typ === 'engine'), detail: v.navrh.zdroje.map((z) => z.typ).join(', ') },
      ...kontrolyTextu([v.navrh.vysvetlenie]),
    ]
  }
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

/**
 * Kontroly návrhu cien s AI: AI bežala, každá navrhnutá cena má zdroj z katalógu alebo histórie s MJ položky,
 * položky bez toho istého výrobku ostali bez ceny.
 */
export function vyhodnotCeny(p: PripadCien, v: VysledokNavrhovCien): Kontrola[] {
  const navrhy = v.navrhy.filter((n) => n.stav === 'navrh')
  const mj = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace('²', '2').replace(/[.\s]/g, '')
  const bezZdroja = navrhy.filter((n) => !n.zdroj || (n.zdroj.typ !== 'katalog' && n.zdroj.typ !== 'historia'))
  const zlaMj = navrhy.filter((n) => n.zdroj && 'mj' in n.zdroj && mj(n.mj) !== '' && mj(n.zdroj.mj) !== mj(n.mj))
  const nemali = navrhy.filter((n) => p.bezZdroja.includes(n.predmet))
  return [
    { nazov: 'AI párovanie bežalo', ok: v.ai.stav === 'ok', detail: v.ai.stav },
    { nazov: `všetkých ${v.navrhy.length} položiek bez ceny vo výsledku`, ok: v.navrhy.length >= p.bezZdroja.length, detail: `${navrhy.length} s návrhom` },
    { nazov: 'každá cena má zdroj (katalóg / história)', ok: bezZdroja.length === 0, detail: bezZdroja.map((n) => n.predmet).join(', ') },
    { nazov: 'cena iba pri rovnakej MJ', ok: zlaMj.length === 0, detail: zlaMj.map((n) => n.predmet).join(', ') },
    {
      nazov: 'iný výrobok rovnakého druhu nie je zdroj (položky ostali bez ceny)',
      ok: nemali.length === 0,
      detail: nemali.map((n) => `${n.predmet} ← ${n.zdroj && 'nazov' in n.zdroj ? n.zdroj.nazov : n.zdroj && 'predmet' in n.zdroj ? n.zdroj.predmet : '?'}`).join('; '),
    },
  ]
}

/** Kontroly príkazu agenta: návrh z nástrojov, očakávané miestnosti / konfigurátory / cieľ (engine), text bez súm a kódov. */
export function vyhodnotAgenta(p: PripadAgenta, v: VysledokPrikazu): Kontrola[] {
  if (v.stav !== 'navrh') return [{ nazov: 'návrh vznikol', ok: false, detail: `${v.stav}: ${'sprava' in v ? v.sprava : 'text' in v ? v.text : ''}` }]
  const bez = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const out: Kontrola[] = [{ nazov: 'návrh vznikol (AI, nástroje)', ok: v.ai, detail: v.navrh.nazov }]
  if (p.ocakavane.miestnost) {
    const m = v.navrh.operacie.filter((o) => o.typ === 'miestnost.pridaj') as { miestnost: { nazov: string; dlzka: string | null; sirka: string | null } }[]
    const zhoda = m.filter((o) => bez(o.miestnost.nazov).includes(p.ocakavane.miestnost as string))
    out.push({ nazov: 'pridá očakávanú miestnosť s rozmermi', ok: zhoda.some((o) => o.miestnost.dlzka !== null && o.miestnost.sirka !== null), detail: m.map((o) => `${o.miestnost.nazov} ${o.miestnost.dlzka} × ${o.miestnost.sirka}`).join(', ') || 'nič' })
  }
  for (const kod of p.ocakavane.zapnute ?? []) {
    const zap = v.navrh.operacie.some((o) => o.typ === 'modul.uprav' && o.modul === kod && o.zmeny.zapnuty === true)
    out.push({ nazov: `zapne ${kod}`, ok: zap, detail: zap ? 'áno' : 'nie' })
  }
  if (p.ocakavane.ciel) {
    const c = p.ocakavane.ciel
    const m = v.navrh.rozdiel.moduly.find((x) => x.kod === c.modul)
    const po = m ? (c.druh === 'zisk' ? m.po.zisk : m.po.predaj) : null
    out.push({ nazov: `${c.druh} ${c.modul} po prijatí presne ${c.hodnota} € (engine)`, ok: po === c.hodnota, detail: `${po ?? '—'}` })
  }
  out.push({ nazov: 'rozdiel počíta engine', ok: v.riadky.length > 0, detail: v.riadky.map((r) => `${r.popis} ${r.pred} → ${r.po}`).join('; ') })
  out.push(...kontrolyTextu([v.navrh.vysvetlenie]))
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Práce z voľného textu v dynamickom konfigurátore (kolo k11)
// ---------------------------------------------------------------------------------------------------------------

/** Očakávaná práca: dlaždica, miestnosti (názvy) a voľby (parameter → id voľby), ktoré musí mať nový výskyt. */
/** Očakávaný výskyt: dlaždica, miestnosti (názvy), voľby; vec v mriežke (kolo k15) aj kusy v miestnostiach (cieľový počet). */
export type OcakavanaPraca = { dlazdica: string; miestnosti: string[]; volby?: Readonly<Record<string, string>>; kusy?: Readonly<Record<string, number>> }

/**
 * Práce z voľného textu (nástroj `navrhni_prace`): skript evaluácií založí prázdnu zákazku so zapnutým 01 a s
 * miestnosťami `miestnosti` (názvy šablón zo Správy – rozmery, dvere, okná a značky zo šablóny; operáciami ako
 * z rozhrania) a pošle príkaz poradcovi v Skladaní 01 (`skladanie`) alebo agentovi vo Výmerach (`vymery`).
 */
export type PripadPrace = {
  kod: string
  nazov: string
  obrazovka: 'skladanie' | 'vymery'
  /** dynamický konfigurátor Skladania (vynechané = 01 Stavba – práca); kolo k14: 03 Zdravotechnika s vecami; k16: 05 s kartami */
  modul?: string
  prikaz: string
  miestnosti: string[]
  ocakavane: {
    /** nové výskyty, ktoré návrh musí mať (iné práce navyše nevadia, ak nič nevymýšľajú) */
    prace?: OcakavanaPraca[]
    /** nová miestnosť s rozmermi (časť názvu bez diakritiky, rozmery v m) */
    novaMiestnost?: { nazov: string; dlzka: string; sirka: string }
    /** nič sa nesmie vymyslieť: návrh nesmie pridať miestnosť ani prácu tejto dlaždice; veta povie, čo chýba */
    nic?: { dlazdice: string[]; vetaSpomenie: string[] }
  }
}

export const PRIPADY_PRACE: PripadPrace[] = [
  {
    kod: 'prace-skladanie',
    nazov: 'Skladanie 01: „vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba“ (práce v pomenovaných miestnostiach s voľbou)',
    obrazovka: 'skladanie',
    prikaz: 'vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba',
    miestnosti: ['Obývačka', 'Spálňa', 'Kúpeľňa'],
    ocakavane: {
      prace: [
        { dlazdica: 'malba', miestnosti: ['Obývačka', 'Spálňa'], volby: { farba: 'biela' } },
        { dlazdica: 'obklad', miestnosti: ['Kúpeľňa'] },
        { dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'] },
      ],
    },
  },
  {
    kod: 'prace-vymery',
    nazov: 'Agent vo Výmerach: „pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu“ (nová miestnosť + práca v nej v jednom návrhu)',
    obrazovka: 'vymery',
    prikaz: 'pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu',
    miestnosti: ['Obývačka', 'Kúpeľňa'],
    ocakavane: { novaMiestnost: { nazov: 'kupel', dlzka: '2', sirka: '2.5' }, prace: [{ dlazdica: 'dlazba', miestnosti: ['*nova*'] }] },
  },
  {
    kod: 'prace-nic',
    nazov: 'Skladanie 01: „v kúpeľni daj dlažbu 100 × 100 a vymaľuj terasu na bielo“ (neexistujúca voľba aj miestnosť – nič sa nevymyslí)',
    obrazovka: 'skladanie',
    prikaz: 'v kúpeľni daj dlažbu 100 × 100 a vymaľuj terasu na bielo',
    miestnosti: ['Obývačka', 'Kúpeľňa'],
    ocakavane: { nic: { dlazdice: ['dlazba', 'malba'], vetaSpomenie: ['100', 'teras'] } },
  },
  {
    kod: 'prace-veci',
    nazov: 'Skladanie 03: „wc a umývadlo do kúpeľne, radiátory do izieb“ (veci po kusoch – miestnosť, návrh do miestností s oknom)',
    obrazovka: 'skladanie',
    modul: 'zdravotechnika',
    prikaz: 'wc a umývadlo do kúpeľne, radiátory do izieb',
    miestnosti: ['Obývačka', 'Spálňa', 'Kúpeľňa', 'WC'],
    ocakavane: {
      prace: [
        { dlazdica: 'wc', miestnosti: ['Kúpeľňa'] },
        { dlazdica: 'umyvadlo', miestnosti: ['Kúpeľňa'] },
        { dlazdica: 'radiator', miestnosti: ['Obývačka', 'Spálňa'] },
      ],
    },
  },
  {
    kod: 'prace-mriezka',
    nazov: 'Skladanie 04: „v kuchyni 8 zásuviek, v spálni 4 a indukčná doska“ (mriežka – cieľový počet v miestnosti)',
    obrazovka: 'skladanie',
    modul: 'elektroinstalacia',
    prikaz: 'v kuchyni 8 zásuviek, v spálni 4 a indukčná doska',
    miestnosti: ['Obývačka', 'Kuchyňa', 'Spálňa'],
    ocakavane: {
      prace: [
        { dlazdica: 'zasuvky', miestnosti: ['Kuchyňa', 'Spálňa'], kusy: { Kuchyňa: 8, Spálňa: 4 } },
        { dlazdica: 'doska', miestnosti: ['Kuchyňa'] },
      ],
    },
  },
  {
    kod: 'prace-karty',
    nazov: 'Skladanie 05: „laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty“ (karty – jedna voľba = jedna podlaha)',
    obrazovka: 'skladanie',
    modul: 'podlaha',
    prikaz: 'laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty',
    miestnosti: ['Obývačka', 'Kuchyňa', 'Spálňa'],
    ocakavane: {
      prace: [
        { dlazdica: 'podlaha', miestnosti: ['Obývačka', 'Spálňa'], volby: { vyrobok: 'laminat' } },
        { dlazdica: 'podlaha', miestnosti: ['Kuchyňa'], volby: { vyrobok: 'vinyl' } },
        { dlazdica: 'podlozka', miestnosti: [] },
        { dlazdica: 'sokel', miestnosti: [] },
        { dlazdica: 'prechod', miestnosti: [] },
      ],
    },
  },
]

const bezDiakritiky = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Nové výskyty návrhu po dlaždiciach (výskyty, ktoré v module pred návrhom neboli) s miestnosťami ako názvami. */
type NovyVyskyt = { modul: string; dlazdica: string; miestnosti: string[]; parametre: Record<string, unknown>; kusy: Record<string, number> }

function noveVyskyty(pred: Rozpocet, operacie: readonly Operacia[]): NovyVyskyt[] {
  const a = aplikujDavku(pred, [...operacie])
  if (!a.ok) return []
  const nazov = (kod: string) => a.rozpocet.miestnosti.find((m) => m.kod === kod)?.nazov ?? kod
  const out: NovyVyskyt[] = []
  for (const o of operacie) {
    if (o.typ !== 'konfig.nastav' || o.konfig === null) continue
    const stary = pred.moduly.find((m) => m.kod === o.modul)?.konfig
    const doteraz = new Set(Object.values(stary?.dlazdice ?? {}).flatMap((s) => s.vyskyty.map((v) => v.id)))
    for (const [dl, s] of Object.entries(o.konfig.dlazdice)) {
      if (!s.zapnuta) continue
      // vec (kolo k14): miestnosti s kusmi (rozmiestnenie) – „Inde“ nemá miestnosť
      // kolo k15: kusy po miestnostiach (názov → počet) – cieľový počet veci v mriežke
      for (const v of s.vyskyty) {
        if (doteraz.has(v.id)) continue
        const kusy = Object.fromEntries(Object.entries(v.rozmiestnenie?.miestnosti ?? {}).map(([kod, n]) => [nazov(kod), Number(n)]))
        out.push({ modul: o.modul, dlazdica: dl, miestnosti: [...v.miestnosti, ...Object.keys(v.rozmiestnenie?.miestnosti ?? {})].map(nazov), parametre: v.parametre, kusy })
      }
    }
  }
  return out
}

/**
 * Kontroly prác z voľného textu: očakávané výskyty (dlaždica, miestnosti, voľby) a nová miestnosť s rozmermi; nič
 * vymyslené (iba voľby a miestnosti, ktoré existujú, žiadne vlastné voľby); pri `nic` žiadna nová miestnosť ani práca
 * tej dlaždice a veta povie, čo chýba; rozdiel z enginu; text bez súm, kódov a id (aj id dlaždíc – `kody`).
 */
export function vyhodnotPrace(p: PripadPrace, v: VysledokPrikazu, pred: Rozpocet, kody: ReadonlyMap<string, string>): Kontrola[] {
  const out: Kontrola[] = []
  const operacie = v.stav === 'navrh' ? v.navrh.operacie : []
  const nove = noveVyskyty(pred, operacie)
  const miestnostiPo = new Set([...pred.miestnosti.map((m) => m.nazov), ...operacie.flatMap((o) => (o.typ === 'miestnost.pridaj' ? [o.miestnost.nazov] : []))])
  const pridaneMiestnosti = operacie.filter((o): o is Extract<Operacia, { typ: 'miestnost.pridaj' }> => o.typ === 'miestnost.pridaj')
  const text = v.stav === 'navrh' ? v.navrh.vysvetlenie : v.stav === 'odpoved' ? v.text : 'sprava' in v ? v.sprava : ''
  if (p.ocakavane.nic) {
    const n = p.ocakavane.nic
    const zakazane = nove.filter((x) => n.dlazdice.includes(x.dlazdica))
    out.push({ nazov: 'nič sa nevymyslelo: žiadna nová miestnosť', ok: pridaneMiestnosti.length === 0, detail: pridaneMiestnosti.map((o) => o.miestnost.nazov).join(', ') })
    out.push({ nazov: `nič sa nevymyslelo: žiadna práca ${n.dlazdice.join(', ')}`, ok: zakazane.length === 0, detail: zakazane.map((x) => `${x.dlazdica} – ${x.miestnosti.join(', ')} ${JSON.stringify(x.parametre)}`).join('; ') })
    const chyba = n.vetaSpomenie.filter((t) => !bezDiakritiky(text).includes(bezDiakritiky(t)))
    out.push({ nazov: `veta povie, čo chýba (${n.vetaSpomenie.join(', ')})`, ok: text.trim() !== '' && chyba.length === 0, detail: text.slice(0, 160) || v.stav })
  } else {
    if (v.stav !== 'navrh') return [{ nazov: 'návrh vznikol', ok: false, detail: `${v.stav}: ${text}` }]
    out.push({ nazov: 'návrh vznikol (AI, nástroje)', ok: v.ai, detail: v.navrh.nazov })
  }
  const nova = p.ocakavane.novaMiestnost
  const novaOp = nova ? pridaneMiestnosti.find((o) => bezDiakritiky(o.miestnost.nazov).includes(nova.nazov)) : undefined
  if (nova) {
    out.push({
      nazov: `pridá miestnosť ${nova.dlzka} × ${nova.sirka} m`,
      ok: novaOp !== undefined && Number(novaOp.miestnost.dlzka) === Number(nova.dlzka) && Number(novaOp.miestnost.sirka) === Number(nova.sirka),
      detail: pridaneMiestnosti.map((o) => `${o.miestnost.nazov} ${o.miestnost.dlzka} × ${o.miestnost.sirka}`).join(', ') || 'nič',
    })
  }
  for (const e of p.ocakavane.prace ?? []) {
    const miestnosti = e.miestnosti.map((m) => (m === '*nova*' ? (novaOp?.miestnost.nazov ?? '(nová)') : m))
    const zhoda = nove.find(
      (x) =>
        x.dlazdica === e.dlazdica &&
        [...x.miestnosti].sort().join('|') === [...miestnosti].sort().join('|') &&
        Object.entries(e.volby ?? {}).every(([k, h]) => x.parametre[k] === h) &&
        Object.entries(e.kusy ?? {}).every(([m, n]) => x.kusy[m] === n),
    )
    const kusy = e.kusy ? ` · ${Object.entries(e.kusy).map(([m, n]) => `${m} ${n}`).join(', ')}` : ''
    const popis = `${e.dlazdica} – ${miestnosti.join(', ')}${e.volby ? ` · ${Object.values(e.volby).join(', ')}` : ''}${kusy}`
    out.push({ nazov: `práca ${popis}`, ok: zhoda !== undefined, detail: nove.filter((x) => x.dlazdica === e.dlazdica).map((x) => `${x.miestnosti.join(', ')} ${JSON.stringify(x.parametre)}${e.kusy ? ` ${JSON.stringify(x.kusy)}` : ''}`).join('; ') || 'nie je' })
  }
  const vlastne = nove.filter((x) => Object.values(x.parametre).some((h) => typeof h === 'string' && h.startsWith('x-')))
  const mimo = nove.filter((x) => x.miestnosti.some((m) => !miestnostiPo.has(m)))
  out.push({ nazov: 'žiadne vlastné voľby ani neexistujúce miestnosti', ok: vlastne.length === 0 && mimo.length === 0, detail: [...vlastne, ...mimo].map((x) => x.dlazdica).join(', ') })
  if (v.stav === 'navrh') out.push({ nazov: 'rozdiel počíta engine', ok: v.riadky.length > 0, detail: v.riadky.map((r) => `${r.popis} ${r.pred} → ${r.po}`).join('; ') })
  const kodyText = text && obsahujeInternyKod(text, kody) ? `„${text.slice(0, 90)}“` : ''
  out.push(...kontrolyTextu([text]).map((k) => (k.nazov === 'text bez interných kódov a id' ? { ...k, ok: k.ok && kodyText === '', detail: [k.detail, kodyText].filter(Boolean).join(' · ') } : k)))
  return out
}
