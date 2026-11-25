/**
 * Zod schéma definície dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §3) a `overDefiniciu` – schéma
 * plus krížové odkazy (§7.2). Používa ju Správa (editor, uloženie), seed aj načítanie revízie z DB. Overenia, ktoré
 * potrebujú databázu (položky cenníka existujú, MJ je v číselníku), robí server zvlášť – zoznamy dá
 * `katalogyDefinicie` a `mjDefinicie`.
 *
 * Zhodu schémy s typom `DefiniciaKonfiguratora` stráži `KontrolaDefinicie` (typecheck).
 */
import { z } from '@/lib/zod'

import type {
  Cena,
  ClenPlochy,
  DefiniciaKonfiguratora,
  Dlazdica,
  Parameter,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloRozsahu,
  Sablona,
  Uuid,
} from '@/lib/kalkulacia/konfigurator/typy'
import {
  farbaSchema,
  idDefinicieSchema,
  kodModuluSchema,
  mapaChyb,
  podmienkaVyskytuSchema,
  uuidSchema,
  volbaCenySchema,
  volbaInfoSchema,
  volbaPriplatkuSchema,
  volbaVyskySchema,
  znackaSchema,
} from '@/lib/operacie'
import { schemaCisla } from '@/lib/operacie/cisla'

// ---------------------------------------------------------------------------------------------------------------
// Schéma
// ---------------------------------------------------------------------------------------------------------------

const text = (max: number) => z.string().max(max, { error: `Text smie mať najviac ${max} znakov.` })
const neprazdny = (max: number) => text(max).refine((x) => /\S/.test(x), { error: 'Text nesmie byť prázdny.' })
const cislo = schemaCisla('mnozstvo', 'Číslo')
const id = idDefinicieSchema
const ikona = z.string().regex(/^[a-zA-Z0-9-]{1,40}$/, { error: 'Ikona musí byť názov ikony.' })

const podmienkaStavuSchema: z.ZodType<PodmienkaStavu> = z.lazy(() =>
  z.union([
    z.strictObject({ dlazdica: id }),
    z.strictObject({ krok: id }),
    z.strictObject({ nie: podmienkaStavuSchema }),
    z.strictObject({ vsetky: z.array(podmienkaStavuSchema).min(1).max(20) }),
    z.strictObject({ niektora: z.array(podmienkaStavuSchema).min(1).max(20) }),
  ]),
)

const vyberMiestnostiSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('vsetky') }),
  z.strictObject({ druh: z.literal('ziadne') }),
  z.strictObject({ druh: z.literal('soZnackou'), znacky: z.array(znackaSchema).min(1).max(20) }),
  z.strictObject({ druh: z.literal('bezZnaciek'), znacky: z.array(znackaSchema).min(1).max(20) }),
  z.strictObject({ druh: z.literal('prvaSoZnackou'), znacka: znackaSchema }),
])

const velicinaSchema = z.enum(['podlaha', 'strop', 'obvod', 'steny', 'obvodBezDveri', 'obkladStien', 'jednaStena'])

const clenSchema = z.strictObject({ id, velicina: velicinaSchema, parameter: id.nullable(), podmienka: podmienkaVyskytuSchema.nullable() })

const zdrojMnozstvaSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('kusy'), predvolene: cislo }),
  z.strictObject({ druh: z.literal('vypinac') }),
  z.strictObject({ druh: z.literal('rozmer'), dlzka: cislo }),
  z.strictObject({ druh: z.literal('rucne'), predvolene: cislo }),
  z.strictObject({
    druh: z.literal('miestnosti'),
    cleny: z.array(clenSchema).max(20),
    predvoleneMiestnosti: vyberMiestnostiSchema,
    odhadPriVlastnom: z.literal('stvorec').nullable(),
  }),
  z.strictObject({ druh: z.literal('odvodene'), velicina: z.literal('obvod'), zDlazdice: id }),
])

