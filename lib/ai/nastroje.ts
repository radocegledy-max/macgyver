/**
 * Nástroje modelu – iba čítanie alebo návrh (nič nezapisujú). Každý má Zod schému vstupu so slovenským popisom
 * (`z.toJSONSchema` → `input_schema`) a čistú funkciu nad enginom a dátami behu.
 *
 * Návrhové nástroje (`navrhni_*`) vracajú operácie z lib/operacie: overia ich `aplikujDavku` na pracovnom stave behu,
 * pridajú do návrhu a modelu vrátia výsledok enginu (stará → nová hodnota). Zapíše sa až po Prijať.
 */
import { z } from '@/lib/zod'

import type { Cislo, Rozpocet } from '@/lib/kalkulacia'
import { parseNum, vypocitajZakazku } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, doplnCenu, naPresnost, novaPolozka, PRAVIDLA_CISEL, upravModul, upravPolozku, upravVymeru } from '@/lib/operacie'
import { d } from '@/lib/kalkulacia/desatinne'
import { ChybaZosuladenia, doplnZavisle } from '@/lib/konfigurator/dynamicky/zosuladenie'

import type { KontextBehu, ZaznamCeny } from './beh'
import { cenaMimoRozsahu, mesiacovSpat, nakupKatalogu, normalizujKod, platnaCena, statistikaHistorie, zdrojZKatalogu } from './ceny'
import { hlaskaGenerovaneho, kontrolaGenerovanych } from './generovane'
import { OBDOBIE_HISTORIE_MESIACOV } from './konfiguracia'
import { kontextModulu, kontextZakazky } from './kontext'
import { navrhCiela } from './prikaz'
import { vyhodnotSuvislosti } from './suvislosti'
import { normalizuj, normalizujMj, podobnost } from './text'

/** Chyba vstupu alebo nesplniteľný návrh – vráti sa modelu ako `is_error` (model sa môže opraviť). */
export class ChybaNastroja extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaNastroja'
  }
}

export type NastrojAi<V = unknown> = {
  nazov: string
  popis: string
  schema: z.ZodType<V>
  /** text pre UI počas behu nástroja */
  stav: string
  spusti(vstup: V, k: KontextBehu): Promise<unknown>
}

function nastroj<S extends z.ZodType>(n: { nazov: string; popis: string; schema: S; stav: string; spusti(vstup: z.output<S>, k: KontextBehu): Promise<unknown> }): NastrojAi {
  return n as unknown as NastrojAi
}

// ---------------------------------------------------------------------------------------------------------------
// Spoločné schémy a pomôcky
// ---------------------------------------------------------------------------------------------------------------

const KODY_MODULOV = MODULY.map((m) => m.kod) as [string, ...string[]]
const kodModulu = z.enum(KODY_MODULOV).describe('Kód konfigurátora (modulu), napr. „stavba-praca“, „dvere“.')
const cislo = (popis: string) => z.union([z.string().max(40), z.number()]).describe(`${popis} Číslo s desatinnou bodkou, napr. „12.5“.`)

/** Známe výmery (ANALYZA R10/R11): názvy na obrazovke (ako vo vzore a v dizajne, Main:973–978) a odvodené výrazy. */
export const VYMERY_ZAKAZKY = [
  { kod: 'steny', nazov: 'Plocha stien', vyraz: null },
  { kod: 'stropy', nazov: 'Plocha stropov', vyraz: null },
  { kod: 'podlaha_laminat', nazov: 'Podlaha – laminát', vyraz: null },
  { kod: 'dlazba', nazov: 'Dlažba 60 × 60', vyraz: null },
  { kod: 'podlahy_spolu', nazov: 'Podlahy spolu', vyraz: 'podlaha_laminat + dlazba' },
  { kod: 'obklad_120x60', nazov: 'Obklad 120 × 60', vyraz: null },
  { kod: 'mozaika', nazov: 'Mozaika 30 × 30', vyraz: null },
  { kod: 'malba_zelena', nazov: 'Maľba zelená', vyraz: null },
  { kod: 'malba_biela', nazov: 'Maľba biela', vyraz: 'steny + stropy - malba_zelena' },
] as const

