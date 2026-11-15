/**
 * Zod schémy entít rozpočtu a operácií. Slúžia na validáciu na klientovi aj na serveri a ako schémy nástrojov pre AI
 * (`z.toJSONSchema(operaciaSchema)`), preto má každé pole slovenský popis (`.describe`).
 *
 * Objekty sú striktné – neznáme pole je chyba. Čísla sú desatinné reťazce (`cisla.ts`).
 */
import { z } from '@/lib/zod'

import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'

import { schemaCisla } from './cisla'
import {
  konfigKlucSchema,
  kodMiestnostiSchema,
  konfigModuluSchema,
  miestnostSchema,
  vypocetMiestnostiSchema,
} from './schemy-konfiguratora'

// ---------------------------------------------------------------------------------------------------------------
// Identifikátory a texty
// ---------------------------------------------------------------------------------------------------------------

const RE_ID = /^[A-Za-z0-9_-]{1,100}$/
const RE_KOD_MODULU = /^[a-z0-9-]{1,80}$/
/** rovnaký tvar ako kód vo výraze výmery (lib/kalkulacia/vymery.ts) */
export const RE_KOD_VYMERY = /^[a-z_][a-z0-9_]{0,59}$/
const RE_DATUM = /^(\d{4})-(\d{2})-(\d{2})$/
/** UUID malými písmenami (id riadku v DB) – odkaz položky na cenník. */
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const idSchema = z
  .string()
  .regex(RE_ID, { error: 'Id smie obsahovať iba písmená bez diakritiky, číslice, „-“ a „_“ (najviac 100 znakov).' })

export const kodModuluSchema = z
  .string()
  .regex(RE_KOD_MODULU, { error: 'Kód modulu smie obsahovať iba malé písmená bez diakritiky, číslice a „-“.' })
  .describe('Kód modulu, napr. „stavba-praca“.')

export const kodVymerySchema = z
  .string()
  .regex(RE_KOD_VYMERY, {
    error: 'Kód výmery smie obsahovať iba malé písmená bez diakritiky, číslice a podčiarkovník a nesmie začínať číslicou.',
  })
  .describe('Kód výmery zákazky, napr. „steny“, „podlaha_laminat“.')

function text(max: number, popis: string) {
  return z.string().max(max, { error: `Text smie mať najviac ${max} znakov.` }).describe(popis)
}

function platnyDatum(x: string): boolean {
  const m = RE_DATUM.exec(x)
  if (!m) return false
  const datum = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return datum.toISOString().slice(0, 10) === x
}

const datumSchema = z
  .string()
  .refine(platnyDatum, { error: 'Dátum musí byť platný a v tvare RRRR-MM-DD, napr. „2027-03-01“.' })

const poradieSchema = z
  .number({ error: 'Poradie musí byť konečné číslo.' })
  .describe('Poradie (kľúč triedenia). Zvyčajne sa nevypĺňa – dopočíta sa z umiestnenia „za“.')

// ---------------------------------------------------------------------------------------------------------------
// Čísla
// ---------------------------------------------------------------------------------------------------------------

const mnozstvo = schemaCisla('mnozstvo', 'Množstvo v MJ (najviac 3 desatinné miesta), napr. „72.8“.')
const cena = (popis: string) => schemaCisla('cena', `${popis} v € bez DPH (najviac 4 desatinné miesta), napr. „6.493“.`)
const prirazka = (popis: string) =>
  schemaCisla('prirazka', `${popis} ako podiel, nie v percentách: „0.2“ = 20 % (najviac 10 desatinných miest).`)

// ---------------------------------------------------------------------------------------------------------------
// Entity
// ---------------------------------------------------------------------------------------------------------------