const pravidloRozsahuSchema = z.strictObject({
  podla: z.enum(['dlhsiaStrana', 'kratsiaStrana', 'plocha']),
  pasma: z.array(z.strictObject({ do: cislo.nullable(), katalog: uuidSchema.nullable(), popis: text(120) })).min(1).max(20),
})

const vlastnaVolbaDefSchema = z.strictObject({
  druh: z.enum(['nazovCena', 'rozmer', 'percento', 'vyska']),
  text: neprazdny(60),
  znacky: z.array(znackaSchema).max(20),
})

const zakladParametra = { id, nazov: neprazdny(120), podmienka: podmienkaVyskytuSchema.nullable() }

const parameterSchema = z.discriminatedUnion('typ', [
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('cena'),
    volby: z.array(volbaCenySchema).max(50),
    predvolena: id.nullable(),
    pravidlo: pravidloRozsahuSchema.nullable(),
    ukazCenu: z.boolean(),
    vlastna: vlastnaVolbaDefSchema.nullable(),
  }),
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('priplatok'),
    volby: z.array(volbaPriplatkuSchema).max(50),
    predvolena: id.nullable(),
    vlastna: vlastnaVolbaDefSchema.nullable(),
  }),
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('vyska'),
    volby: z.array(volbaVyskySchema).max(50),
    predvolena: id.nullable(),
    vlastna: vlastnaVolbaDefSchema.nullable(),
  }),
  z.strictObject({ ...zakladParametra, typ: z.literal('info'), volby: z.array(volbaInfoSchema).max(50), predvolena: id.nullable() }),
  z.strictObject({ ...zakladParametra, typ: z.literal('prepinac'), kratko: neprazdny(60) }),
  z.strictObject({ ...zakladParametra, typ: z.literal('cislo'), jednotka: text(20), predvolene: cislo, popis: text(200) }),
  z.strictObject({ ...zakladParametra, typ: z.literal('text'), placeholder: text(200) }),
  z.strictObject({ ...zakladParametra, typ: z.literal('farba'), predvolena: farbaSchema }),
])

const cenaSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('katalog'), katalog: uuidSchema }),
  z.strictObject({
    druh: z.literal('podlaParametra'),
    parameter: id,
    volby: z.record(id, uuidSchema),
    pravidlo: pravidloRozsahuSchema.nullable(),
    inak: uuidSchema.nullable(),
  }),
  z.strictObject({ druh: z.literal('ziadna') }),
])

const sablonaSchema = z
  .array(
    z.union([
      text(500),
      z.strictObject({ parameter: id, tvar: z.enum(['nazov', 'male']), predpona: text(50), vynechatNeutralnu: z.boolean() }),
      z.strictObject({ miestnosti: z.literal(true) }),
      z.strictObject({ rozmer: z.literal(true) }),
      z.strictObject({ text: text(200), ak: podmienkaVyskytuSchema }),
    ]),
  )
  .min(1, { error: 'Názov riadku musí mať aspoň jednu časť.' })
  .max(30)

const pravidloSucastiSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('hlavne') }),
  z.strictObject({ druh: z.literal('cleny'), cleny: z.array(id).min(1).max(20) }),
  z.strictObject({ druh: z.literal('miestnosti'), velicina: velicinaSchema }),
  z.strictObject({ druh: z.literal('pocetMiestnosti'), koeficient: cislo }),
  z.strictObject({ druh: z.literal('pevne'), mnozstvo: cislo }),
])

const sucastSchema = z.strictObject({
  id,
  nazov: neprazdny(120),
  nazovRiadku: sablonaSchema,
  mj: text(20).nullable(),
  sekcia: neprazdny(200).nullable(),
  cena: cenaSchema,
  mnozstvo: pravidloSucastiSchema,
  zapnuta: z.boolean(),
  upravitelna: z.boolean(),
})

const odpocetSchema = z.strictObject({
  ak: podmienkaVyskytuSchema.nullable(),
  clen: id,
  odcitaj: z.strictObject({ dlazdica: id, ak: podmienkaVyskytuSchema.nullable(), cleny: z.array(id).min(1).max(20) }),
  popis: text(60),
})