function cisloZVstupu(x: string | number, druh: keyof typeof PRAVIDLA_CISEL, co: string): Cislo {
  const n = parseNum(String(x))
  if (n === null || d(n).isNeg()) throw new ChybaNastroja(`${co} musí byť nezáporné číslo, napr. „12.5“.`)
  if (d(n).gt(PRAVIDLA_CISEL[druh].max)) throw new ChybaNastroja(`${co} je príliš veľké.`)
  return naPresnost(n, druh)
}

/**
 * Aplikuje operácie na pracovný stav behu a pridá ich do návrhu; chybná dávka → chyba pre model. Úprava, odstránenie
 * ani presun generovaného riadku dynamického konfigurátora sa nenavrhne (mení sa iba voľbou – §5.4).
 *
 * `zavisle`: zmena zapnutia zdrojového konfigurátora (01) prepočíta v tej istej dávke riadky konfigurátorov, ktoré
 * z neho počítajú materiál (02, `doplnZavisle` – docs/KONFIGURATOR-MATERIAL.md §4.3); bez definícií behu (sprievodca
 * novej zákazky) sa nedopĺňa nič. Doplnené riadky sú dôsledok – kontrola generovaných riadkov ide iba na `operacie`.
 */
function pouzi(k: KontextBehu, operacie: Operacia[], { zavisle = false }: { zavisle?: boolean } = {}): Rozpocet {
  if (operacie.length === 0) return k.pracovny
  const generovany = kontrolaGenerovanych(k.pracovny, operacie)
  if (generovany) throw new ChybaNastroja(generovany)
  const davka = zavisle ? sZavislymi(k.pracovny, k, operacie) : operacie
  const v = aplikujDavku(k.pracovny, davka)
  if (!v.ok) throw new ChybaNastroja(v.chyba.dovod)
  k.pracovny = v.rozpocet
  k.operacie.push(...davka)
  return v.rozpocet
}

/** Dávka nad stavom `r` doplnená o zosúladenie závislých konfigurátorov (materiál z prác); bez definícií behu bez zmeny. */
function sZavislymi(r: Rozpocet, k: Pick<KontextBehu, 'definicie' | 'noveId'>, operacie: Operacia[]): Operacia[] {
  if (!k.definicie) return operacie
  try {
    return doplnZavisle(r, k.definicie, operacie, k.noveId)
  } catch (e) {
    if (e instanceof ChybaZosuladenia) throw new ChybaNastroja('Materiál z prác tohto konfigurátora sa nepodarilo prepočítať – zmenu navrhni v konfigurátore.')
    throw e
  }
}

function modul(r: Rozpocet, kod: string) {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m) throw new ChybaNastroja(`Konfigurátor „${kod}“ v zákazke nie je.`)
  return m
}

function suctyModulu(r: Rozpocet, kod: string) {
  const v = vypocitajZakazku(r).moduly[kod]
  return v ? { naklad: v.naklad.zaokruhlene, predaj: v.predaj.zaokruhlene, zisk: v.zisk.zaokruhlene, prirazka: v.prirazka, bezCeny: v.bezCeny } : null
}

/** Súčty zákazky pre model; firma, ktorá nie je platiteľ DPH (kolo k10), má jednu konečnú sumu „spolu“. */
function suctyZakazky(r: Rozpocet, platitelDph: boolean) {
  const v = vypocitajZakazku(r, { platitelDph })
  if (!platitelDph) return { spolu: v.dph.zaklad, zisk: v.zisk.zaokruhlene, zapnutychModulov: v.pocetZapnutych }
  return { bezDph: v.dph.zaklad, sDph: v.dph.sDph, zisk: v.zisk.zaokruhlene, zapnutychModulov: v.pocetZapnutych }
}

function registruj(k: KontextBehu, z: ZaznamCeny, predpona: 'K' | 'H'): string {
  for (const [id, x] of k.zaznamy) if (JSON.stringify(x) === JSON.stringify(z)) return id
  const id = `${predpona}${k.zaznamy.size + 1}`
  k.zaznamy.set(id, z)
  return id
}

function najdiPolozku(k: KontextBehu, id: string) {
  for (const m of k.pracovny.moduly) {
    const p = m.polozky.find((x) => x.id === id)
    if (p) return { m, p }
  }
  throw new ChybaNastroja(`Položka „${id}“ v zákazke nie je.`)
}

// ---------------------------------------------------------------------------------------------------------------
// Nástroje
// ---------------------------------------------------------------------------------------------------------------