export const rezimCenySchema = z
  .enum(['inherit', 'own', 'fixed', 'list'])
  .describe(
    'Režim ceny: „inherit“ = nákup × (1 + prirážka modulu), „own“ = nákup × (1 + vlastná prirážka), ' +
      '„fixed“ = pevná predajná cena, „list“ = predaj je cenníková cena a nákup = cenník × (1 − rabat).',
  )

/** Odkaz položky na cenník (`katalog_polozka.id`); null = mimo cenníka. */
const katalogPolozkaIdSchema = z
  .string()
  .regex(RE_UUID, { error: 'Odkaz na cenník musí byť id položky cenníka (UUID malými písmenami).' })
  .nullable()

const poliaPolozky = {
  id: idSchema.describe('Id položky (jedinečné v celej zákazke; novej položke ho pridelí klient).'),
  sekciaId: idSchema.describe('Id sekcie modulu, do ktorej položka patrí.'),
  poradie: poradieSchema,
  predmet: text(500, 'Predmet (názov) položky, napr. „Stierkovanie stien“.'),
  mj: text(20, 'Merná jednotka: „m2“, „bm“, „m“, „ks“, „kpl“ …; prázdna = bez MJ.'),
  vykres: text(100, 'Označenie výkresu, napr. „02_01“; prázdne = bez výkresu.'),
  dodavatel: text(200, 'Dodávateľ; prázdne = bez dodávateľa.'),
  poznamka: text(4000, 'Poznámka k položke pre klienta.'),
  internaPoznamka: text(4000, 'Interná poznámka (klient ju neuvidí).'),
  mnozstvo: mnozstvo
    .nullable()
    .describe('Vlastné (ručne zadané) množstvo; null = bez množstva. Pri aktívnej väzbe na výmeru sa nepoužije.'),
  vazba: kodVymerySchema.nullable().describe('Kód výmery, na ktorú je množstvo naviazané; null = bez väzby.'),
  vazbaPrerusena: z
    .boolean()
    .describe('true = väzba je ručným prepísaním prerušená a platí vlastné množstvo; false = platí výmera.'),
  nakupMj: cena('Nákupná cena za MJ').nullable().describe('Nákupná cena za MJ v € bez DPH; null = bez ceny (nie 0).'),
  rezim: rezimCenySchema,
  vlastnaPrirazka: prirazka('Vlastná prirážka položky (režim „own“)').nullable(),
  pevnaCena: cena('Pevná predajná cena za MJ (režim „fixed“)').nullable(),
  cennikovaCena: cena('Cenníková cena za MJ (režim „list“), zároveň predaj').nullable(),
  rabat: schemaCisla('rabat', 'Rabat z cenníkovej ceny ako podiel 0 – 1: „0.12“ = 12 % (režim „list“).').nullable(),
  zapocitana: z.boolean().describe('false = položka je „mimo súčtu“: zobrazí sa, ale do súčtov nevstupuje.'),
  udaje: z
    .record(z.string().max(60), z.string().max(4000))
    .describe('Ďalšie údaje položky podľa hárku (miestnosť, výrobca, rozmer, kód produktu, popis …).'),
  // nepovinné s predvolenou hodnotou null: uložené AI návrhy, plány sprievodcu a rozpočty spred zavedenia cenníka
  // pole nemajú a musia prejsť bez zmeny (výstup schémy ho má vždy – typ `Polozka` ostáva povinný)
  katalogPolozkaId: katalogPolozkaIdSchema
    .default(null)
    .describe('Id položky cenníka, z ktorej položka vznikla; null alebo vynechané = mimo cenníka.'),
  // generovaný riadok dynamického konfigurátora; nepovinné (staré návrhy a plány ho nemajú) – null = ručná položka
  konfigKluc: konfigKlucSchema
    .nullable()
    .default(null)
    .describe('Kľúč generovaného riadku konfigurátora („výskyt:časť“); null alebo vynechané = ručná položka.'),
}

export const polozkaSchema = z.strictObject(poliaPolozky).describe('Položka rozpočtu.')