const hodnotaParametraSchema = z.union([text(500), z.boolean()])

const dlazdicaSchema = z.strictObject({
  id,
  nazov: neprazdny(120),
  ikona,
  mj: neprazdny(20),
  sekcia: neprazdny(200).nullable(),
  nazovHlavnej: neprazdny(120),
  mnozstvo: zdrojMnozstvaSchema,
  cena: cenaSchema,
  parametre: z.array(parameterSchema).max(20),
  sucasti: z.array(sucastSchema).max(20),
  nazovRiadku: sablonaSchema,
  opakovanie: z.strictObject({ pridatText: neprazdny(60) }).nullable(),
  skupinaMiestnosti: id.nullable(),
  odpocty: z.array(odpocetSchema).max(20),
  navrhMnozstva: z
    .strictObject({ text: neprazdny(60), velicina: z.enum(['okna', 'dvere', 'miestnostiSoZnackou']), znacka: znackaSchema.nullable() })
    .nullable(),
  novyVyskyt: z.record(id, hodnotaParametraSchema),
  /** skrytá v Správe – nová zákazka ju neponúka (chýba = zobrazená) */
  skryta: z.boolean().optional(),
})

const krokSchema = z.strictObject({
  id,
  nazov: neprazdny(120),
  otazka: neprazdny(200),
  sekcia: neprazdny(200),
  dlazdice: z.array(dlazdicaSchema).max(60),
  detaily: z.strictObject({ nazov: neprazdny(120), podmienka: podmienkaStavuSchema, dlazdice: z.array(dlazdicaSchema).max(60) }).nullable(),
  odporucania: z.array(z.strictObject({ podmienka: podmienkaStavuSchema, text: neprazdny(200), dlazdica: id })).max(20),
  vlastnaPraca: z.boolean(),
})

export const vyskytStartuSchema = z.strictObject({
  dlazdica: id,
  miestnosti: vyberMiestnostiSchema.nullable(),
  parametre: z.record(id, z.union([hodnotaParametraSchema, z.strictObject({ z: z.literal('dlhsiaStranaMiestnosti') })])),
  mnozstvo: z.discriminatedUnion('druh', [z.strictObject({ druh: z.literal('pevne'), hodnota: cislo }), z.strictObject({ druh: z.literal('navrh') })]).nullable(),
})

export const definiciaSchema = z
  .strictObject({
    format: z.literal(1),
    modulKod: kodModuluSchema,
    texty: z.strictObject({ vsetkyMiestnosti: neprazdny(60), vlastneMnozstvo: neprazdny(60), bezMiestnosti: neprazdny(60) }),
    kroky: z.array(krokSchema).max(20),
    rychleStarty: z.array(z.strictObject({ id, nazov: neprazdny(120), ikona, vyskyty: z.array(vyskytStartuSchema).max(100) })).max(20),
  })
  .describe('Definícia dynamického konfigurátora.')

type Rovnake<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Over<T extends true> = T
export type KontrolaDefinicie = [Over<Rovnake<z.infer<typeof definiciaSchema>, DefiniciaKonfiguratora>>]

// ---------------------------------------------------------------------------------------------------------------
// Krížové odkazy
// ---------------------------------------------------------------------------------------------------------------

export type ChybaDefinicie = { cesta: string; sprava: string }

export type VysledokOverenia = { ok: true; definicia: DefiniciaKonfiguratora } | { ok: false; chyby: ChybaDefinicie[] }

/** Všetky dlaždice definície (aj v detailoch) s cestou. */
function dlazdiceSCestou(def: DefiniciaKonfiguratora): { dl: Dlazdica; cesta: string }[] {
  return def.kroky.flatMap((k, ki) => [
    ...k.dlazdice.map((dl, di) => ({ dl, cesta: `kroky.${ki}.dlazdice.${di}` })),
    ...(k.detaily?.dlazdice ?? []).map((dl, di) => ({ dl, cesta: `kroky.${ki}.detaily.dlazdice.${di}` })),
  ])
}

