/**
 * Nástroje AI nad miestnosťami a prácami dynamického konfigurátora (iba server; kolo k10 miestnosti, kolo k11 práce –
 * docs/AGENT.md §10). Obidva iba navrhujú: skladajú operácie, overia ich na pracovnom stave behu a vrátia modelu, čo
 * pribudlo. Peniaze ani množstvá nepočítajú – riadky volieb zosúladí `operacieKonfiguratora` (generátor) a rozdiel
 * návrhu spočíta engine, takže návrh prejde strážcom generovaných riadkov pri uložení.
 *
 * `navrhni_prace` skladá nové voľby iba prechodmi z `lib/konfigurator/dynamicky/akcie.ts` (cez `pridajPrace`) – to
 * isté, čo klik v rozhraní: zapne dlaždicu, pridá výskyt, nastaví jeho voľby a miestnosti. Existujúce výskyty nemení,
 * vlastné voľby ani vlastné práce nezakladá; neznáma dlaždica, voľba či miestnosť je chyba pre model (nehádá sa).
 */
import { z } from '@/lib/zod'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { norm, parseNum } from '@/lib/kalkulacia/format'
import { generujModul, kodyVoVolbach, modulyNaCitanie, modulyVazieb, najdiDlazdicu, obsahDefinicie, zdrojeDefinicie, zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, SablonaMiestnosti, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModulu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { ChybaPrace, popisVyskytu, pridajPrace, type MiestnostiPrace, type VstupPrace, type ZmenaPoctu } from '@/lib/konfigurator/dynamicky/prace'
import { ChybaZosuladenia, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, naPresnost } from '@/lib/operacie'

import type { KontextBehu } from './beh'
import { ChybaNastroja, type NastrojAi } from './nastroje'

/** Dynamický konfigurátor zákazky pre nástroj prác: definícia (pripnutá revízia, inak aktívna), jej id a ceny cenníka. */
export type DynamickyKonfigurator = {
  kod: string
  nazov: string
  definiciaId: Uuid
  definicia: DefiniciaKonfiguratora
  /** aktuálne ceny položiek cenníka definície – snímka cien nových volieb (ako `cenyDefinicie` obrazovky) */
  ceny: Readonly<Record<Uuid, SnimkaCeny>>
}

/** Podklady prác a miestností pre beh (route handler ich načíta z DB – `podkladyPracDb`). */
export type PodkladyPrac = {
  /** revízie definícií zákazky (pripnuté aj aktívne) – zosúladenie riadkov */
  definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>>
  /** dynamické konfigurátory, v ktorých smie AI navrhovať práce (kód → podklady) */
  dynamicke: Readonly<Record<string, DynamickyKonfigurator>>
  /** šablóny miestností zo Správy – značky a dvere / okná novej miestnosti s rovnakým názvom */
  sablonyMiestnosti: readonly SablonaMiestnosti[]
}

/** Kód novej miestnosti: prvý voľný `m1`, `m2` … (ako editor miestností; `obsadene` aj s kódmi vo voľbách – §4.3). */
function dalsiKod(obsadene: ReadonlySet<string>): string {
  let i = 1
  while (obsadene.has(`m${i}`)) i++
  return `m${i}`
}

/** Šablóna miestnosti pre nový názov: rovnaký názov, aj s poradovým číslom („Kúpeľňa 2“ → Kúpeľňa). */
export function sablonaPreNazov(nazov: string, sablony: readonly SablonaMiestnosti[]): SablonaMiestnosti | null {
  const n = norm(nazov.trim()).replace(/\s+/g, ' ')
  const bezCisla = n.replace(/\s+\d+$/, '')
  return sablony.find((s) => norm(s.nazov.trim()) === n) ?? sablony.find((s) => norm(s.nazov.trim()) === bezCisla) ?? null
}

const rozmer = z.union([z.string().max(20), z.number()]).describe('Rozmer v metroch, číslo s desatinnou bodkou, napr. „2.5“.')

/**
 * Nový nástroj agenta: miestnosti zákazky (krok Výmery). Pridá miestnosti s rozmermi; dvere, okná a značky (mokrá,
 * kúpeľňa …) dostane nová miestnosť zo šablóny miestností s rovnakým názvom (ako čip šablóny v editore), inak jedny
 * dvere a bez značiek. Riadky dynamických konfigurátorov s voľbami sa zosúladia (`operacieKonfiguratora`).
 */
export const navrhniMiestnosti: NastrojAi = {
  nazov: 'navrhni_miestnosti',
  popis:
    'Navrhne nové miestnosti zákazky (názov, dĺžka a šírka v m, voliteľne svetlá výška, počet dverí a okien). Plochy podláh, stien a stropov z nich vypočíta engine. Existujúce miestnosti nemení. Vráti miestnosti zákazky s kódmi (kód použi v navrhni_prace).',
  schema: z.strictObject({
    miestnosti: z
      .array(
        z.strictObject({
          nazov: z.string().min(1).max(200).describe('Názov miestnosti, napr. „Obývačka“, „Kúpeľňa 2“.'),
          dlzka: rozmer,
          sirka: rozmer,
          vyska: rozmer.optional(),
          dvere: z.number().int().min(0).max(20).optional(),
          okna: z.number().int().min(0).max(20).optional(),
        }),
      )
      .min(1)
      .max(30),
    dovod: z.string().max(300).describe('Prečo (krátko, pre rozpočtára).'),
  }) as unknown as NastrojAi['schema'],
  stav: 'Pripravujem miestnosti…',
  async spusti(vstup, k: KontextBehu) {
    const v = vstup as { miestnosti: { nazov: string; dlzka: string | number; sirka: string | number; vyska?: string | number; dvere?: number; okna?: number }[] }
    const cislo = (x: string | number | undefined, co: string) => {
      if (x === undefined) return null
      const n = parseNum(String(x))
      if (n === null || d(n).lte(0) || d(n).gt(100)) throw new ChybaNastroja(`${co} musí byť kladné číslo v metroch (najviac 100).`)
      return naPresnost(n, 'mnozstvo')
    }
    // kód odobratej miestnosti, na ktorý ešte odkazujú voľby konfigurátorov, nová miestnosť nedostane (§4.3)
    const obsadene = new Set([...k.pracovny.miestnosti.map((m) => m.kod), ...kodyVoVolbach(k.pracovny)])
    const ops: Operacia[] = v.miestnosti.map((m) => {
      const kod = dalsiKod(obsadene)
      obsadene.add(kod)
      const nazov = m.nazov.trim().slice(0, 200)
      const s = sablonaPreNazov(nazov, k.sablonyMiestnosti ?? [])
      return {
        typ: 'miestnost.pridaj',
        miestnost: {
          kod,
          nazov,
          dlzka: cislo(m.dlzka, `Dĺžka „${m.nazov}“`),
          sirka: cislo(m.sirka, `Šírka „${m.nazov}“`),
          vyska: cislo(m.vyska, `Výška „${m.nazov}“`),
          dvere: m.dvere ?? s?.dvere ?? 1,
          okna: m.okna ?? s?.okna ?? 0,
          znacky: s ? [...s.znacky] : [],
        },
      } satisfies Operacia
    })
    let davka: Operacia[] = ops
    if (k.definicie) {
      try {
        davka = operacieKonfiguratora(k.pracovny, k.definicie, { miestnosti: ops }, k.noveId)
      } catch (e) {
        throw new ChybaNastroja(e instanceof Error ? e.message : 'Miestnosti sa nepodarilo prepočítať v konfigurátoroch.')
      }
    }
    const a = aplikujDavku(k.pracovny, davka)
    if (!a.ok) throw new ChybaNastroja(a.chyba.dovod)
    k.pracovny = a.rozpocet
    k.operacie.push(...davka)
    return {
      miestnosti: k.pracovny.miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov, dlzka: m.dlzka, sirka: m.sirka, znacky: m.znacky })),
      zakazka: { bezDph: vypocitajZakazku(k.pracovny).dph.zaklad },
    }
  },
}

