/**
 * Zod schémy miestností verzie a volieb dynamického konfigurátora (`Modul.konfig`) – docs/KONFIGURATOR-DYNAMICKY.md
 * §2.3, §3.8. Spoločné časti (voľby parametrov, podmienka výskytu) používa aj schéma definície
 * (lib/konfigurator/dynamicky/definicia.ts), aby vlastná voľba zákazky mala presne tvar voľby z definície.
 *
 * Zhodu s typmi lib/kalkulacia stráži `KontrolaSchem` (lib/operacie/typy.ts).
 */
import { z } from '@/lib/zod'

import type { PodmienkaPrace, PodmienkaVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { d } from '@/lib/kalkulacia/desatinne'

import { schemaCisla } from './cisla'

// ---------------------------------------------------------------------------------------------------------------
// Identifikátory
// ---------------------------------------------------------------------------------------------------------------

/** Id v definícii (krok, dlaždica, parameter, voľba, súčasť, člen); vlastné voľby a práce zákazky majú `x-<uuid>`. */
export const RE_ID_DEFINICIE = /^[a-z][a-zA-Z0-9_-]{0,59}$/
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** Kód miestnosti verzie: nové „m1“, „m2“ …; z importu aj „1.01“. */
export const RE_KOD_MIESTNOSTI = /^[A-Za-z0-9._-]{1,40}$/
/** Značka miestnosti a voľby („mokra“, „kupelna“, „farebna“). */
export const RE_ZNACKA = /^[a-z0-9-]{1,40}$/
/**
 * Kľúč prepisu ceny: `<dlazdica>`, `<dlazdica>.<parameter>.<volba>`, `<dlazdica>/<sucast>` alebo `k-<uuid položky
 * cenníka>` (definícia s `prepisPodlaPolozky` – cena platí pre položku v celom module; id dlaždice v tomto tvare
 * `overDefiniciu` zakáže). Rovnaká kópia je v lib/konfigurator/dynamicky/ulozenie.ts.
 */
export const RE_KLUC_PREPISU =
  /^(?:k-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z][a-zA-Z0-9_-]{0,59}(?:\.[a-z][a-zA-Z0-9_-]{0,59}\.[a-z][a-zA-Z0-9_-]{0,59}|\/[a-z][a-zA-Z0-9_-]{0,59})?)$/
/** Kľúč prepisu ceny položky cenníka (`k-<uuid>`). */
export const RE_KLUC_POLOZKY = /^k-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** Kľúč vlastných volieb: `<dlazdica>.<parameter>`. */
const RE_KLUC_VOLIEB = /^[a-z][a-zA-Z0-9_-]{0,59}\.[a-z][a-zA-Z0-9_-]{0,59}$/
const RE_DATUM = /^\d{4}-\d{2}-\d{2}$/
const RE_FARBA = /^#[0-9a-fA-F]{6}$/

export const idDefinicieSchema = z
  .string()
  .regex(RE_ID_DEFINICIE, {
    error: 'Id smie obsahovať iba písmená bez diakritiky, číslice, „-“ a „_“, musí začínať malým písmenom (najviac 60 znakov).',
  })

export const uuidSchema = z.string().regex(RE_UUID, { error: 'Odkaz musí byť UUID malými písmenami.' })

export const kodMiestnostiSchema = z
  .string()
  .regex(RE_KOD_MIESTNOSTI, {
    error: 'Kód miestnosti smie obsahovať iba písmená bez diakritiky, číslice, „.“, „-“ a „_“ (najviac 40 znakov).',
  })
  .describe('Kód miestnosti verzie, napr. „m1“.')

export const znackaSchema = z
  .string()
  .regex(RE_ZNACKA, { error: 'Značka smie obsahovať iba malé písmená bez diakritiky, číslice a „-“ (najviac 40 znakov).' })

export const farbaSchema = z.string().regex(RE_FARBA, { error: 'Farba musí byť v tvare #RRGGBB.' })