/** Možné hodnoty parametrov pre vyhodnotenie prekrytia podmienok (voľby + vlastná voľba so značkami). */
type Moznost = { id: string; znacky: readonly string[] } | boolean

function moznostiParametra(p: Parameter): Moznost[] {
  if (p.typ === 'prepinac') return [true, false]
  if (!('volby' in p)) return []
  const vlastna = 'vlastna' in p && p.vlastna ? [{ id: '\u0000vlastna', znacky: p.vlastna.znacky }] : []
  return [...p.volby.map((o) => ({ id: o.id, znacky: o.znacky })), ...vlastna]
}

function platiNad(p: PodmienkaVyskytu, hodnoty: ReadonlyMap<string, Moznost>): boolean {
  if ('nie' in p) return !platiNad(p.nie, hodnoty)
  if ('vsetky' in p) return p.vsetky.every((x) => platiNad(x, hodnoty))
  if ('niektora' in p) return p.niektora.some((x) => platiNad(x, hodnoty))
  const h = hodnoty.get(p.parameter)
  if ('zapnuty' in p) return h === p.zapnuty
  if (typeof h !== 'object') return false
  return 'je' in p ? p.je.includes(h.id) : h.znacky.includes(p.znacka)
}

function parametrePodmienky(p: PodmienkaVyskytu | null, out = new Set<string>()): Set<string> {
  if (p === null) return out
  if ('nie' in p) return parametrePodmienky(p.nie, out)
  if ('vsetky' in p || 'niektora' in p) {
    for (const x of 'vsetky' in p ? p.vsetky : p.niektora) parametrePodmienky(x, out)
    return out
  }
  out.add(p.parameter)
  return out
}

/** Môžu obe podmienky platiť naraz pre ten istý výskyt dlaždice? (vyčerpávajúco cez hodnoty dotknutých parametrov) */
export function mozuSaPrekryvat(dl: Dlazdica, a: PodmienkaVyskytu | null, b: PodmienkaVyskytu | null): boolean {
  const ids = [...parametrePodmienky(a, parametrePodmienky(b))]
  const moznosti = ids.map((i) => {
    const p = dl.parametre.find((x) => x.id === i)
    return p ? moznostiParametra(p) : []
  })
  const hodnoty = new Map<string, Moznost>()
  const skus = (i: number): boolean => {
    if (i === ids.length) return (a === null || platiNad(a, hodnoty)) && (b === null || platiNad(b, hodnoty))
    const vsetky = moznosti[i] as Moznost[]
    if (vsetky.length === 0) return skus(i + 1)
    return vsetky.some((m) => {
      hodnoty.set(ids[i] as string, m)
      return skus(i + 1)
    })
  }
  return skus(0)
}

/**
 * Overí definíciu: zod schéma (slovenské hlášky) a krížové odkazy – jedinečné id, existujúce parametre, voľby,
 * členy a dlaždice v podmienkach, odpočtoch, odporúčaniach a rýchlych štartoch, parameter typu výška pri obklade
 * stien a číslo pri jednej stene, pásma vzostupne s posledným „nad“, odpočet bez prekrytia na tej istej dlaždici,
 * odvodené množstvo z dlaždice s miestnosťami, aspoň jeden krok.
 */
