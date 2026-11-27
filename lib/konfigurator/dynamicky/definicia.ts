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
  MiestoKusu,
  Parameter,
  PodmienkaPrace,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloRozsahu,
  Sablona,
  Sucast,
  Uuid,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import {
  farbaSchema,
  idDefinicieSchema,
  kladneMnozstvo,
  kodModuluSchema,
  mapaChyb,
  podmienkaPraceSchema,
  podmienkaVyskytuSchema,
  RE_KLUC_POLOZKY,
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

/** Celé číslo `od` – `do` ako desatinný reťazec (zvyčajné počty, deliteľ). */
const cele = (od: number, po: number, popis: string) =>
  z
    .string()
    .regex(/^(?:0|[1-9]\d{0,2})$/, { error: `${popis} musí byť celé číslo ${od} – ${po}.` })
    .refine((x) => Number(x) >= od && Number(x) <= po, { error: `${popis} musí byť celé číslo ${od} – ${po}.` })

const podmienkaStavuSchema: z.ZodType<PodmienkaStavu> = z.lazy(() =>
  z.union([
    /** `ak` = aspoň jeden výskyt dlaždice (vec s kusmi) spĺňa podmienku nad svojimi voľbami */
    z.strictObject({ dlazdica: id, ak: podmienkaVyskytuSchema.optional() }),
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
  z.strictObject({ druh: z.literal('zPrace'), modul: kodModuluSchema, dlazdica: id, ak: podmienkaPraceSchema.nullable() }),
  z.strictObject({
    druh: z.literal('kusyVMiestnostiach'),
    predvolene: z.array(z.union([z.strictObject({ znacka: znackaSchema }), z.strictObject({ okno: z.literal(true) }), z.strictObject({ kazda: z.literal(true) })])).max(10),
  }),
])

const pravidloRozsahuSchema = z.strictObject({
  podla: z.enum(['dlhsiaStrana', 'kratsiaStrana', 'plocha']),
  pasma: z.array(z.strictObject({ do: cislo.nullable(), katalog: uuidSchema.nullable(), popis: text(120) })).min(1).max(20),
})

const vlastnaVolbaDefSchema = z.strictObject({
  druh: z.enum(['nazovCena', 'rozmer', 'percento', 'vyska', 'material']),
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
  z.strictObject({ ...zakladParametra, typ: z.literal('rezerva'), volby: z.array(volbaPriplatkuSchema).max(10), predvolena: id.nullable() }),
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
      z.strictObject({ material: z.literal(true) }),
    ]),
  )
  .min(1, { error: 'Názov riadku musí mať aspoň jednu časť.' })
  .max(30)

const pravidloSucastiSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('hlavne'), krat: kladneMnozstvo('Počet na kus.').optional() }),
  z.strictObject({ druh: z.literal('cleny'), cleny: z.array(id).min(1).max(20) }),
  z.strictObject({
    druh: z.literal('kusyDlazdic'),
    znacka: znackaSchema,
    tvary: z.tuple([neprazdny(40), neprazdny(40), neprazdny(40)]),
    /** „jeden na každé 4“ – počet ⌈N ÷ deliteľ⌉ (nahor) */
    delitel: cele(1, 999, 'Deliteľ').optional(),
    /** N = riadky súčastí so značkou, ktoré naozaj vznikli */
    zRiadkov: z.literal(true).optional(),
  }),
  z.strictObject({ druh: z.literal('miestnosti'), velicina: velicinaSchema }),
  z.strictObject({ druh: z.literal('pocetMiestnosti'), koeficient: cislo }),
  z.strictObject({ druh: z.literal('pevne'), mnozstvo: cislo }),
  z.strictObject({
    druh: z.literal('spotreba'),
    zaklad: z.discriminatedUnion('druh', [
      z.strictObject({ druh: z.literal('mnozstvo') }),
      z.strictObject({ druh: z.literal('dlzka') }),
      z.strictObject({
        druh: z.literal('miestnosti'),
        velicina: z.enum(['podlaha', 'strop', 'obvod', 'steny', 'obvodBezDveri']),
        vyber: z
          .discriminatedUnion('druh', [
            z.strictObject({ druh: z.literal('soZnackou'), znacky: z.array(znackaSchema).min(1).max(20) }),
            z.strictObject({ druh: z.literal('bezZnaciek'), znacky: z.array(znackaSchema).min(1).max(20) }),
          ])
          .nullable(),
      }),
    ]),
    spotreba: kladneMnozstvo('Spotreba na jednotku.'),
    delit: z.boolean(),
    jednotka: neprazdny(20),
    variant: id.nullable(),
    nasobky: z
      .array(
        z.discriminatedUnion('druh', [
          z.strictObject({ druh: z.literal('cislo'), hodnota: cislo, popis: text(60) }),
          z.strictObject({ druh: z.literal('volbaPrace'), parameter: id, hodnoty: z.record(id, cislo), inak: cislo.nullable(), jednotka: text(20) }),
        ]),
      )
      .max(5),
    navyse: cislo.nullable(),
    zaVyskyt: z.boolean(),
    rezerva: z.boolean(),
    balenie: kladneMnozstvo('Veľkosť balenia.').nullable(),
    odporucane: z.array(z.strictObject({ volba: id, ak: podmienkaPraceSchema, text: neprazdny(120) })).max(10),
  }),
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
  /** iba v skupine materiálu: riadok patrí iba k prácam, ktoré spĺňajú podmienku */
  ak: podmienkaPraceSchema.nullable().optional(),
  /** iba v skupine materiálu: značky riadku („hmota“) */
  znacky: z.array(znackaSchema).max(10).optional(),
  /** súčasť iba pri voľbe – podmienka nad parametrami vlastného výskytu (chýba / null = vždy) */
  podmienka: podmienkaVyskytuSchema.nullable().optional(),
  /** text čipu „Ešte sa hodí“ (súčasti s rovnakým textom = jeden čip) */
  cip: neprazdny(60).optional(),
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
    .strictObject({ text: neprazdny(60), velicina: z.enum(['okna', 'dvere', 'miestnostiSoZnackou', 'miestnostiSOknom']), znacka: znackaSchema.nullable() })
    .nullable(),
  novyVyskyt: z.record(id, hodnotaParametraSchema),
  /** skrytá v Správe – nová zákazka ju neponúka (chýba = zobrazená) */
  skryta: z.boolean().optional(),
  /** všetky riadky sú súčasti s prepínačom – hlavný riadok nevznikne */
  bezHlavnehoRiadku: z.boolean().optional(),
  /** značky dlaždice („pripojenie“) – pravidlo súčasti `kusyDlazdic` inej dlaždice počíta ich kusy */
  znacky: z.array(znackaSchema).max(10).optional(),
  /** zvyčajné počty veci podľa značky miestnosti (prvá zhoda vyhráva, inak `inak`) */
  zvycajne: z
    .strictObject({
      pravidla: z.array(z.strictObject({ znacka: znackaSchema, pocet: cele(0, 99, 'Zvyčajný počet') })).max(20),
      inak: cele(0, 99, 'Zvyčajný počet'),
    })
    .optional(),
  /** „zásuvka / zásuvky / zásuviek“ pre vety s počtom */
  tvary: z.tuple([neprazdny(40), neprazdny(40), neprazdny(40)]).optional(),
})