function text(max: number, popis: string) {
  return z.string().max(max, { error: `Text smie mať najviac ${max} znakov.` }).describe(popis)
}

const mnozstvo = (popis: string) => schemaCisla('mnozstvo', popis)
/** kladné množstvo (spotreba, veľkosť balenia – delí sa ním) */
export const kladneMnozstvo = (popis: string) =>
  schemaCisla('mnozstvo', popis).refine((x) => !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(x) || d(x).gt(0), { error: 'Číslo musí byť väčšie ako 0.' })
/** percento 0 – 100 (rezerva výskytu, rezerva pravidla súčasti) */
export const percentoSchema = schemaCisla('mnozstvo', 'Percento 0 – 100.').refine((x) => !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(x) || d(x).lte(100), {
  error: 'Percento smie byť najviac 100.',
})
/** aspoň jeden znak okrem medzier */
export const neprazdny = (x: string) => /\S/.test(x)
const cena = (popis: string) => schemaCisla('cena', popis)

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti verzie
// ---------------------------------------------------------------------------------------------------------------

const pocetKusov = (popis: string) =>
  z
    .number({ error: 'Počet musí byť celé číslo.' })
    .int({ error: 'Počet musí byť celé číslo.' })
    .min(0, { error: 'Počet nesmie byť záporný.' })
    .max(99, { error: 'Počet smie byť najviac 99.' })
    .describe(popis)

export const miestnostSchema = z
  .strictObject({
    kod: kodMiestnostiSchema,
    nazov: text(200, 'Názov miestnosti, napr. „Kúpeľňa“.'),
    poradie: z.number({ error: 'Poradie musí byť konečné číslo.' }).describe('Poradie miestnosti (kľúč triedenia).'),
    dlzka: mnozstvo('Dĺžka miestnosti v m.').nullable(),
    sirka: mnozstvo('Šírka miestnosti v m.').nullable(),
    vyska: mnozstvo('Výška miestnosti v m; null = predvolená výška.').nullable(),
    dvere: pocetKusov('Počet dverí.'),
    okna: pocetKusov('Počet okien.'),
    znacky: z.array(znackaSchema).max(20, { error: 'Miestnosť smie mať najviac 20 značiek.' }).describe('Značky miestnosti.'),
  })
  .describe('Miestnosť verzie zákazky.')

export const vypocetMiestnostiSchema = z
  .strictObject({
    plochaDveri: mnozstvo('Plocha jedných dverí v m².'),
    plochaOkna: mnozstvo('Plocha jedného okna v m².'),
    sirkaDveri: mnozstvo('Šírka dverí v m.'),
    vyskaDveri: mnozstvo('Výška dverí v m.'),
    vyskaMiestnosti: mnozstvo('Predvolená výška miestnosti v m.'),
  })
  .describe('Konštanty výpočtu plôch miestností.')

// ---------------------------------------------------------------------------------------------------------------
// Spoločné s definíciou: podmienka výskytu a voľby parametrov
// ---------------------------------------------------------------------------------------------------------------

export const podmienkaVyskytuSchema: z.ZodType<PodmienkaVyskytu> = z.lazy(() =>
  z.union([
    z.strictObject({ parameter: idDefinicieSchema, je: z.array(idDefinicieSchema).min(1).max(50) }),
    z.strictObject({ parameter: idDefinicieSchema, znacka: znackaSchema }),
    z.strictObject({ parameter: idDefinicieSchema, zapnuty: z.boolean() }),
    z.strictObject({ nie: podmienkaVyskytuSchema }),
    z.strictObject({ vsetky: z.array(podmienkaVyskytuSchema).min(1).max(20) }),
    z.strictObject({ niektora: z.array(podmienkaVyskytuSchema).min(1).max(20) }),
  ]),
)