const citajZakazku = nastroj({
  nazov: 'citaj_zakazku',
  popis:
    'Prečíta aktuálny stav zákazky (vrátane doteraz navrhnutých zmien): moduly so súčtami, výmery a voliteľne jeden modul s položkami (id, predmet, MJ, množstvo, nákup, režim ceny, predaj podľa enginu, stav). Bez osobných údajov klienta.',
  schema: z.strictObject({ modul: kodModulu.optional().describe('Modul, ktorého položky treba vidieť; vynechané = iba prehľad zákazky.') }),
  stav: 'Čítam zákazku…',
  async spusti({ modul: kod }, k) {
    const vysledok = vypocitajZakazku(k.pracovny, { platitelDph: k.platitelDph })
    return { zakazka: kontextZakazky(k.pracovny, vysledok), ...(kod ? { modul: kontextModulu(k.pracovny, kod, vysledok) } : {}) }
  },
})

const hladajVKatalogu = nastroj({
  nazov: 'hladaj_v_katalogu',
  popis:
    'Vyhľadá položky katalógu podľa textu (bez diakritiky, podľa podobnosti slov) alebo kódu produktu s platnou nákupnou cenou a históriou cien. Každý výsledok s cenou má zdrojId – iba ten sa smie použiť v navrhni_cenu alebo navrhni_polozky, a iba ak je to ten istý výrobok alebo práca (kód produktu, výrobca, rozmer).',
  schema: z.strictObject({
    dotaz: z.string().min(2).max(200).describe('Hľadaný predmet alebo kód produktu, napr. „hydroizolácia sprchy“, „K926230001“.'),
    mj: z.string().max(20).optional().describe('Iba položky s touto MJ, napr. „m2“, „ks“.'),
    modul: kodModulu.optional().describe('Uprednostniť položky tohto modulu.'),
    limit: z.number().int().min(1).max(15).optional().describe('Najviac výsledkov (predvolene 8).'),
  }),
  stav: 'Hľadám v katalógu…',
  async spusti({ dotaz, mj, modul: kod, limit }, k) {
    const katalog = await k.data.katalog()
    const ciel = normalizuj(dotaz)
    const kodDotazu = normalizujKod(dotaz)
    const vysledky = katalog
      .filter((p) => mj === undefined || normalizujMj(p.mj) === normalizujMj(mj))
      .map((p) => ({
        p,
        skore:
          (normalizuj(p.nazov).includes(ciel) ? 0.5 : 0) +
          podobnost(dotaz, p.nazov) +
          (kod && p.modulKod === kod ? 0.05 : 0) +
          (kodDotazu !== null && normalizujKod(p.kod) === kodDotazu ? 1 : 0),
      }))
      .filter((x) => x.skore > 0.15)
      .sort((a, b) => b.skore - a.skore)
      .slice(0, limit ?? 8)
    return {
      vysledky: vysledky.map(({ p }) => {
        const c = platnaCena(p, k.dnes)
        const zdrojId = c ? registruj(k, zdrojZKatalogu(p, c), 'K') : null
        return {
          zdrojId,
          nazov: p.nazov,
          mj: p.mj,
          modul: p.modulKod,
          ...(p.kod ? { kodProduktu: p.kod } : {}),
          ...(p.popis?.trim() ? { popis: p.popis.replace(/\s+/g, ' ').trim().slice(0, 160) } : {}),
          nakupMj: c ? nakupKatalogu(c) : null,
          platnaOd: c?.platnostOd ?? null,
          historiaCien: p.ceny.slice(0, 5).map((x) => ({ platnostOd: x.platnostOd, nakupMj: nakupKatalogu(x), zdroj: x.zdroj })),
        }
      }),
      poznamka: vysledky.length === 0 ? 'Nič sa nenašlo – cenu bez zdroja nenavrhuj.' : undefined,
    }
  },
})