export const vyskytStartuSchema = z.strictObject({
  dlazdica: id,
  miestnosti: vyberMiestnostiSchema.nullable(),
  parametre: z.record(id, z.union([hodnotaParametraSchema, z.strictObject({ z: z.literal('dlhsiaStranaMiestnosti') })])),
  mnozstvo: z
    .discriminatedUnion('druh', [z.strictObject({ druh: z.literal('pevne'), hodnota: cislo }), z.strictObject({ druh: z.literal('navrh') }), z.strictObject({ druh: z.literal('zvycajne') })])
    .nullable(),
  /** výskyt sa vloží, iba ak podmienka platí nad voľbami po ostatných výskytoch štartu */
  ak: podmienkaStavuSchema.optional(),
})

const krokSchema = z.strictObject({
  id,
  nazov: neprazdny(120),
  otazka: neprazdny(200),
  sekcia: neprazdny(200),
  dlazdice: z.array(dlazdicaSchema).max(60),
  detaily: z.strictObject({ nazov: neprazdny(120), podmienka: podmienkaStavuSchema, dlazdice: z.array(dlazdicaSchema).max(60) }).nullable(),
  odporucania: z
    .array(
      z.strictObject({
        podmienka: podmienkaStavuSchema,
        text: neprazdny(200),
        dlazdica: id,
        /** iba keď platí aj podmienka nad iným konfigurátorom zákazky (zapnutým) */
        zKonfiguratora: z.strictObject({ modul: kodModuluSchema, podmienka: podmienkaStavuSchema }).optional(),
        /** čo klik pridá (výskyt štartu); chýba = zapnutie dlaždice */
        vyskyt: vyskytStartuSchema.optional(),
        /** text tlačidla; chýba = „Pridať“ */
        tlacidlo: neprazdny(40).optional(),
        /** ďalšie výskyty toho istého kliku („Pridať oboje“) */
        aj: z.array(vyskytStartuSchema).max(5).optional(),
      }),
    )
    .max(20),
  vlastnaPraca: z.boolean(),
  /** veci kroku ako mriežka miestnosti × výskyty */
  zobrazenie: z.literal('mriezka').optional(),
  /** súhrn riadkov so značkou pod krokom („Káble sa rátajú samy“) */
  suhrnRiadkov: z.strictObject({ znacka: znackaSchema, nadpis: neprazdny(80), veta: text(200) }).optional(),
})