export const sekciaSchema = z
  .strictObject({
    id: idSchema.describe('Id sekcie (jedinečné v celej zákazke).'),
    nazov: text(200, 'Názov sekcie, napr. „Práce murárske“.'),
    poradie: poradieSchema,
  })
  .describe('Sekcia modulu.')

export const terminSchema = z
  .strictObject({
    rezim: z.enum(['dohoda', 'datumy']).describe('„dohoda“ = termín dohodou, „datumy“ = začiatok a ukončenie.'),
    od: datumSchema.nullable().describe('Začiatok (RRRR-MM-DD) alebo null.'),
    do: datumSchema.nullable().describe('Ukončenie (RRRR-MM-DD) alebo null.'),
    text: text(500, 'Voľný text termínu, napr. „cca. 5 týždňov“; ak nie je prázdny, zobrazí sa namiesto režimu.'),
  })
  .describe('Termín realizácie alebo dodania.')

export const platbaSchema = z
  .strictObject({
    podiel: schemaCisla('podiel', 'Podiel splátky zo sumy s DPH ako číslo 0 – 1: „0.5“ = 50 %.'),
    udalost: text(300, 'Kedy sa splátka platí, napr. „po podpise ZoD“.'),
  })
  .describe('Splátka.')

const poznamkySchema = z
  .array(text(4000, 'Text poznámky.'), { error: 'Poznámky musia byť zoznam textov.' })
  .max(50, { error: 'Modul smie mať najviac 50 poznámok.' })
  .describe('Poznámky modulu pre klienta (celý zoznam).')

const platbySchema = z
  .array(platbaSchema)
  .max(20, { error: 'Modul smie mať najviac 20 splátok.' })
  .describe('Platobné podmienky – celý zoznam splátok; súčet podielov má byť 1.')

export const vymeraSchema = z
  .strictObject({
    kod: kodVymerySchema,
    nazov: text(200, 'Názov výmery na obrazovke, napr. „Plocha stien“.'),
    mj: text(20, 'Merná jednotka výmery, zvyčajne „m2“.'),
    poradie: poradieSchema,
    hodnota: schemaCisla('vymera', 'Zadaná hodnota výmery (najviac 3 desatinné miesta).')
      .nullable()
      .describe('Zadaná hodnota výmery; null = bez hodnoty. Pri odvodenej výmere sa nepoužije.'),
    vyraz: text(500, 'Výraz z kódov iných výmer, napr. „steny + stropy - malba_zelena“.')
      .nullable()
      .describe('Výraz odvodenej výmery (+ − × /, zátvorky, čísla s čiarkou aj bodkou); null = zadaná výmera.'),
  })
  .describe('Výmera zákazky.')

export const modulSchema = z
  .strictObject({
    kod: kodModuluSchema,
    poradie: z.number(),
    nazov: text(200, 'Názov modulu.'),
    skupina: z.enum(['stavba', 'povrchy', 'interier', 'rezia']),
    zapnuty: z.boolean(),
    prirazka: prirazka('Prirážka modulu pre položky „inherit“'),
    sekcie: z.array(sekciaSchema),
    polozky: z.array(polozkaSchema),
    poznamky: poznamkySchema,
    termin: terminSchema,
    platby: platbySchema,
    konfig: konfigModuluSchema.nullable().default(null).describe('Voľby dynamického konfigurátora; null = modul bez volieb.'),
  })
  .describe('Modul (konfigurátor) rozpočtu.')

export const rozpocetSchema = z
  .strictObject({
    sadzbaDph: schemaCisla('sadzbaDph', 'Sadzba DPH zákazky ako podiel: „0.23“ = 23 %.'),
    prenesenieDanovejPovinnosti: z
      .boolean()
      .describe('Prenesenie daňovej povinnosti (§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.) → DPH 0 %.'),
    vymery: z.array(vymeraSchema),
    miestnosti: z.array(miestnostSchema).default(() => []).describe('Miestnosti verzie (krok 2).'),
    vypocetMiestnosti: vypocetMiestnostiSchema
      .default(() => ({ ...VYCHODZI_VYPOCET_MIESTNOSTI }))
      .describe('Konštanty výpočtu plôch (snímka verzie).'),
    moduly: z.array(modulSchema),
  })
  .describe('Celý rozpočet (verzia zákazky).')