const historiaPodobnychZakaziek = nastroj({
  nazov: 'historia_podobnych_zakaziek',
  popis:
    'História iných zákaziek (bez mien a adries): pri zadanom predmete nákupné ceny rovnakého alebo podobného predmetu s rovnakou MJ za posledných 12 mesiacov (priemer z posledných cien jednotlivých zákaziek, každý so zdrojId); s „zakazky: true“ prehľad podobných zákaziek (plocha, zapnuté moduly, suma bez DPH a na m²).',
  schema: z.strictObject({
    predmet: z.string().min(2).max(200).optional().describe('Predmet položky, ktorej cenu hľadáš.'),
    mj: z.string().max(20).optional().describe('MJ predmetu (ceny sa porovnávajú iba pri rovnakej MJ).'),
    kodProduktu: z.string().max(80).optional().describe('Kód produktu položky – nájde aj záznamy s iným názvom a rovnakým kódom.'),
    zakazky: z.boolean().optional().describe('true = vrátiť prehľad podobných zákaziek (sprievodca).'),
  }),
  stav: 'Prezerám históriu zákaziek…',
  async spusti({ predmet, mj, kodProduktu, zakazky }, k) {
    const out: Record<string, unknown> = {}
    if (predmet) {
      const historia = (await k.data.historiaCien()).filter((h) => mj === undefined || normalizujMj(h.mj) === normalizujMj(mj))
      const od = mesiacovSpat(k.dnes, OBDOBIE_HISTORIE_MESIACOV)
      const kodHladany = normalizujKod(kodProduktu)
      const skupiny = new Map<string, { zaznamy: typeof historia; rovnakyKod: boolean }>()
      for (const h of historia) {
        if (h.kedy < od) continue
        const rovnakyKod = kodHladany !== null && normalizujKod(h.kodProduktu) === kodHladany
        if (!rovnakyKod && normalizuj(h.predmet) !== normalizuj(predmet) && podobnost(predmet, h.predmet) < 0.4) continue
        const kluc = `${normalizuj(h.predmet)}|${normalizujMj(h.mj)}`
        const s = skupiny.get(kluc) ?? { zaznamy: [], rovnakyKod: false }
        skupiny.set(kluc, { zaznamy: [...s.zaznamy, h], rovnakyKod: s.rovnakyKod || rovnakyKod })
      }
      // skupiny s rovnakým kódom produktu prvé, potom podľa podobnosti predmetu
      const skore = (x: { rovnakyKod: boolean; s: { predmet: string } }) => (x.rovnakyKod ? 1 : 0) + podobnost(predmet, x.s.predmet)
      out.ceny = [...skupiny.values()]
        .map(({ zaznamy, rovnakyKod }) => ({ s: statistikaHistorie(zaznamy), rovnakyKod }))
        .filter((x): x is { s: NonNullable<typeof x.s>; rovnakyKod: boolean } => x.s !== null)
        .sort((a, b) => skore(b) - skore(a))
        .slice(0, 8)
        .map(({ s, rovnakyKod }) => ({
          zdrojId: registruj(k, s, 'H'),
          predmet: s.predmet,
          mj: s.mj,
          nakupMj: s.nakupMj,
          popis: s.popis,
          pocetZakaziek: s.pocetZakaziek,
          min: s.min,
          max: s.max,
          ...(rovnakyKod ? { rovnakyKodProduktu: true } : {}),
        }))
      if ((out.ceny as unknown[]).length === 0) out.poznamka = 'V histórii zákaziek sa nič nenašlo – cenu bez zdroja nenavrhuj.'
    }
    if (zakazky) out.zakazky = (await k.data.podobneZakazky()).slice(0, 8)
    if (!predmet && !zakazky) throw new ChybaNastroja('Zadaj predmet alebo zakazky: true.')
    return out
  },
})

const navrhniModuly = nastroj({
  nazov: 'navrhni_moduly',
  popis: 'Navrhne, ktoré konfigurátory majú byť zapnuté (s dôvodom). Vypnutý modul nevstupuje do súčtov zákazky.',
  schema: z.strictObject({
    moduly: z
      .array(z.strictObject({ kod: kodModulu, zapnuty: z.boolean(), dovod: z.string().max(300).describe('Prečo (jedna krátka veta pre rozpočtára: názvy, nie kódy; bez súm v €).') }))
      .min(1)
      .max(18),
  }),
  stav: 'Vyberám konfigurátory…',
  async spusti({ moduly }, k) {
    const pred = suctyZakazky(k.pracovny, k.platitelDph)
    const ops = moduly.flatMap((m) => {
      modul(k.pracovny, m.kod)
      k.plan?.dovodyModulov.set(m.kod, m.dovod)
      return upravModul(k.pracovny, m.kod, { zapnuty: m.zapnuty })
    })
    // vypnutie / zapnutie 01 prepočíta materiál z jeho prác (02) v tej istej dávke – Prijať ju uloží celú
    pouzi(k, ops, { zavisle: true })
    return { zmenene: ops.length, zakazka: { pred, po: suctyZakazky(k.pracovny, k.platitelDph) } }
  },
})