/** Podmienka nad výskytom práce zdroja (skupina materiálu): parametre práce alebo zapnutá súčasť práce. */
export const podmienkaPraceSchema: z.ZodType<PodmienkaPrace> = z.lazy(() =>
  z.union([
    z.strictObject({ parameter: idDefinicieSchema, je: z.array(idDefinicieSchema).min(1).max(50) }),
    z.strictObject({ parameter: idDefinicieSchema, znacka: znackaSchema }),
    z.strictObject({ parameter: idDefinicieSchema, zapnuty: z.boolean() }),
    z.strictObject({ sucast: idDefinicieSchema, zapnuta: z.boolean() }),
    z.strictObject({ nie: podmienkaPraceSchema }),
    z.strictObject({ vsetky: z.array(podmienkaPraceSchema).min(1).max(20) }),
    z.strictObject({ niektora: z.array(podmienkaPraceSchema).min(1).max(20) }),
  ]),
)

export const poliaVolby = {
  id: idDefinicieSchema,
  nazov: text(120, 'Názov voľby (čip).').refine(neprazdny, { error: 'Názov voľby nesmie byť prázdny.' }),
  kratko: text(60, 'Krátky text do popisu výskytu.').nullable(),
  nazovVRiadku: text(200, 'Text voľby v názve riadku.').nullable(),
  neutralna: z.boolean(),
  znacky: z.array(znackaSchema).max(20),
}

export const volbaCenySchema = z.strictObject({
  ...poliaVolby,
  katalog: uuidSchema.nullable(),
  rozmer: z.strictObject({ a: mnozstvo('Rozmer a v cm.'), b: mnozstvo('Rozmer b v cm.') }).nullable(),
  /** variant materiálu: spotreba na jednotku základu (prepíše pravidlo spotreby) */
  spotreba: kladneMnozstvo('Spotreba variantu materiálu.').optional(),
  /** variant materiálu: veľkosť balenia */
  balenie: kladneMnozstvo('Veľkosť balenia variantu materiálu.').optional(),
})
export const volbaPriplatkuSchema = z.strictObject({ ...poliaVolby, percento: schemaCisla('mnozstvo', 'Príplatok v %.') })
export const volbaVyskySchema = z.strictObject({ ...poliaVolby, vyska: mnozstvo('Výška v m; null = po strop.').nullable() })
export const volbaInfoSchema = z.strictObject(poliaVolby)

// ---------------------------------------------------------------------------------------------------------------
// Voľby zákazky (Modul.konfig)
// ---------------------------------------------------------------------------------------------------------------

const hodnotaParametraSchema = z.union([z.string().max(500, { error: 'Hodnota smie mať najviac 500 znakov.' }), z.boolean()])

/**
 * Id výskytu (UUID od klienta, v testoch „v01“) – základ `konfigKluc`. Nesmie začínať „k-“: tvar `k-<uuid>:<sekcia>`
 * má zlúčený riadok (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4) – kľúč výskytu by sa s ním mohol zraziť.
 */
export const idVyskytuSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,100}$/, { error: 'Id výskytu smie obsahovať iba písmená bez diakritiky, číslice, „-“ a „_“.' })
  .refine((x) => !x.startsWith('k-'), { error: 'Id výskytu nesmie začínať „k-“ (tvar zlúčeného riadku).' })

/** Počet kusov v rozmiestnení: celé číslo `min` – 9 999 (desatinný reťazec bez desatinnej časti). */
const kusy = (min: 0 | 1, popis: string) =>
  z
    .string()
    .regex(/^\d{1,4}$/, { error: 'Počet kusov musí byť celé číslo 0 – 9 999.' })
    .refine((x) => Number(x) >= min, { error: 'Počet kusov v miestnosti musí byť aspoň 1.' })
    .describe(popis)

/**
 * Deliteľ „jeden na každé N“ / „jedno vystačí na 15 m²“ / „lišta má 2,4 m“: kladné číslo do 999 s najviac 3 desatinnými
 * miestami (desatinný reťazec; celé 1 – 999 ostávajú platné – docs/KONFIGURATOR-PODLAHA.md §2.4). Celé číslo pri
 * kusoch stráži akcia (`nastavCisloSucasti`) a `overDefiniciu`.
 */