// ---------------------------------------------------------------------------------------------------------------
// Operácie
// ---------------------------------------------------------------------------------------------------------------

const neprazdne = (o: object) => Object.keys(o).length > 0
const NEPRAZDNE = { error: 'Zmena neobsahuje žiadne pole.' }

const modulOp = kodModuluSchema.describe('Kód modulu, v ktorom je položka alebo sekcia.')

const za = (coho: string) =>
  idSchema
    .nullable()
    .optional()
    .describe(
      `Umiestnenie: id ${coho}, za ktorú sa vloží; null = na začiatok; vynechané = na koniec.`,
    )

export const polozkaZmenySchema = z
  .strictObject({
    // konfigKluc sa nemení: generovaný riadok vzniká a zaniká celý
    ...polozkaSchema.omit({ id: true, sekciaId: true, poradie: true, konfigKluc: true }).partial().shape,
    // bez predvolenej hodnoty: vynechaný odkaz sa nemení (default by ho pri každej úprave vynuloval)
    katalogPolozkaId: katalogPolozkaIdSchema
      .optional()
      .describe('Nový odkaz na položku cenníka; null = odpojiť od cenníka, vynechané = bez zmeny.'),
  })
  .refine(neprazdne, NEPRAZDNE)
  .describe('Polia položky, ktoré sa menia (iba tie, ktoré sa majú zmeniť).')

export const novaPolozkaSchema = polozkaSchema
  .omit({ sekciaId: true, poradie: true })
  .describe('Celá nová položka okrem sekcie a poradia (tie určuje umiestnenie).')

const polozkaUprav = z
  .strictObject({
    typ: z.literal('polozka.uprav'),
    modul: modulOp,
    id: idSchema.describe('Id existujúcej položky.'),
    zmeny: polozkaZmenySchema,
  })
  .describe('Zmení vybrané polia existujúcej položky.')

const polozkaPridaj = z
  .strictObject({
    typ: z.literal('polozka.pridaj'),
    modul: modulOp,
    sekciaId: idSchema.describe('Id sekcie, do ktorej sa položka pridá.'),
    za: za('položky v tej istej sekcii'),
    poradie: poradieSchema.optional(),
    polozka: novaPolozkaSchema,
  })
  .describe('Pridá novú položku do sekcie (id položky určí klient a nesmie sa v zákazke opakovať).')

const polozkaOdstran = z
  .strictObject({
    typ: z.literal('polozka.odstran'),
    modul: modulOp,
    id: idSchema.describe('Id odstraňovanej položky.'),
  })
  .describe('Odstráni položku.')

const polozkaPresun = z
  .strictObject({
    typ: z.literal('polozka.presun'),
    modul: modulOp,
    id: idSchema.describe('Id presúvanej položky.'),
    sekciaId: idSchema.describe('Id cieľovej sekcie toho istého modulu.'),
    za: za('položky v cieľovej sekcii'),
    poradie: poradieSchema.optional(),
  })
  .describe('Presunie položku v rámci modulu (do inej sekcie alebo na iné miesto).')

/** Hláška, keď operácia so sekciou dostane prázdny názov (alebo iba medzery). */
export const CHYBA_NAZVU_SEKCIE = 'Názov sekcie nesmie byť prázdny ani iba z medzier, napr. „Práce murárske“.'