const navrhniVymery = nastroj({
  nazov: 'navrhni_vymery',
  popis:
    'Navrhne hodnoty zadaných výmer zákazky v m² (odhad treba overiť zameraním). Odvodené výmery (podlahy_spolu, malba_biela) a množstvá naviazaných položiek prepočíta engine.',
  schema: z.strictObject({
    vymery: z
      .array(
        z.strictObject({
          kod: z.enum(['steny', 'stropy', 'podlaha_laminat', 'dlazba', 'obklad_120x60', 'mozaika', 'malba_zelena']).describe('Kód zadanej výmery.'),
          hodnota: cislo('Hodnota v m².'),
          dovod: z.string().max(300).describe('Ako si odhad urobil (krátko, pre rozpočtára: názvy, nie kódy; bez súm v €).'),
        }),
      )
      .min(1)
      .max(9),
  }),
  stav: 'Odhadujem výmery…',
  async spusti({ vymery }, k) {
    const ops: Operacia[] = []
    for (const v of vymery) {
      const hodnota = cisloZVstupu(v.hodnota, 'vymera', `Výmera ${v.kod}`)
      k.plan?.dovodyVymer.set(v.kod, v.dovod)
      const existuje = k.pracovny.vymery.find((x) => x.kod === v.kod)
      if (existuje) {
        if (existuje.vyraz !== null) throw new ChybaNastroja(`Výmera „${v.kod}“ je odvodená – počíta ju engine.`)
        ops.push(...upravVymeru(k.pracovny, v.kod, { hodnota }))
      } else {
        const def = VYMERY_ZAKAZKY.find((x) => x.kod === v.kod)!
        ops.push({ typ: 'vymera.pridaj', vymera: { kod: v.kod, nazov: def.nazov, mj: 'm2', hodnota, vyraz: null } })
      }
    }
    const a = aplikujDavku(k.pracovny, ops)
    if (!a.ok) throw new ChybaNastroja(a.chyba.dovod)
    const vys = vypocitajZakazku(a.rozpocet)
    const zaporne = a.rozpocet.vymery.filter((v) => v.vyraz !== null && d(vys.vymery.hodnoty[v.kod] ?? '0').isNeg())
    if (zaporne.length > 0) {
      throw new ChybaNastroja(`Odvodená výmera ${zaporne.map((v) => v.kod).join(', ')} by bola záporná – uprav odhad (napr. malba_zelena ≤ steny + stropy).`)
    }
    pouzi(k, ops)
    return { vymery: k.pracovny.vymery.map((v) => ({ kod: v.kod, hodnota: vys.vymery.hodnoty[v.kod] ?? null, odvodena: v.vyraz !== null })), zakazka: suctyZakazky(k.pracovny, k.platitelDph) }
  },
})