export const definiciaSchema = z
  .strictObject({
    format: z.literal(1),
    modulKod: kodModuluSchema,
    texty: z.strictObject({
      vsetkyMiestnosti: neprazdny(60),
      vlastneMnozstvo: neprazdny(60),
      bezMiestnosti: neprazdny(60),
      vlastnaPraca: neprazdny(60).optional(),
      inde: neprazdny(30).optional(),
    }),
    kroky: z.array(krokSchema).max(20),
    rychleStarty: z
      .array(
        z.strictObject({
          id,
          nazov: neprazdny(120),
          ikona,
          vyskyty: z.array(vyskytStartuSchema).max(100),
          vsetkyZPrace: z.strictObject({ znacka: znackaSchema.nullable() }).optional(),
          /** veta stíšenej karty, keď štart nemá čo pridať pre chýbajúce miestnosti */
          bezMiesta: neprazdny(120).optional(),
        }),
      )
      .max(20),
    /** prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky (kľúč `k-<uuid položky>`) */
    prepisPodlaPolozky: z.boolean().optional(),
    /** rovnaké položky cenníka v jednom riadku rozpočtu (`k-<uuid položky>:<sekcia>`) */
    zlucitRiadky: z.boolean().optional(),
    /** položky s vlastnou cenou v cenníku si ju nechajú (riadok `own`) */
    predajZCennika: z.boolean().optional(),
  })
  .describe('Definícia dynamického konfigurátora.')

type Rovnake<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Over<T extends true> = T
export type KontrolaDefinicie = [Over<Rovnake<z.infer<typeof definiciaSchema>, DefiniciaKonfiguratora>>]

// ---------------------------------------------------------------------------------------------------------------
// Krížové odkazy
// ---------------------------------------------------------------------------------------------------------------

export type ChybaDefinicie = { cesta: string; sprava: string }

/**
 * Výsledok overenia; `upozornenia` (iba keď nejaké sú) nebránia uloženiu – Správa ich ukáže (mriežka bez veci,
 * vec v mriežke bez „+ Pridať ďalšie …“).
 */
export type VysledokOverenia =
  | { ok: true; definicia: DefiniciaKonfiguratora; upozornenia?: ChybaDefinicie[] }
  | { ok: false; chyby: ChybaDefinicie[]; upozornenia?: ChybaDefinicie[] }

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

export type MoznostiOverenia = {
  /**
   * aktívne definície zdrojových konfigurátorov podľa kódu modulu (editor, server, seed): odkazy skupín materiálu na
   * práce, ich parametre, voľby a súčasti a hĺbka 1 (zdroj sám nepočíta z iného); vynechané = bez týchto kontrol
   */
  zdroje?: Readonly<Record<string, DefiniciaKonfiguratora>>
}

/** Dlaždica definície podľa id (aj v detailoch). */
function dlazdicaDefinicie(def: DefiniciaKonfiguratora, id: string): Dlazdica | undefined {
  return dlazdiceSCestou(def).find((x) => x.dl.id === id)?.dl
}

/** Súčasť má v názve riadku názov materiálu (`{ material: true }`). */
const maNazovMaterialu = (s: Sablona) => s.some((c) => typeof c === 'object' && 'material' in c)

/**
 * Overí definíciu: zod schéma (slovenské hlášky) a krížové odkazy – jedinečné id, existujúce parametre, voľby,
 * členy a dlaždice v podmienkach, odpočtoch, odporúčaniach a rýchlych štartoch, parameter typu výška pri obklade
 * stien a číslo pri jednej stene, pásma vzostupne s posledným „nad“, odpočet bez prekrytia na tej istej dlaždici,
 * odvodené množstvo z dlaždice s miestnosťami, aspoň jeden krok.
 *
 * Skupiny materiálu (zdroj `zPrace`, docs/KONFIGURATOR-MATERIAL.md §2.4): bez opakovania, skupiny miestností,
 * odpočtov, návrhu množstva a ceny hlavného riadku, zdroj iný modul; súčasti s pravidlom spotreba, pevne alebo hlavné;
 * spotreba, `Sucast.ak`, značky súčasti, názov materiálu a parameter rezerva iba v skupine; variant spotreby je cenový
 * parameter dlaždice a cena súčasti je položka alebo podľa toho istého parametra; bez balenia MJ súčasti = jednotka;
 * rezerva v pravidle iba s parametrom rezerva (najviac jeden, percentá do 100); vlastná voľba „materiál“ iba pri
 * variante; rýchly štart „ku všetkým prácam“ bez výskytov. So `zdroje` aj odkazy na práce zdroja (§2.4 bod 6).
 */