/**
 * Názov sekcie v operácii `sekcia.pridaj` / `sekcia.uprav`: aspoň jeden znak okrem medzier. Celý rozpočet
 * (`sekciaSchema`) prázdny názov pripúšťa – načítaná zákazka (DB má predvolený prázdny názov) sa tak neodmietne;
 * nová sekcia ani premenovanie ho už nevytvoria. V JSON schéme pre AI je to `pattern: "\\S"`.
 */
const nazovSekcieOp = (popis: string) => text(200, popis).regex(/\S/, { error: CHYBA_NAZVU_SEKCIE }).describe(popis)

const sekciaPridaj = z
  .strictObject({
    typ: z.literal('sekcia.pridaj'),
    modul: modulOp,
    sekcia: sekciaSchema
      .omit({ poradie: true })
      .extend({ nazov: nazovSekcieOp('Názov sekcie, napr. „Práce murárske“ (nie prázdny).') })
      .describe('Nová sekcia (id určí klient).'),
    za: za('sekcie'),
    poradie: poradieSchema.optional(),
  })
  .describe('Pridá sekciu do modulu.')

const sekciaUprav = z
  .strictObject({
    typ: z.literal('sekcia.uprav'),
    modul: modulOp,
    id: idSchema.describe('Id sekcie.'),
    zmeny: z.strictObject({ nazov: nazovSekcieOp('Nový názov sekcie (nie prázdny).') }),
  })
  .describe('Premenuje sekciu.')

const sekciaOdstran = z
  .strictObject({
    typ: z.literal('sekcia.odstran'),
    modul: modulOp,
    id: idSchema.describe('Id sekcie; sekcia musí byť prázdna.'),
  })
  .describe('Odstráni prázdnu sekciu.')

export const vymeraZmenySchema = z
  .strictObject(vymeraSchema.omit({ kod: true, poradie: true }).partial().shape)
  .refine(neprazdne, NEPRAZDNE)
  .describe('Polia výmery, ktoré sa menia.')

const vymeraPridaj = z
  .strictObject({
    typ: z.literal('vymera.pridaj'),
    vymera: vymeraSchema.omit({ poradie: true }).describe('Nová výmera (kód sa v zákazke nesmie opakovať).'),
    za: kodVymerySchema
      .nullable()
      .optional()
      .describe('Umiestnenie: kód výmery, za ktorú sa vloží; null = na začiatok; vynechané = na koniec.'),
    poradie: poradieSchema.optional(),
  })
  .describe('Pridá výmeru zákazky.')

const vymeraUprav = z
  .strictObject({
    typ: z.literal('vymera.uprav'),
    kod: kodVymerySchema,
    zmeny: vymeraZmenySchema,
  })
  .describe('Zmení výmeru (hodnotu, výraz, názov alebo MJ). Kód sa meniť nedá.')

const vymeraOdstran = z
  .strictObject({
    typ: z.literal('vymera.odstran'),
    kod: kodVymerySchema,
  })
  .describe('Odstráni výmeru, ktorú nepoužíva žiadna väzba ani výraz.')

export const modulZmenySchema = z
  .strictObject({
    prirazka: prirazka('Prirážka modulu pre položky „inherit“'),
    zapnuty: z.boolean().describe('Modul je zapnutý (vstupuje do súčtov zákazky).'),
    poznamky: poznamkySchema,
    termin: terminSchema,
    platby: platbySchema,
  })
  .partial()
  .refine(neprazdne, NEPRAZDNE)
  .describe('Polia modulu, ktoré sa menia; poznámky, termín a platby sa nahrádzajú celé.')

const modulUprav = z
  .strictObject({
    typ: z.literal('modul.uprav'),
    modul: kodModuluSchema,
    zmeny: modulZmenySchema,
  })
  .describe('Zmení modul: prirážku, zapnutie, poznámky, termín alebo platby.')