const navrhniPolozky = nastroj({
  nazov: 'navrhni_polozky',
  popis:
    'Navrhne nové položky do modulu (do existujúcej sekcie alebo novej sekcie). Cena sa doplní iba zo zdrojId záznamu katalógu alebo histórie s rovnakou MJ; bez zdroja ostane položka bez ceny. Množstvo je odhad alebo väzba na výmeru.',
  schema: z.strictObject({
    modul: kodModulu,
    sekciaId: z.string().max(100).optional().describe('Id existujúcej sekcie modulu (z citaj_zakazku).'),
    novaSekcia: z.string().min(1).max(200).optional().describe('Názov novej sekcie, ak sa položky nehodia do žiadnej existujúcej.'),
    polozky: z
      .array(
        z.strictObject({
          predmet: z.string().min(2).max(500),
          mj: z.string().max(20).optional().describe('MJ: m2, bm, m, ks, kpl, set, hod, km; vynechané = bez MJ.'),
          mnozstvo: cislo('Odhad množstva v MJ.').optional(),
          vazba: z.string().max(60).optional().describe('Kód výmery, na ktorú sa množstvo naviaže (napr. „steny“).'),
          zdrojId: z.string().max(20).optional().describe('zdrojId ceny z hladaj_v_katalogu / historia_podobnych_zakaziek.'),
        }),
      )
      .min(1)
      .max(40),
    dovod: z.string().max(400).describe('Prečo položky pridávaš.'),
  }),
  stav: 'Pripravujem položky…',
  async spusti(v, k) {
    const m = modul(k.pracovny, v.modul)
    const pred = suctyModulu(k.pracovny, v.modul)
    const ops: Operacia[] = []
    let sekciaId = v.sekciaId
    if (sekciaId !== undefined && !m.sekcie.some((s) => s.id === sekciaId)) throw new ChybaNastroja(`Sekcia „${sekciaId}“ v module ${v.modul} nie je.`)
    if (sekciaId === undefined) {
      const nazov = v.novaSekcia?.trim() || 'Ďalšie položky'
      const existujuca = m.sekcie.find((s) => normalizuj(s.nazov) === normalizuj(nazov))
      if (existujuca) sekciaId = existujuca.id
      else {
        sekciaId = k.noveId()
        ops.push({ typ: 'sekcia.pridaj', modul: v.modul, sekcia: { id: sekciaId, nazov } })
      }
    }
    const nove: { id: string; predmet: string; cena: Cislo | null; zdroj: string | null }[] = []
    for (const p of v.polozky) {
      const mj = (p.mj ?? '').trim()
      let nakupMj: Cislo | null = null
      let popisZdroja: string | null = null
      if (p.zdrojId !== undefined) {
        const z = k.zaznamy.get(p.zdrojId)
        if (!z) throw new ChybaNastroja(`zdrojId „${p.zdrojId}“ nevrátil žiadny nástroj – cenu bez zdroja nenavrhuj.`)
        if (normalizujMj(z.mj) !== normalizujMj(mj)) throw new ChybaNastroja(`Zdroj „${p.zdrojId}“ má MJ „${z.mj}“, položka „${mj}“ – cena sa nedá použiť.`)
        nakupMj = z.nakupMj
        popisZdroja = z.popis
        k.zdroje.push(z)
      }
      if (p.vazba !== undefined && !k.pracovny.vymery.some((x) => x.kod === p.vazba)) {
        throw new ChybaNastroja(`Výmera „${p.vazba}“ v zákazke nie je – najprv ju navrhni (navrhni_vymery).`)
      }
      const id = k.noveId()
      ops.push({
        typ: 'polozka.pridaj',
        modul: v.modul,
        sekciaId,
        polozka: novaPolozka(id, {
          predmet: p.predmet.trim(),
          mj,
          mnozstvo: p.mnozstvo === undefined ? null : cisloZVstupu(p.mnozstvo, 'mnozstvo', `Množstvo „${p.predmet}“`),
          vazba: p.vazba ?? null,
          nakupMj,
        }),
      })
      nove.push({ id, predmet: p.predmet, cena: nakupMj, zdroj: popisZdroja })
    }
    pouzi(k, ops)
    return { polozky: nove, modul: { pred, po: suctyModulu(k.pracovny, v.modul) } }
  },
})