export function overDefiniciu(vstup: unknown, moznosti: MoznostiOverenia = {}): VysledokOverenia {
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

  /**
   * Podmienka stavu nad dlaždicami a krokmi definície `ina` (predvolene tejto); `kde` = „ v konfigurátore …“. Leaf
   * dlaždice s `ak` (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.5 bod 6) – podmienka nad parametrami tej dlaždice.
   */
  const overStav = (
    p: PodmienkaStavu,
    cesta: string,
    ina: { dlazdice: ReadonlyMap<string, Dlazdica>; kroky: ReadonlySet<string>; kde: string } = { dlazdice: podlaId, kroky, kde: '' },
  ): void => {
    if ('nie' in p) return overStav(p.nie, cesta, ina)
    if ('vsetky' in p || 'niektora' in p) {
      for (const x of 'vsetky' in p ? p.vsetky : p.niektora) overStav(x, cesta, ina)
      return
    }
    if ('dlazdica' in p) {
      const dl = ina.dlazdice.get(p.dlazdica)
      if (!dl) chyba(cesta, `Podmienka odkazuje na neznámu dlaždicu „${p.dlazdica}“${ina.kde}.`)
      else if (p.ak !== undefined) overVyskytu(dl, p.ak, `${cesta}.ak`)
    }
    if ('krok' in p && !ina.kroky.has(p.krok)) chyba(cesta, `Podmienka odkazuje na neznámy krok „${p.krok}“${ina.kde}.`)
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

  // značky riadkov, ktoré niečo ráta: pravidlo `kusyDlazdic` so `zRiadkov` a súhrn riadkov kroku (§2.5 bod 3)
  const znackyRiadkov = new Set<string>([
    ...dlazdice.flatMap(({ dl }) => dl.sucasti.flatMap((s) => (s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.zRiadkov ? [s.mnozstvo.znacka] : []))),
    ...def.kroky.flatMap((k) => (k.suhrnRiadkov ? [k.suhrnRiadkov.znacka] : [])),
  ])

  // --- skupiny materiálu (zdroj zPrace) ---------------------------------------------------------------------------
  const overPrace = (zdroj: Dlazdica | undefined, p: PodmienkaPrace | null | undefined, cesta: string): void => {
    if (!zdroj || p == null) return
    if ('nie' in p) return overPrace(zdroj, p.nie, cesta)
    if ('vsetky' in p || 'niektora' in p) {
      for (const x of 'vsetky' in p ? p.vsetky : p.niektora) overPrace(zdroj, x, cesta)
      return
    }
    if ('sucast' in p) {
      if (!zdroj.sucasti.some((x) => x.id === p.sucast)) chyba(cesta, `Práca „${zdroj.nazov}“ nemá súčasť „${p.sucast}“.`)
      return
    }
    overVyskytu(zdroj, p, cesta)
  }

  for (const { dl, cesta } of dlazdice) {
    const skupina = dl.mnozstvo.druh === 'zPrace' ? dl.mnozstvo : null
    const rezervy = dl.parametre.filter((p) => p.typ === 'rezerva')
    dl.parametre.forEach((p, pi) => {
      const c = `${cesta}.parametre.${pi}`
      if (p.typ === 'rezerva') {
        if (!skupina) chyba(c, 'Rezerva patrí iba do materiálu k práci.')
        if (p.volby.some((o) => d(o.percento).gt(100))) chyba(c, 'Rezerva smie byť najviac 100 %.')
      }
      if (p.typ === 'cena' && p.vlastna?.druh === 'material') {
        const variant = dl.sucasti.some((s) => s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === p.id)
        if (!variant) chyba(`${c}.vlastna`, 'Vlastný materiál sa dá pridať iba pri variante materiálu.')
      }
    })
    if (rezervy.length > 1) chyba(`${cesta}.parametre`, 'Materiál k práci smie mať najviac jednu rezervu.')
    overSablonuMaterialu(dl.nazovRiadku, `${cesta}.nazovRiadku`, false)
    dl.sucasti.forEach((s, si) => {
      const c = `${cesta}.sucasti.${si}`
      overSablonuMaterialu(s.nazovRiadku, `${c}.nazovRiadku`, skupina !== null)
      if (!skupina) {
        if (s.mnozstvo.druh === 'spotreba') chyba(`${c}.mnozstvo`, 'Spotreba z práce patrí iba do materiálu k práci.')
        if (s.ak != null) chyba(`${c}.ak`, 'Podmienka nad prácou patrí iba do materiálu k práci.')
        // mimo skupiny smie mať súčasť iba značky, ktoré ráta niektoré `zRiadkov` alebo súhrn riadkov kroku (§2.5 bod 3)
        if (s.znacky !== undefined && s.znacky.some((z) => !znackyRiadkov.has(z))) chyba(`${c}.znacky`, 'Značky riadku patria iba do materiálu k práci.')
        return
      }
      if (s.mnozstvo.druh !== 'spotreba' && s.mnozstvo.druh !== 'pevne' && s.mnozstvo.druh !== 'hlavne') {
        chyba(`${c}.mnozstvo`, 'Riadok materiálu sa ráta zo spotreby, pevne alebo ako množstvo práce.')
      }
      if (s.mnozstvo.druh === 'spotreba') overSpotrebu(dl, s, rezervy.length > 0, c)
    })
    if (!skupina) continue
    if (dl.opakovanie !== null) chyba(`${cesta}.opakovanie`, 'Materiál k práci sa nepridáva viackrát.')
    if (dl.skupinaMiestnosti !== null) chyba(`${cesta}.skupinaMiestnosti`, 'Materiál k práci nemá skupinu miestností.')
    if (dl.odpocty.length > 0) chyba(`${cesta}.odpocty`, 'Materiál k práci nemá odpočty.')
    if (dl.navrhMnozstva !== null) chyba(`${cesta}.navrhMnozstva`, 'Materiál k práci nemá návrh množstva.')
    if (dl.cena.druh !== 'ziadna') chyba(`${cesta}.cena`, 'Materiál k práci nemá cenu hlavného riadku – ceny majú riadky materiálu.')
    if (skupina.modul === def.modulKod) chyba(`${cesta}.mnozstvo`, 'Materiál k práci musí počítať z iného konfigurátora.')
    if (!moznosti.zdroje) continue
    const zdrojovaDef = moznosti.zdroje[skupina.modul]
    if (!zdrojovaDef) {
      chyba(`${cesta}.mnozstvo`, `Konfigurátor „${skupina.modul}“ nemá dlaždice – materiál nemá z čoho počítať.`)
      continue
    }
    if (dlazdiceSCestou(zdrojovaDef).some((x) => x.dl.mnozstvo.druh === 'zPrace')) {
      chyba(`${cesta}.mnozstvo`, `Konfigurátor „${skupina.modul}“ sám počíta z iného konfigurátora – materiál z neho počítať nemôže.`)
    }
    const zdroj = dlazdicaDefinicie(zdrojovaDef, skupina.dlazdica)
    if (!zdroj) {
      chyba(`${cesta}.mnozstvo`, `Konfigurátor „${skupina.modul}“ nemá prácu „${skupina.dlazdica}“.`)
      continue
    }
    overPrace(zdroj, skupina.ak, `${cesta}.mnozstvo.ak`)
    dl.sucasti.forEach((s, si) => {
      const c = `${cesta}.sucasti.${si}`
      overPrace(zdroj, s.ak, `${c}.ak`)
      if (s.mnozstvo.druh !== 'spotreba') return
      const m = s.mnozstvo
      m.odporucane.forEach((o, oi) => overPrace(zdroj, o.ak, `${c}.mnozstvo.odporucane.${oi}.ak`))
      if (m.zaklad.druh === 'dlzka' && zdroj.mnozstvo.druh !== 'rozmer') chyba(`${c}.mnozstvo`, `Práca „${zdroj.nazov}“ nemá dĺžku (dĺžka × výška).`)
      if (m.zaklad.druh === 'miestnosti' && zdroj.mnozstvo.druh !== 'miestnosti') chyba(`${c}.mnozstvo`, `Práca „${zdroj.nazov}“ sa nepočíta z miestností.`)
      m.nasobky.forEach((n, ni) => {
        if (n.druh !== 'volbaPrace') return
        const par = zdroj.parametre.find((x) => x.id === n.parameter)
        if (!par || !('volby' in par)) return void chyba(`${c}.mnozstvo.nasobky.${ni}`, `Práca „${zdroj.nazov}“ nemá parameter s voľbami „${n.parameter}“.`)
        for (const o of Object.keys(n.hodnoty)) if (!par.volby.some((x) => x.id === o)) chyba(`${c}.mnozstvo.nasobky.${ni}`, `Parameter „${par.nazov}“ nemá voľbu „${o}“.`)
      })
    })
  }

  function overSablonuMaterialu(sablona: Sablona, cesta: string, povolene: boolean): void {
    if (!povolene && maNazovMaterialu(sablona)) chyba(cesta, 'Názov materiálu patrí iba do riadku materiálu k práci.')
  }

  function overSpotrebu(dl: Dlazdica, s: Sucast, maRezervu: boolean, c: string): void {
    const m = s.mnozstvo as Extract<Sucast['mnozstvo'], { druh: 'spotreba' }>
    if (m.balenie === null && s.mj !== m.jednotka) chyba(`${c}.mj`, `Bez balenia musí mať riadok jednotku „${m.jednotka}“.`)
    if (m.rezerva && !maRezervu) chyba(`${c}.mnozstvo`, 'Riadok počíta s rezervou, ale materiál k práci rezervu nemá.')
    if (m.variant !== null) {
      const par = dl.parametre.find((x) => x.id === m.variant)
      if (par?.typ !== 'cena') chyba(`${c}.mnozstvo`, `Variant „${m.variant}“ nie je cenový parameter dlaždice „${dl.nazov}“.`)
      if (s.cena.druh === 'podlaParametra' && s.cena.parameter !== m.variant) chyba(`${c}.cena`, 'Cena riadku sa musí riadiť tým istým variantom ako spotreba.')
      if (s.cena.druh === 'ziadna') chyba(`${c}.cena`, 'Riadok s variantom potrebuje položku cenníka alebo cenu podľa variantu.')
      for (const o of m.odporucane) {
        if (par?.typ === 'cena' && !par.volby.some((x) => x.id === o.volba)) chyba(`${c}.mnozstvo`, `Variant „${par.nazov}“ nemá voľbu „${o.volba}“.`)
      }
    } else if (m.odporucane.length > 0) {
      chyba(`${c}.mnozstvo`, 'Odporúčanie potrebuje variant.')
    }
  }

  /** Výskyt štartu „podľa návrhu“ potrebuje dlaždicu s návrhom množstva (inak by sa vec nevložila). */
  const overNavrhStartu = (dl: Dlazdica, vs: VyskytStartu, c: string) => {
    if (vs.mnozstvo?.druh === 'navrh' && dl.navrhMnozstva === null) chyba(`${c}.mnozstvo`, `Dlaždica „${dl.nazov}“ nemá návrh množstva – „podľa návrhu“ sa nedá použiť.`)
  }

  def.rychleStarty.forEach((r, ri) => {
    if (r.vsetkyZPrace && r.vyskyty.length > 0) chyba(`rychleStarty.${ri}.vyskyty`, 'Rýchly štart „ku všetkým prácam“ nemá vlastné výskyty.')
    r.vyskyty.forEach((vs, vi) => {
      const c = `rychleStarty.${ri}.vyskyty.${vi}`
      const dl = podlaId.get(vs.dlazdica)
      if (!dl) return void chyba(c, `Rýchly štart odkazuje na neznámu dlaždicu „${vs.dlazdica}“.`)
      overHodnoty(dl, Object.fromEntries(Object.entries(vs.parametre).filter(([, h]) => typeof h !== 'object')), `${c}.parametre`)
      overNavrhStartu(dl, vs, c)
    })
  })

  // --- veci, kusy dlaždíc so značkou, odporúčania (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.4) -------------------------
  const soZnackou = new Map<string, Dlazdica[]>()
  for (const { dl } of dlazdice) for (const z of new Set(dl.znacky ?? [])) soZnackou.set(z, [...(soZnackou.get(z) ?? []), dl])
  const NA_KUSY = new Set<Dlazdica['mnozstvo']['druh']>(['kusy', 'kusyVMiestnostiach', 'vypinac'])
  const textMiesta = (m: MiestoKusu) => ('znacka' in m ? `miestnosť so značkou ${m.znacka}` : 'okno' in m ? 'miestnosť s oknom' : 'ktorákoľvek miestnosť')
  for (const { dl, cesta } of dlazdice) {
    // `k-<uuid>` je kľúč prepisu ceny položky cenníka – dlaždica s takým id by sa s ním zrazila
    if (RE_KLUC_POLOZKY.test(dl.id)) chyba(`${cesta}.id`, `Id dlaždice „${dl.id}“ má tvar kľúča ceny položky cenníka – zvoľte iné.`)
    const zdroj = dl.mnozstvo
    if (zdroj.druh === 'kusyVMiestnostiach') {
      if (dl.skupinaMiestnosti !== null) chyba(`${cesta}.skupinaMiestnosti`, 'Kusy po miestnostiach nemajú skupinu miestností.')
      if (dl.odpocty.length > 0) chyba(`${cesta}.odpocty`, 'Kusy po miestnostiach nemajú odpočty.')
      jedinecne(zdroj.predvolene.map(textMiesta), `${cesta}.mnozstvo.predvolene`, 'Miesto prvého kusu')
    }
    if (dl.bezHlavnehoRiadku) {
      if (zdroj.druh === 'zPrace') chyba(`${cesta}.bezHlavnehoRiadku`, 'Materiál k práci hlavný riadok nemá – voľba „bez hlavného riadku“ k nemu nepatrí.')
      if (dl.cena.druh !== 'ziadna') chyba(`${cesta}.cena`, 'Dlaždica bez hlavného riadku nemá cenu hlavného riadku – ceny majú súčasti.')
      if (dl.sucasti.length === 0) chyba(`${cesta}.sucasti`, 'Dlaždica bez hlavného riadku potrebuje aspoň jednu súčasť.')
    }
    dl.sucasti.forEach((s, si) => {
      const c = `${cesta}.sucasti.${si}`
      overVyskytu(dl, s.podmienka ?? null, `${c}.podmienka`)
      const m = s.mnozstvo
      if (m.druh === 'kusyDlazdic' && m.zRiadkov) {
        // N = riadky súčastí so značkou, ktoré vzniknú (§2.5 bod 3): značku má aspoň jedna súčasť; bez cyklov – súčasť,
        // ktorá ráta riadky, značku nemá a nemá ju ani žiadna iná súčasť s pravidlom „z riadkov“
        const sucastiSoZnackou = dlazdice.flatMap((x) => x.dl.sucasti.filter((y) => y.znacky?.includes(m.znacka)))
        if (sucastiSoZnackou.length === 0) chyba(`${c}.mnozstvo`, `Značku riadku „${m.znacka}“ nemá žiadna súčasť – nie je čo rátať.`)
        else if (sucastiSoZnackou.some((y) => y.mnozstvo.druh === 'kusyDlazdic' && y.mnozstvo.zRiadkov === true)) {
          chyba(`${c}.mnozstvo`, `Riadky so značkou „${m.znacka}“ nesmie mať súčasť, ktorá sama ráta riadky – počet by sa zacyklil.`)
        }
      } else if (m.druh === 'kusyDlazdic') {
        const oznacene = soZnackou.get(m.znacka) ?? []
        if (oznacene.some((x) => x.id === dl.id)) chyba(`${c}.mnozstvo`, `Dlaždica „${dl.nazov}“ nesmie rátať kusy dlaždíc so svojou vlastnou značkou „${m.znacka}“.`)
        else if (oznacene.length === 0) chyba(`${c}.mnozstvo`, `Značku „${m.znacka}“ nemá žiadna dlaždica – nie je čo rátať.`)
        for (const x of oznacene) {
          if (x.id !== dl.id && !NA_KUSY.has(x.mnozstvo.druh)) chyba(`${c}.mnozstvo`, `Dlaždica „${x.nazov}“ so značkou „${m.znacka}“ sa neráta na kusy – počet kusov z nej nevznikne.`)
        }
      }
      // cena podľa voľby v dlaždici bez hlavného riadku: cenu nesie mapa súčasti, voľby parametra sú bez položky
      const cs = s.cena
      if (dl.bezHlavnehoRiadku && cs.druh === 'podlaParametra') {
        const par = dl.parametre.find((p) => p.id === cs.parameter)
        if (par?.typ === 'cena' && par.volby.some((o) => o.katalog !== null)) chyba(`${c}.cena`, `Voľby parametra „${par.nazov}“ nemajú mať položku cenníka – cenu nesie súčasť „${s.nazov}“.`)
      }
    })
  }

  // --- konfigurátor 04: mriežka, zvyčajné počty, zlúčené riadky, výskyty štartu (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.5)
  const upozornenia: ChybaDefinicie[] = []
  const jeVecDl = (dl: Dlazdica) => dl.mnozstvo.druh === 'kusyVMiestnostiach'
  def.kroky.forEach((k, ki) => {
    if (k.zobrazenie !== 'mriezka') return
    const veci = k.dlazdice.filter(jeVecDl)
    if (veci.length === 0) upozornenia.push({ cesta: `kroky.${ki}.zobrazenie`, sprava: `Krok „${k.nazov}“ nemá žiadnu vec po miestnostiach – mriežka bude prázdna.` })
    k.dlazdice.forEach((dl, di) => {
      if (jeVecDl(dl) && dl.opakovanie === null) upozornenia.push({ cesta: `kroky.${ki}.dlazdice.${di}.opakovanie`, sprava: `Vec „${dl.nazov}“ v mriežke nemá „+ Pridať ďalšie …“ – iné nastavenie v ďalšom stĺpci sa nedá pridať.` })
    })
  })
  for (const { dl, cesta } of dlazdice) {
    if (!dl.zvycajne) continue
    if (!jeVecDl(dl)) chyba(`${cesta}.zvycajne`, 'Zvyčajné počty patria iba veci po miestnostiach.')
    jedinecne(dl.zvycajne.pravidla.map((x) => x.znacka), `${cesta}.zvycajne.pravidla`, 'Typ miestnosti')
  }
  if (def.zlucitRiadky === true && def.prepisPodlaPolozky !== true) chyba('zlucitRiadky', 'Zlučovanie riadkov potrebuje, aby prepísaná cena platila pre položku v celom konfigurátore.')

  /** Výskyt štartu (rýchly štart, odporúčanie): zvyčajné počty iba pri veci s nimi, podmienka `ak` nad touto definíciou. */
  const overVyskytStartu = (dl: Dlazdica, vs: VyskytStartu, c: string) => {
    if (vs.mnozstvo?.druh === 'zvycajne' && !dl.zvycajne) chyba(`${c}.mnozstvo`, `Dlaždica „${dl.nazov}“ nemá zvyčajné počty – „podľa zvyčajných počtov“ sa nedá použiť.`)
    if (vs.ak) overStav(vs.ak, `${c}.ak`)
  }
  def.rychleStarty.forEach((r, ri) =>
    r.vyskyty.forEach((vs, vi) => {
      const dl = podlaId.get(vs.dlazdica)
      if (dl) overVyskytStartu(dl, vs, `rychleStarty.${ri}.vyskyty.${vi}`)
    }),
  )

  def.kroky.forEach((k, ki) => {
    k.odporucania.forEach((o, oi) => {
      const c = `kroky.${ki}.odporucania.${oi}`
      if (o.vyskyt) {
        const dl = podlaId.get(o.vyskyt.dlazdica)
        if (dl) overVyskytStartu(dl, o.vyskyt, `${c}.vyskyt`)
      }
      ;(o.aj ?? []).forEach((vs, ai) => {
        const ca = `${c}.aj.${ai}`
        const dl = podlaId.get(vs.dlazdica)
        if (!dl) return void chyba(ca, `Odporúčanie pridáva neznámu dlaždicu „${vs.dlazdica}“.`)
        if (vs.dlazdica === o.dlazdica) chyba(ca, 'Odporúčanie pridáva túto dlaždicu už samo – „pridá aj“ má byť iná dlaždica.')
        overHodnoty(dl, Object.fromEntries(Object.entries(vs.parametre).filter(([, h]) => typeof h !== 'object')), `${ca}.parametre`)
        overNavrhStartu(dl, vs, ca)
        overVyskytStartu(dl, vs, ca)
      })
    })
  })

  def.kroky.forEach((k, ki) => {
    k.odporucania.forEach((o, oi) => {
      const c = `kroky.${ki}.odporucania.${oi}`
      if (o.vyskyt) {
        if (o.vyskyt.dlazdica !== o.dlazdica) chyba(`${c}.vyskyt`, 'Odporúčanie musí pridávať tú istú dlaždicu, ktorú odporúča.')
        const dl = podlaId.get(o.vyskyt.dlazdica)
        if (dl) {
          overHodnoty(dl, Object.fromEntries(Object.entries(o.vyskyt.parametre).filter(([, h]) => typeof h !== 'object')), `${c}.vyskyt.parametre`)
          overNavrhStartu(dl, o.vyskyt, `${c}.vyskyt`)
        }
      }
      const z = o.zKonfiguratora
      if (!z) return
      if (z.modul === def.modulKod) return void chyba(`${c}.zKonfiguratora`, 'Odporúčanie z iného konfigurátora musí odkazovať na iný konfigurátor.')
      if (!moznosti.zdroje) return
      const ina = moznosti.zdroje[z.modul]
      if (!ina) return void chyba(`${c}.zKonfiguratora`, `Konfigurátor „${z.modul}“ nemá dlaždice – odporúčanie by sa neukázalo.`)
      overStav(z.podmienka, `${c}.zKonfiguratora.podmienka`, {
        dlazdice: new Map(dlazdiceSCestou(ina).map((x) => [x.dl.id, x.dl])),
        kroky: new Set(ina.kroky.map((x) => x.id)),
        kde: ` v konfigurátore „${z.modul}“`,
      })
    })
  })

  const u = upozornenia.length > 0 ? { upozornenia } : {}
  return chyby.length > 0 ? { ok: false, chyby, ...u } : { ok: true, definicia: def, ...u }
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