const hodnotaVolby = z.union([z.string().max(120), z.number(), z.boolean()])
const cisloVstupu = (popis: string) => z.union([z.string().max(20), z.number()]).describe(popis)

type VstupNastroja = {
  modul: string
  prace: {
    dlazdica: string
    miestnosti?: string[] | 'vsetky' | 'predvolene'
    volby?: Record<string, string | number | boolean>
    kusy?: string | number
    rozmer?: { dlzka: string | number; vyska?: string | number }
    mnozstvo?: string | number
    sucasti?: Record<string, boolean>
  }[]
  dovod: string
}

const textCisla = (x: string | number) => String(x).trim()

/**
 * Miestnosti z nástroja: pri veci `["navrh"]` = miestnosti návrhu (blok konfigurátora s vecami to modelu povie),
 * pri veci v mriežke `["zvycajne"]` = zvyčajné počty (kolo k15); schéma nástroja sa kvôli tomu nemení – cachovaná
 * predpona ostatných konfigurátorov ostáva bajtovo rovnaká.
 */
function miestnostiNastroja(m: string[] | 'vsetky' | 'predvolene'): MiestnostiPrace {
  const jediny = Array.isArray(m) && m.length === 1 ? norm(String(m[0]).trim()) : null
  return jediny === 'navrh' ? 'navrh' : jediny === 'zvycajne' ? 'zvycajne' : m
}