const navrhniCenu = nastroj({
  nazov: 'navrhni_cenu',
  popis:
    'Navrhne nákupnú cenu / MJ položke bez ceny zo záznamu, ktorý vrátil hladaj_v_katalogu alebo historia_podobnych_zakaziek (zdrojId). Cenu nezadávaš – vezme sa zo záznamu. MJ záznamu musí sedieť s MJ položky. Položke so „zKonfiguratora“ cenu nenavrhuj – určuje ju voľba v konfigurátore.',
  schema: z.strictObject({
    polozkaId: z.string().max(100).describe('Id položky bez ceny.'),
    zdrojId: z.string().max(20).describe('zdrojId záznamu s cenou.'),
  }),
  stav: 'Navrhujem cenu…',
  async spusti({ polozkaId, zdrojId }, k) {
    const z = k.zaznamy.get(zdrojId)
    if (!z) throw new ChybaNastroja(`zdrojId „${zdrojId}“ nevrátil žiadny nástroj v tomto rozhovore – cenu bez zdroja nenavrhuj.`)
    const { m, p } = najdiPolozku(k, polozkaId)
    // riadok z volieb dynamického konfigurátora: cenu určuje voľba (pole Cena v konfigurátore), nie návrh
    if (p.konfigKluc !== null) throw new ChybaNastroja(hlaskaGenerovaneho(m.poradie))
    if (p.nakupMj !== null) throw new ChybaNastroja(`Položka „${p.predmet}“ už nákupnú cenu má.`)
    if (p.rezim === 'list') throw new ChybaNastroja(`Položka „${p.predmet}“ je v režime cenník − rabat – nákup sa počíta z cenníka.`)
    const mjPolozky = normalizujMj(p.mj)
    if (mjPolozky !== '' && mjPolozky !== normalizujMj(z.mj)) {
      throw new ChybaNastroja(`MJ nesedí: položka „${p.mj}“, záznam „${z.mj}“ – cena sa nedá použiť.`)
    }
    if (mjPolozky === '' && normalizujMj(z.mj) !== '' && (p.mnozstvo !== null || (p.vazba !== null && !p.vazbaPrerusena))) {
      throw new ChybaNastroja(
        `Položka „${p.predmet}“ nemá MJ, ale má množstvo – nie je isté, v akej jednotke je, cenu za „${z.mj}“ nepoužiješ. MJ doplní rozpočtár.`,
      )
    }
    const pred = suctyModulu(k.pracovny, m.kod)
    const ops = mjPolozky === '' ? upravPolozku(k.pracovny, m.kod, p.id, { mj: z.mj, nakupMj: naPresnost(z.nakupMj, 'cena') }) : doplnCenu(k.pracovny, m.kod, p.id, z.nakupMj)
    pouzi(k, ops)
    k.zdroje.push(z)
    k.navrhnuteCeny.set(p.id, zdrojId)
    const po = vypocitajZakazku(k.pracovny).moduly[m.kod]?.polozky[p.id]
    return { polozka: p.predmet, nakupMj: z.nakupMj, predajMj: po?.predajMj ?? null, predajRiadku: po?.predaj ?? null, zdroj: z.popis, modul: { pred, po: suctyModulu(k.pracovny, m.kod) } }
  },
})

const navrhniZmenuPrirazky = nastroj({
  nazov: 'navrhni_zmenu_prirazky',
  popis:
    'Navrhne prirážku modulu: priamo (ciel „prirazka“ v percentách) alebo spätným výpočtom enginu pre cieľový predaj či zisk modulu v € bez DPH. Zmena „plus“ / „minus“ = o hodnotu viac / menej než teraz.',
  schema: z.strictObject({
    modul: kodModulu,
    ciel: z.enum(['predaj', 'zisk', 'prirazka']),
    hodnota: cislo('Cieľová hodnota (€ pri predaji a zisku, percentá pri prirážke).'),
    zmena: z.enum(['na', 'plus', 'minus']).optional().describe('„na“ = nastaviť (predvolene), „plus“ / „minus“ = o hodnotu.'),
  }),
  stav: 'Počítam prirážku…',
  async spusti(v, k) {
    const n = parseNum(String(v.hodnota))
    if (n === null) throw new ChybaNastroja('Hodnota musí byť číslo.')
    const r = navrhCiela(k.pracovny, v.modul, { druh: v.ciel, hodnota: n, zmena: v.zmena ?? 'na' }, { minimalnaPrirazka: k.minimalnaPrirazka })
    if (!r.ok) throw new ChybaNastroja(r.sprava)
    pouzi(k, r.navrh.operacie)
    k.zdroje.push({ typ: 'engine', popis: 'výpočtový engine' })
    k.odovodneniaEnginu.push(r.odovodnenie)
    return { riadky: r.riadky, odovodnenie: r.odovodnenie }
  },
})

const skontrolujModul = nastroj({
  nazov: 'skontroluj_modul',
  popis: 'Kontrola modulu: upozornenia enginu (bez ceny, bez množstva, prirážka pod minimom, splátky), pravidlá súvislostí a ceny mimo rozsahu katalógu a histórie.',
  schema: z.strictObject({ modul: kodModulu }),
  stav: 'Kontrolujem modul…',
  async spusti({ modul: kod }, k) {
    modul(k.pracovny, kod)
    const vz = vypocitajZakazku(k.pracovny, { minimalnaPrirazka: k.minimalnaPrirazka })
    const v = vz.moduly[kod]!
    const [katalog, historia] = await Promise.all([k.data.katalog(), k.data.historiaCien()])
    const m = modul(k.pracovny, kod)
    return {
      upozornenia: v.upozornenia.map((u) => u.sprava),
      suvislosti: vyhodnotSuvislosti(k.pracovny, kod, { noveId: k.noveId, vysledok: v, vysledokZakazky: vz }).map((s) => ({ text: s.text, stav: s.stav, poznamka: s.poznamka })),
      cenyMimoRozsahu: m.polozky
        .filter((p) => p.nakupMj !== null)
        .map((p) => cenaMimoRozsahu({ id: p.id, predmet: p.predmet, mj: p.mj, nakupMj: p.nakupMj as Cislo }, katalog, historia, k.dnes))
        .filter((x) => x !== null)
        .map((x) => x.sprava),
    }
  },
})