export const delitelSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,2})(?:\.\d{1,3})?$/, { error: 'Deliteľ musí byť kladné číslo do 999 (najviac 3 desatinné miesta).' })
  .refine((x) => !/^\d+(?:\.\d+)?$/.test(x) || d(x).gt(0), { error: 'Deliteľ musí byť kladné číslo do 999 (najviac 3 desatinné miesta).' })
  .describe('Deliteľ – jeden na každé N.')

/** Kusy výskytu po miestnostiach (zdroj `kusyVMiestnostiach`): kód miestnosti → počet a „Inde“. */
export const rozmiestnenieSchema = z.strictObject({
  miestnosti: z
    .record(kodMiestnostiSchema, kusy(1, 'Počet kusov v miestnosti.'))
    .refine((x) => Object.keys(x).length <= 200, { error: 'Výskyt smie mať kusy najviac v 200 miestnostiach.' }),
  inde: kusy(0, 'Počet kusov bez miestnosti („Inde“).'),
})

export const vyskytSchema = z.strictObject({
  id: idVyskytuSchema,
  parametre: z.record(idDefinicieSchema, hodnotaParametraSchema),
  miestnosti: z.array(kodMiestnostiSchema).max(200),
  vlastne: mnozstvo('Vlastné množstvo výskytu.').nullable(),
  kusy: mnozstvo('Počet kusov.').nullable(),
  rozmer: z.strictObject({ dlzka: mnozstvo('Dĺžka v m.'), vyska: mnozstvo('Výška v m.') }).nullable(),
  sucasti: z.record(
    idDefinicieSchema,
    z.strictObject({
      zapnuta: z.boolean().optional(),
      mnozstvo: mnozstvo('Množstvo súčasti.').optional(),
      /** „Ako sa to ráta“: kľúč = id voľby variantu, „-“ = súčasť bez variantu */
      ako: z
        .record(
          z.union([idDefinicieSchema, z.literal('-')]),
          z.strictObject({ spotreba: kladneMnozstvo('Spotreba.').optional(), balenie: kladneMnozstvo('Veľkosť balenia.').optional() }),
        )
        .optional(),
      /** „4 m na kus“ – množstvo na kus v zákazke (prepis `hlavne.krat`) */
      krat: kladneMnozstvo('Množstvo na kus.').optional(),
      /** „1 na každé [5]“ – deliteľ v zákazke (prepis `kusyDlazdic.delitel` alebo `hlavne.delitel`) */
      delitel: delitelSchema.optional(),
      /** „+ [5] %“ – rezerva v zákazke (prepis `hlavne.rezerva`) */
      rezerva: percentoSchema.optional(),
    }),
  ),
  /** kusy po miestnostiach (zdroj `kusyVMiestnostiach`) */
  rozmiestnenie: rozmiestnenieSchema.optional(),
  /** hlavný riadok sa neráta („podlahu kupuje klient“) – docs/KONFIGURATOR-PODLAHA.md §2.4 */
  hlavnyVypnuty: z.literal(true).optional(),
  /** odvodené množstvo: kódy miestností, ktoré sa nerátajú (lišty bez Chodby) */
  vynechane: z.array(kodMiestnostiSchema).max(200).optional(),
  /** zdroj `plochyPrace`: id výskytov práce zdrojového konfigurátora, ktorých m² výskyt ráta (docs/KONFIGURATOR-SANITA.md J-N1-1) */
  plochy: z.array(idVyskytuSchema).max(200, { error: 'Výskyt smie mať najviac 200 plôch.' }).optional(),
})

const stavDlazdiceSchema = z.strictObject({
  zapnuta: z.boolean(),
  vyskyty: z.array(vyskytSchema).max(200, { error: 'Dlaždica smie mať najviac 200 výskytov.' }),
})

export const zdrojVlastnejPraceSchema = z.union([
  z.literal('kusy'),
  z.literal('rucne'),
  /** kusy výskytu veci (`VlastnaDlazdica.vyskyt`) */
  z.literal('kusyVeci'),
  z.strictObject({ velicina: z.enum(['podlaha', 'steny', 'strop', 'obvod']) }),
])