/** Kam kusy veci pribudli – pre model („Kúpeľňa 1, Inde 1“). */
function pribudloKusov(kusy: readonly { kod: string | null; kusy: string }[], miestnosti: readonly { kod: string; nazov: string }[]): string {
  return kusy.map((x) => `${x.kod === null ? 'Inde' : (miestnosti.find((m) => m.kod === x.kod)?.nazov ?? x.kod)} ${x.kusy}`).join(', ')
}

/** Cieľové počty veci v mriežke – pre model („Kuchyňa 7→8, Spálňa 0→4“, kolo k15). */
function zmenyPoctov(ciel: readonly ZmenaPoctu[], miestnosti: readonly { kod: string; nazov: string }[]): string {
  return ciel.map((x) => `${miestnosti.find((m) => m.kod === x.kod)?.nazov ?? x.kod} ${x.pred}→${x.po}`).join(', ')
}

/**
 * Nástroj prác dynamického konfigurátora (Skladanie dynamického konfigurátora a agent, keď zákazka má zapnutý
 * dynamický konfigurátor): dlaždica, miestnosti, voľby z ponuky a číselné vstupy dlaždice → jedna dávka volieb
 * so zosúladenými riadkami.
 */
export const navrhniPrace: NastrojAi = {
  nazov: 'navrhni_prace',
  popis:
    'Navrhne práce v dynamickom konfigurátore (dlaždice zo zoznamu <konfiguratory_prac>): zapne dlaždicu alebo pridá jej ďalší výskyt a nastaví iba to, čo rozpočtár povedal – miestnosti (kódy alebo názvy miestností zákazky, „vsetky“, alebo „predvolene“ = ako po kliku na dlaždicu), voľby parametrov (id voľby z ponuky), kusy, rozmer, vlastné množstvo, súčasti. Existujúce práce nemení. Neznámu dlaždicu, voľbu ani miestnosť odmietne s tým, čo je na výber. Množstvá a ceny spočíta aplikácia.',
  schema: z.strictObject({
    modul: z.string().min(1).max(80).describe('Kód dynamického konfigurátora, napr. „stavba-praca“.'),
    prace: z
      .array(
        z.strictObject({
          dlazdica: z.string().min(1).max(80).describe('Id dlaždice zo zoznamu prác.'),
          miestnosti: z
            .union([z.array(z.string().min(1).max(200)).min(1).max(60), z.enum(['vsetky', 'predvolene'])])
            .optional()
            .describe('Kódy alebo názvy miestností zákazky; „vsetky“ = všetky miestnosti; „predvolene“ alebo vynechané = ako po kliku (pri ďalšom výskyte dlaždice treba miestnosti zadať).'),
          volby: z.record(z.string().min(1).max(80), hodnotaVolby).optional().describe('Parameter → id voľby z ponuky (prepínač true/false, číslo, text). Iba voľby, ktoré rozpočtár povedal.'),
          kusy: cisloVstupu('Počet kusov (dlaždica na kusy).').optional(),
          rozmer: z.strictObject({ dlzka: cisloVstupu('Dĺžka v m.'), vyska: cisloVstupu('Výška v m.').optional() }).optional().describe('Dĺžka × výška (dlaždica s rozmerom, napr. priečka).'),
          mnozstvo: cisloVstupu('Vlastné množstvo v MJ dlaždice (namiesto miestností).').optional(),
          sucasti: z.record(z.string().min(1).max(80), z.boolean()).optional().describe('Súčasť → zapnutá (napr. sokel z dlažby).'),
        }),
      )
      .min(1)
      .max(30),
    dovod: z.string().max(300).describe('Prečo (krátko, pre rozpočtára).'),
  }) as unknown as NastrojAi['schema'],
  stav: 'Pripravujem práce…',
  async spusti(vstup, k: KontextBehu) {
    const v = vstup as VstupNastroja
    const dyn = k.dynamicke?.[v.modul]
    if (!dyn) {
      const kody = Object.keys(k.dynamicke ?? {})
      throw new ChybaNastroja(`Konfigurátor „${v.modul}“ nemá dlaždice prác${kody.length > 0 ? ` (dlaždice má ${kody.join(', ')})` : ''} – položky do neho navrhni nástrojom navrhni_polozky.`)
    }
    const m = k.pracovny.moduly.find((x) => x.kod === v.modul)
    if (!m) throw new ChybaNastroja(`Konfigurátor „${v.modul}“ v zákazke nie je.`)
    const konfig = konfigModulu(m, dyn.definiciaId)
    if (konfig.definiciaId !== dyn.definiciaId) throw new ChybaNastroja('Zákazka má inú podobu konfigurátora – práce navrhni v jej konfigurátore.')
    // kolo k17: stav zdrojov plôch práce (09 ← 01), konfigurátorov, ktoré definícia číta (prepojenie), a obsah zákazky
    // (väzby) – ako kontext obrazovky; definícia bez nich dostane ten istý kontext ako doteraz
    const vsetkyDef = { ...(k.definicie ?? {}), [dyn.definiciaId]: dyn.definicia }
    const zdroje = zdrojeDefinicie(dyn.definicia).length > 0 ? zdrojeGenerovania(k.pracovny, vsetkyDef, dyn.definicia) : undefined
    const naCitanie = modulyNaCitanie(dyn.definicia)
    const ine = naCitanie.length > 0 ? zdrojeGenerovania(k.pracovny, vsetkyDef, dyn.definicia, naCitanie) : undefined
    const obsah = modulyVazieb(dyn.definicia).length > 0 ? obsahDefinicie(k.pracovny, dyn.definicia) : undefined
    const kontext: KontextAkcie = { definicia: dyn.definicia, miestnosti: k.pracovny.miestnosti, vypocet: k.pracovny.vypocetMiestnosti, noveId: k.noveId, ...(zdroje ? { zdroje } : {}), ...(ine ? { ine } : {}), ...(obsah ? { obsah } : {}) }
    const prace: VstupPrace[] = v.prace.map((p) => ({
      dlazdica: p.dlazdica,
      ...(p.miestnosti !== undefined ? { miestnosti: miestnostiNastroja(p.miestnosti) } : {}),
      ...(p.volby ? { volby: p.volby } : {}),
      ...(p.kusy !== undefined ? { kusy: textCisla(p.kusy) } : {}),
      ...(p.rozmer ? { rozmer: { dlzka: textCisla(p.rozmer.dlzka), ...(p.rozmer.vyska !== undefined ? { vyska: textCisla(p.rozmer.vyska) } : {}) } } : {}),
      ...(p.mnozstvo !== undefined ? { mnozstvo: textCisla(p.mnozstvo) } : {}),
      ...(p.sucasti ? { sucasti: p.sucasti } : {}),
    }))
    let vysledok: ReturnType<typeof pridajPrace>
    try {
      vysledok = pridajPrace(kontext, konfig, prace)
    } catch (e) {
      if (e instanceof ChybaPrace) throw new ChybaNastroja(e.message)
      throw e
    }
    const definicie = { ...(k.definicie ?? {}), [dyn.definiciaId]: dyn.definicia }
    // poradie: najprv zapnutie modulu, potom zosúladenie nad zapnutým stavom – závislé konfigurátory (materiál z prác,
    // docs/KONFIGURATOR-MATERIAL.md §4.3) by inak videli práce vypnutého modulu ako zaniknuté a riadky by nesedeli
    const zapnut: Operacia[] = m.zapnuty ? [] : [{ typ: 'modul.uprav', modul: v.modul, zmeny: { zapnuty: true } }]
    const zapnuty = aplikujDavku(k.pracovny, zapnut)
    if (!zapnuty.ok) throw new ChybaNastroja(zapnuty.chyba.dovod)
    let davka: Operacia[]
    try {
      davka = operacieKonfiguratora(zapnuty.rozpocet, definicie, { modul: v.modul, konfig: vysledok.konfig }, k.noveId, { ceny: dyn.ceny })
    } catch (e) {
      if (e instanceof ChybaZosuladenia) throw new ChybaNastroja('Práce sa nepodarilo zosúladiť s konfigurátorom.')
      throw e
    }
    const pred = vypocitajZakazku(k.pracovny).moduly[v.modul]?.predaj.zaokruhlene ?? '0.00'
    const a = aplikujDavku(k.pracovny, [...zapnut, ...davka])
    if (!a.ok) throw new ChybaNastroja(a.chyba.dovod)
    k.pracovny = a.rozpocet
    k.operacie.push(...zapnut, ...davka)
    k.definicie = definicie
    // voľby tak, ako ich návrh uloží – so snímkou cien nových volieb (bez nej by každá nová práca vyšla „bez ceny“)
    const ulozeny = a.rozpocet.moduly.find((x) => x.kod === v.modul)?.konfig ?? vysledok.konfig
    // poradca dostane iba definície bez skupín materiálu (02 do `dynamicke` nepatrí – integrácia) – zdroje netreba
    const gen = generujModul({ definicia: dyn.definicia, konfig: ulozeny, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, zdroje: zdroje ? zdrojeGenerovania(a.rozpocet, definicie, dyn.definicia) : {} })
    const vysledokPo = vypocitajZakazku(a.rozpocet)
    const po = vysledokPo.moduly[v.modul]?.predaj.zaokruhlene ?? '0.00'
    // „bez ceny“ pri dlaždici bez hlavného riadku (vec) podľa jej riadkov z enginu – cena hlavného riadku tam nie je;
    // pri zlúčených riadkoch (04, kolo k15) je kľúč výskytu kľúčom časti – riadok zákazky má kľúč zlúčeného riadku
    const polozky = new Map((a.rozpocet.moduly.find((x) => x.kod === v.modul)?.polozky ?? []).flatMap((x) => (x.konfigKluc === null ? [] : [[x.konfigKluc, x.id] as const])))
    const zluceny = new Map(gen.riadky.flatMap((x) => (x.zlozenie ?? []).map((c) => [c.kluc, x.konfigKluc] as const)))
    const riadokBezCeny = (kluc: string) => vysledokPo.moduly[v.modul]?.polozky[polozky.get(zluceny.get(kluc) ?? kluc) ?? '']?.bezCeny === true
    return {
      pridane: vysledok.pridane.map((p) => {
        const r = gen.vyskyty[p.vyskyt]
        const vyskyt = ulozeny.dlazdice[p.dlazdica]?.vyskyty.find((x) => x.id === p.vyskyt)
        const dlazdica = najdiDlazdicu(dyn.definicia, p.dlazdica)
        const bezHlavneho = dlazdica?.bezHlavnehoRiadku === true
        // dlaždicu s hlavnou súčasťou (05 – podložka, lišty) nesie riadok tej súčasti: model dostane jej množstvo
        // („4 bal“, „20 ks“), nie hlavné množstvo výskytu (m² podláh, obvod) – inak by ho vo vysvetlení opakoval
        const hlavna = dlazdica?.sucasti.find((s) => s.hlavna === true)
        const riadokHlavnej = hlavna ? r?.sucasti.find((s) => s.id === hlavna.id) : undefined
        const mnozstvo = riadokHlavnej ? { hodnota: riadokHlavnej.mnozstvo, mj: riadokHlavnej.mj } : r ? { hodnota: r.mnozstvo, mj: r.mj } : null
        const bezCeny = bezHlavneho ? (r?.riadky ?? []).some(riadokBezCeny) : r?.cena.zdroj === 'chyba'
        return {
          praca: vyskyt ? popisVyskytu(dyn.definicia, ulozeny, p.dlazdica, vyskyt, a.rozpocet.miestnosti) : p.nazov,
          krok: p.krok,
          ...(mnozstvo ? { mnozstvo: `${mnozstvo.hodnota} ${mnozstvo.mj}` } : {}),
          ...(p.kusy ? { pribudlo: pribudloKusov(p.kusy, a.rozpocet.miestnosti), ...(p.novy === false ? { doExistujucej: true } : {}) } : {}),
          // vec v mriežke (kolo k15): cieľové počty v miestnostiach pred → po
          ...(p.ciel ? { pocty: zmenyPoctov(p.ciel, a.rozpocet.miestnosti) } : {}),
          ...(mnozstvo && d(mnozstvo.hodnota).isZero() ? { poznamka: 'množstvo je 0 – riadok nevznikne (miestnosti bez rozmerov alebo bez miestností)' } : {}),
          ...(bezCeny ? { bezCeny: true } : {}),
        }
      }),
      ...(vysledok.ponechane.length > 0 ? { ponechanePredvolene: vysledok.ponechane } : {}),
      ...(vysledok.vynechane.length > 0 ? { vynechane: vysledok.vynechane } : {}),
      ...(zapnut.length > 0 ? { poznamka: `Konfigurátor ${dyn.nazov} bol vypnutý – návrh ho zapne.` } : {}),
      konfigurator: { predajPred: pred, predajPo: po },
    }
  },
}