const prepocitajScenar = nastroj({
  nazov: 'prepocitaj_scenar',
  popis: 'Engine prepočíta scenár „čo ak“ (nič neuloží ani nenavrhne): zmena prirážky modulu, výmery alebo zapnutia modulu. Vráti súčty zákazky a dotknutých modulov pred a po.',
  schema: z.strictObject({
    zmeny: z
      .array(
        z.discriminatedUnion('typ', [
          z.strictObject({ typ: z.literal('prirazka'), modul: kodModulu, percent: cislo('Prirážka v percentách.') }),
          z.strictObject({ typ: z.literal('vymera'), kod: z.string().max(60), hodnota: cislo('Hodnota výmery v m².') }),
          z.strictObject({ typ: z.literal('zapnuty'), modul: kodModulu, zapnuty: z.boolean() }),
        ]),
      )
      .min(1)
      .max(30),
  }),
  stav: 'Prepočítavam scenár…',
  async spusti({ zmeny }, k) {
    let r = k.pracovny
    const moduly = new Set<string>()
    for (const z of zmeny) {
      let ops: Operacia[]
      if (z.typ === 'prirazka') {
        ops = upravModul(r, z.modul, { prirazka: naPresnost(d(cisloZVstupu(z.percent, 'prirazka', 'Prirážka')).div(100).toFixed(), 'prirazka') })
        moduly.add(z.modul)
      } else if (z.typ === 'zapnuty') {
        // scenár počíta aj materiál z prác vypnutého / zapnutého konfigurátora (ako návrh navrhni_moduly)
        ops = sZavislymi(r, k, upravModul(r, z.modul, { zapnuty: z.zapnuty }))
        moduly.add(z.modul)
      } else {
        const v = r.vymery.find((x) => x.kod === z.kod)
        if (!v || v.vyraz !== null) throw new ChybaNastroja(`Zadaná výmera „${z.kod}“ v zákazke nie je.`)
        ops = upravVymeru(r, z.kod, { hodnota: cisloZVstupu(z.hodnota, 'vymera', `Výmera ${z.kod}`) })
      }
      const a = aplikujDavku(r, ops)
      if (!a.ok) throw new ChybaNastroja(a.chyba.dovod)
      r = a.rozpocet
    }
    const pred = vypocitajZakazku(k.pracovny)
    const po = vypocitajZakazku(r)
    const zmeneneModuly = po.poradieModulov.filter((kod) => moduly.has(kod) || pred.moduly[kod]?.predaj.presne !== po.moduly[kod]?.predaj.presne)
    return {
      zakazka: { pred: suctyZakazky(k.pracovny, k.platitelDph), po: suctyZakazky(r, k.platitelDph) },
      moduly: zmeneneModuly.map((kod) => ({ kod, predajPred: pred.moduly[kod]?.predaj.zaokruhlene, predajPo: po.moduly[kod]?.predaj.zaokruhlene })),
    }
  },
})

/** Všetky nástroje v pevnom poradí (definícia sa nemení medzi požiadavkami → cache). */
export const NASTROJE: readonly NastrojAi[] = [
  citajZakazku,
  hladajVKatalogu,
  historiaPodobnychZakaziek,
  navrhniModuly,
  navrhniVymery,
  navrhniPolozky,
  navrhniCenu,
  navrhniZmenuPrirazky,
  skontrolujModul,
  prepocitajScenar,
]

/**
 * Názvy všetkých nástrojov modelu (poistka textu `ocista.ts`, kontrola mocku): spoločné + nástroje miestností a prác
 * (`lib/ai/prace.ts` – agent a Skladanie dynamického konfigurátora; tu iba názvy, aby sa súbory navzájom nenačítavali).
 */
export const NAZVY_NASTROJOV = [...NASTROJE.map((n) => n.nazov), 'navrhni_miestnosti', 'navrhni_prace']