export function overDefiniciu(vstup: unknown): VysledokOverenia {
  const v = definiciaSchema.safeParse(vstup, { error: (p) => (p.code === 'invalid_union' ? 'Neplatná podoba hodnoty.' : mapaChyb(p)) })
  if (!v.success) return { ok: false, chyby: v.error.issues.map((i) => ({ cesta: i.path.join('.'), sprava: i.message })) }
  const def = v.data
  const chyby: ChybaDefinicie[] = []
  const chyba = (cesta: string, sprava: string) => chyby.push({ cesta, sprava })
  const jedinecne = (ids: readonly string[], cesta: string, co: string) => {
    const videne = new Set<string>()
    for (const x of ids) {
      if (videne.has(x)) chyba(cesta, `${co} „${x}“ je v definícii dvakrát.`)
      videne.add(x)
    }
  }

  if (def.kroky.length === 0) chyba('kroky', 'Definícia musí mať aspoň jeden krok.')
  jedinecne(def.kroky.map((k) => k.id), 'kroky', 'Krok')
  const dlazdice = dlazdiceSCestou(def)
  jedinecne(dlazdice.map((x) => x.dl.id), 'kroky', 'Dlaždica')
  jedinecne(def.rychleStarty.map((r) => r.id), 'rychleStarty', 'Rýchly štart')
  const podlaId = new Map(dlazdice.map((x) => [x.dl.id, x.dl]))
  const kroky = new Set(def.kroky.map((k) => k.id))

  const overStav = (p: PodmienkaStavu, cesta: string): void => {
    if ('nie' in p) return overStav(p.nie, cesta)
    if ('vsetky' in p || 'niektora' in p) {
      for (const x of 'vsetky' in p ? p.vsetky : p.niektora) overStav(x, cesta)
      return
    }
    if ('dlazdica' in p && !podlaId.has(p.dlazdica)) chyba(cesta, `Podmienka odkazuje na neznámu dlaždicu „${p.dlazdica}“.`)
    if ('krok' in p && !kroky.has(p.krok)) chyba(cesta, `Podmienka odkazuje na neznámy krok „${p.krok}“.`)
  }

  const overVyskytu = (dl: Dlazdica, p: PodmienkaVyskytu | null, cesta: string): void => {
    if (p === null) return
    if ('nie' in p) return overVyskytu(dl, p.nie, cesta)
    if ('vsetky' in p || 'niektora' in p) {
      for (const x of 'vsetky' in p ? p.vsetky : p.niektora) overVyskytu(dl, x, cesta)
      return
    }
    const par = dl.parametre.find((x) => x.id === p.parameter)
    if (!par) return void chyba(cesta, `Podmienka odkazuje na neznámy parameter „${p.parameter}“ dlaždice „${dl.nazov}“.`)
    if ('zapnuty' in p) {
      if (par.typ !== 'prepinac') chyba(cesta, `Parameter „${par.nazov}“ nie je prepínač.`)
      return
    }
    if (!('volby' in par)) return void chyba(cesta, `Parameter „${par.nazov}“ nemá voľby.`)
    if ('je' in p) {
      for (const o of p.je) if (!par.volby.some((x) => x.id === o)) chyba(cesta, `Parameter „${par.nazov}“ nemá voľbu „${o}“.`)
    }
  }

  const overPravidlo = (p: PravidloRozsahu | null, cesta: string) => {
    if (!p) return
    const posledne = p.pasma[p.pasma.length - 1] as PravidloRozsahu['pasma'][number]
    if (posledne.do !== null) chyba(cesta, 'Posledné pásmo musí byť „nad“ (bez hornej hranice).')
    const hranice = p.pasma.slice(0, -1).map((x) => x.do)
    if (hranice.some((x) => x === null)) chyba(cesta, 'Hornú hranicu môže vynechať iba posledné pásmo.')
    const cisla = hranice.filter((x): x is string => x !== null).map(Number)
    if (cisla.some((x, i) => i > 0 && x <= (cisla[i - 1] as number))) chyba(cesta, 'Pásma musia ísť vzostupne.')
  }

  const overCenu = (dl: Dlazdica, c: Cena, cesta: string) => {
    if (c.druh !== 'podlaParametra') return
    const par = dl.parametre.find((x) => x.id === c.parameter)
    if (!par || !('volby' in par)) return void chyba(cesta, `Cena odkazuje na neznámy parameter s voľbami „${c.parameter}“.`)
    for (const o of Object.keys(c.volby)) if (!par.volby.some((x) => x.id === o)) chyba(cesta, `Parameter „${par.nazov}“ nemá voľbu „${o}“.`)
    overPravidlo(c.pravidlo, `${cesta}.pravidlo`)
  }

  const overSablonu = (dl: Dlazdica, s: Sablona, cesta: string) => {
    s.forEach((c, i) => {
      if (typeof c !== 'object') return
      if ('parameter' in c && !dl.parametre.some((x) => x.id === c.parameter)) chyba(`${cesta}.${i}`, `Názov odkazuje na neznámy parameter „${c.parameter}“.`)
      if ('ak' in c) overVyskytu(dl, c.ak, `${cesta}.${i}.ak`)
    })
  }

  const overHodnoty = (dl: Dlazdica, hodnoty: Record<string, unknown>, cesta: string) => {
    for (const [pid, h] of Object.entries(hodnoty)) {
      const par = dl.parametre.find((x) => x.id === pid)
      if (!par) chyba(`${cesta}.${pid}`, `Dlaždica „${dl.nazov}“ nemá parameter „${pid}“.`)
      else if ('volby' in par && !par.volby.some((o) => o.id === h)) chyba(`${cesta}.${pid}`, `Parameter „${par.nazov}“ nemá voľbu „${String(h)}“.`)
    }
  }

  const cleny = (dl: Dlazdica): ClenPlochy[] => (dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny : [])

  for (const { dl, cesta } of dlazdice) {
    jedinecne(dl.parametre.map((p) => p.id), `${cesta}.parametre`, 'Parameter')
    jedinecne(dl.sucasti.map((s) => s.id), `${cesta}.sucasti`, 'Súčasť')
    jedinecne(cleny(dl).map((c) => c.id), `${cesta}.mnozstvo.cleny`, 'Člen')
    dl.parametre.forEach((p, pi) => {
      const c = `${cesta}.parametre.${pi}`
      overVyskytu(dl, p.podmienka, `${c}.podmienka`)
      if (!('volby' in p)) return
      jedinecne(p.volby.map((o) => o.id), `${c}.volby`, 'Voľba')
      if (p.predvolena !== null && !p.volby.some((o) => o.id === p.predvolena)) chyba(`${c}.predvolena`, `Predvolená voľba „${p.predvolena}“ v parametri nie je.`)
      if (p.volby.length === 0) chyba(`${c}.volby`, `Parameter „${p.nazov}“ nemá žiadnu voľbu.`)
      if (p.typ === 'cena') overPravidlo(p.pravidlo, `${c}.pravidlo`)
    })
    cleny(dl).forEach((cl, i) => {
      const c = `${cesta}.mnozstvo.cleny.${i}`
      overVyskytu(dl, cl.podmienka, `${c}.podmienka`)
      const par = cl.parameter === null ? null : dl.parametre.find((x) => x.id === cl.parameter)
      if (cl.parameter !== null && !par) chyba(c, `Člen odkazuje na neznámy parameter „${cl.parameter}“.`)
      if (cl.velicina === 'obkladStien' && par && par.typ !== 'vyska') chyba(c, 'Obklad stien potrebuje parameter typu výška.')
      if (cl.velicina === 'jednaStena' && par?.typ !== 'cislo') chyba(c, 'Jedna stena potrebuje parameter typu číslo (dĺžka steny).')
    })
    if (dl.mnozstvo.druh === 'odvodene') {
      const zdroj = podlaId.get(dl.mnozstvo.zDlazdice)
      if (zdroj?.mnozstvo.druh !== 'miestnosti') chyba(`${cesta}.mnozstvo`, 'Odvodené množstvo musí odkazovať na dlaždicu s množstvom z miestností.')
    }
    overCenu(dl, dl.cena, `${cesta}.cena`)
    overSablonu(dl, dl.nazovRiadku, `${cesta}.nazovRiadku`)
    dl.sucasti.forEach((s, si) => {
      const c = `${cesta}.sucasti.${si}`
      overCenu(dl, s.cena, `${c}.cena`)
      overSablonu(dl, s.nazovRiadku, `${c}.nazovRiadku`)
      if (s.mnozstvo.druh === 'cleny') {
        for (const x of s.mnozstvo.cleny) if (!cleny(dl).some((cl) => cl.id === x)) chyba(`${c}.mnozstvo`, `Súčasť odkazuje na neznámy člen „${x}“.`)
      }
    })
    dl.odpocty.forEach((o, oi) => {
      const c = `${cesta}.odpocty.${oi}`
      if (!cleny(dl).some((cl) => cl.id === o.clen)) chyba(c, `Odpočet odkazuje na neznámy člen „${o.clen}“.`)
      overVyskytu(dl, o.ak, `${c}.ak`)
      const ina = podlaId.get(o.odcitaj.dlazdica)
      if (!ina) return void chyba(c, `Odpočet odkazuje na neznámu dlaždicu „${o.odcitaj.dlazdica}“.`)
      overVyskytu(ina, o.odcitaj.ak, `${c}.odcitaj.ak`)
      for (const x of o.odcitaj.cleny) if (!cleny(ina).some((cl) => cl.id === x)) chyba(c, `Dlaždica „${ina.nazov}“ nemá člen „${x}“.`)
      if (ina.id === dl.id && mozuSaPrekryvat(dl, o.ak, o.odcitaj.ak)) {
        chyba(c, 'Podmienky odpočtu na tej istej dlaždici sa môžu prekrývať – výskyt by odpočítal sám seba.')
      }
    })
    overHodnoty(dl, dl.novyVyskyt, `${cesta}.novyVyskyt`)
  }

  def.kroky.forEach((k, ki) => {
    if (k.detaily) overStav(k.detaily.podmienka, `kroky.${ki}.detaily.podmienka`)
    k.odporucania.forEach((o, oi) => {
      overStav(o.podmienka, `kroky.${ki}.odporucania.${oi}.podmienka`)
      if (!podlaId.has(o.dlazdica)) chyba(`kroky.${ki}.odporucania.${oi}`, `Odporúčanie odkazuje na neznámu dlaždicu „${o.dlazdica}“.`)
    })
  })

  def.rychleStarty.forEach((r, ri) => {
    r.vyskyty.forEach((vs, vi) => {
      const c = `rychleStarty.${ri}.vyskyty.${vi}`
      const dl = podlaId.get(vs.dlazdica)
      if (!dl) return void chyba(c, `Rýchly štart odkazuje na neznámu dlaždicu „${vs.dlazdica}“.`)
      overHodnoty(dl, Object.fromEntries(Object.entries(vs.parametre).filter(([, h]) => typeof h !== 'object')), `${c}.parametre`)
    })
  })

  return chyby.length > 0 ? { ok: false, chyby } : { ok: true, definicia: def }
}