export const vlastnaDlazdicaSchema = z.strictObject({
  id: idDefinicieSchema,
  krok: idDefinicieSchema,
  nazov: text(500, 'Názov vlastnej práce.').refine(neprazdny, { error: 'Názov práce nesmie byť prázdny.' }),
  mj: text(20, 'Merná jednotka.'),
  katalog: uuidSchema.nullable(),
  mnozstvo: zdrojVlastnejPraceSchema,
  /** „+ Vlastný materiál“ vnútri skupiny materiálu (id dlaždice skupiny) alebo dlaždica veci */
  skupina: idDefinicieSchema.optional(),
  /** „+ Vlastná položka“ vnútri editora veci: id výskytu, ktorému riadok patrí */
  vyskyt: idVyskytuSchema.optional(),
})

export const snimkaCenySchema = z.strictObject({
  nakupMj: cena('Nákup / MJ').nullable(),
  cennikovaCena: cena('Cenníková cena / MJ').nullable(),
  rabat: schemaCisla('rabat', 'Rabat ako podiel 0 – 1.').nullable(),
  platnostOd: z.string().regex(RE_DATUM, { error: 'Dátum musí byť v tvare RRRR-MM-DD.' }).nullable(),
  priklad: z.boolean(),
  /** predaj / MJ položky s vlastnou cenou (iba definícia s `predajZCennika`) */
  predaj: cena('Predaj / MJ položky s vlastnou cenou').optional(),
  /** názov položky cenníka z času výberu (iba položky, ktorých názov ide do riadku materiálu) */
  nazov: z.string().max(500, { error: 'Názov smie mať najviac 500 znakov.' }).optional(),
  /** údaje položky cenníka z času výberu (iba definícia s `udajeDoRiadku`) – rovnaký tvar ako `polozka.udaje` */
  udaje: z.record(z.string().max(60), z.string().max(4000)).optional(),
})

export const prepisCenySchema = z.strictObject({
  predajMj: cena('Predaj / MJ pred príplatkom'),
  nakupMj: cena('Nákup / MJ pred príplatkom').nullable(),
})

export const konfigModuluSchema = z
  .strictObject({
    definiciaId: uuidSchema.describe('Pripnutá revízia definície konfigurátora.'),
    dlazdice: z.record(idDefinicieSchema, stavDlazdiceSchema),
    vlastneVolby: z.record(
      z.string().regex(RE_KLUC_VOLIEB, { error: 'Kľúč vlastných volieb má tvar „dlaždica.parameter“.' }),
      z.array(z.union([volbaCenySchema, volbaPriplatkuSchema, volbaVyskySchema])).max(100),
    ),
    vlastneDlazdice: z.array(vlastnaDlazdicaSchema).max(200),
    prepisyCien: z.record(
      z.string().regex(RE_KLUC_PREPISU, { error: 'Kľúč prepisu ceny má tvar „dlaždica“, „dlaždica.parameter.voľba“, „dlaždica/súčasť“ alebo „k-<položka cenníka>“.' }),
      prepisCenySchema,
    ),
    ceny: z.record(uuidSchema, snimkaCenySchema),
    /** potrebný výkon na m³ v tejto zákazke (kolo k25 R7); chýba = predvolené z definície */
    vykonNaM3: kladneMnozstvo('Potrebný výkon na m³ (W) pre celý konfigurátor.').optional(),
  })
  .describe('Voľby dynamického konfigurátora v module zákazky.')

/** Kľúč generovaného riadku: `<výskyt>:hl` | `<výskyt>:<súčasť>` (rovnaký CHECK ako v DB). */
export const RE_KONFIG_KLUC = /^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$/

export const konfigKlucSchema = z
  .string()
  .regex(RE_KONFIG_KLUC, { error: 'Kľúč generovaného riadku má tvar „výskyt:časť“.' })
  .describe('Kľúč generovaného riadku konfigurátora; null = ručná položka.')