export const rozpocetZmenySchema = z
  .strictObject({
    sadzbaDph: schemaCisla('sadzbaDph', 'Sadzba DPH zákazky ako podiel: „0.23“ = 23 %.'),
    prenesenieDanovejPovinnosti: z.boolean().describe('Prenesenie daňovej povinnosti → DPH 0 %.'),
  })
  .partial()
  .refine(neprazdne, NEPRAZDNE)
  .describe('Nastavenia zákazky, ktoré sa menia.')

const rozpocetUprav = z
  .strictObject({
    typ: z.literal('rozpocet.uprav'),
    zmeny: rozpocetZmenySchema,
  })
  .describe('Zmení sadzbu DPH alebo prenesenie daňovej povinnosti.')

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti a voľby dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §5.1)
// ---------------------------------------------------------------------------------------------------------------

const miestnostPridaj = z
  .strictObject({
    typ: z.literal('miestnost.pridaj'),
    miestnost: miestnostSchema.omit({ poradie: true }).describe('Nová miestnosť (kód sa vo verzii nesmie opakovať).'),
    za: kodMiestnostiSchema
      .nullable()
      .optional()
      .describe('Umiestnenie: kód miestnosti, za ktorú sa vloží; null = na začiatok; vynechané = na koniec.'),
    poradie: poradieSchema.optional(),
  })
  .describe('Pridá miestnosť verzie.')

export const miestnostZmenySchema = z
  .strictObject(miestnostSchema.omit({ kod: true, poradie: true }).partial().shape)
  .refine(neprazdne, NEPRAZDNE)
  .describe('Polia miestnosti, ktoré sa menia (kód sa nemení).')

const miestnostUprav = z
  .strictObject({ typ: z.literal('miestnost.uprav'), kod: kodMiestnostiSchema, zmeny: miestnostZmenySchema })
  .describe('Zmení názov, rozmery, dvere, okná alebo značky miestnosti.')

const miestnostOdstran = z
  .strictObject({ typ: z.literal('miestnost.odstran'), kod: kodMiestnostiSchema })
  .describe('Odstráni miestnosť (voľby si kód nechajú, generátor ho ignoruje).')

const konfigNastav = z
  .strictObject({
    typ: z.literal('konfig.nastav'),
    modul: kodModuluSchema,
    konfig: konfigModuluSchema.nullable().describe('Celé nové voľby modulu; null = modul bez volieb.'),
  })
  .describe('Nahradí voľby dynamického konfigurátora modulu.')

export const operaciaSchema = z
  .discriminatedUnion('typ', [
    polozkaUprav,
    polozkaPridaj,
    polozkaOdstran,
    polozkaPresun,
    sekciaPridaj,
    sekciaUprav,
    sekciaOdstran,
    vymeraPridaj,
    vymeraUprav,
    vymeraOdstran,
    modulUprav,
    rozpocetUprav,
    miestnostPridaj,
    miestnostUprav,
    miestnostOdstran,
    konfigNastav,
  ])
  .describe('Jedna operácia nad rozpočtom.')

export const TYPY_OPERACII = [
  'polozka.uprav',
  'polozka.pridaj',
  'polozka.odstran',
  'polozka.presun',
  'sekcia.pridaj',
  'sekcia.uprav',
  'sekcia.odstran',
  'vymera.pridaj',
  'vymera.uprav',
  'vymera.odstran',
  'modul.uprav',
  'rozpocet.uprav',
  'miestnost.pridaj',
  'miestnost.uprav',
  'miestnost.odstran',
  'konfig.nastav',
] as const

export const NAJVIAC_OPERACII = 2000

export const operacieSchema = z
  .array(operaciaSchema)
  .min(1, { error: 'Dávka musí obsahovať aspoň jednu operáciu.' })
  .max(NAJVIAC_OPERACII, { error: `Dávka smie obsahovať najviac ${NAJVIAC_OPERACII} operácií.` })
  .describe('Dávka operácií; aplikuje sa celá naraz alebo vôbec (každá operácia na stav po predchádzajúcej).')