/** Položky cenníka, na ktoré definícia odkazuje (server overí, že existujú; čítanie pribalí ich ceny). */
export function katalogyDefinicie(def: DefiniciaKonfiguratora): Uuid[] {
  const out = new Set<Uuid>()
  const cena = (c: Cena) => {
    if (c.druh === 'katalog') out.add(c.katalog)
    if (c.druh === 'podlaParametra') {
      Object.values(c.volby).forEach((x) => out.add(x))
      if (c.inak) out.add(c.inak)
      pravidlo(c.pravidlo)
    }
  }
  const pravidlo = (p: PravidloRozsahu | null) => p?.pasma.forEach((x) => x.katalog && out.add(x.katalog))
  for (const { dl } of dlazdiceSCestou(def)) {
    cena(dl.cena)
    dl.sucasti.forEach((s) => cena(s.cena))
    for (const p of dl.parametre) {
      if (p.typ !== 'cena') continue
      p.volby.forEach((o) => o.katalog && out.add(o.katalog))
      pravidlo(p.pravidlo)
    }
  }
  return [...out].sort()
}

/** Merné jednotky definície (server overí, že sú v číselníku). */
export function mjDefinicie(def: DefiniciaKonfiguratora): string[] {
  const out = new Set<string>()
  for (const { dl } of dlazdiceSCestou(def)) {
    out.add(dl.mj)
    dl.sucasti.forEach((s) => s.mj !== null && out.add(s.mj))
  }
  return [...out].sort()
}
