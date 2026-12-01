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
import { normalizujSlovo } from '@/lib/kalkulacia/konfigurator/zakazka'
import { MODULY } from '@/lib/moduly'
import {
  delitelSchema,
  farbaSchema,
  idDefinicieSchema,
  kladneMnozstvo,
  kodModuluSchema,
  mapaChyb,
  podmienkaPraceSchema,
  percentoSchema,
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
    /**
     * `ak` = aspoň jeden výskyt dlaždice (vec s kusmi) spĺňa podmienku nad svojimi voľbami; `sMiestnostou` = taký výskyt
     * má miestnosť alebo vlastné množstvo
     */
    z.strictObject({ dlazdica: id, ak: podmienkaVyskytuSchema.optional(), sMiestnostou: z.literal(true).optional() }),
    z.strictObject({ krok: id }),
    z.strictObject({ nie: podmienkaStavuSchema }),
    z.strictObject({ vsetky: z.array(podmienkaStavuSchema).min(1).max(20) }),
    z.strictObject({ niektora: z.array(podmienkaStavuSchema).min(1).max(20) }),
  ]),
)

const vyberMiestnostiSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('vsetky') }),
  z.strictObject({ druh: z.literal('ziadne') }),
  /** `okrem` = miestnosť nemá žiadnu z týchto značiek (izby: `izba` okrem `mokra`, `kuchyna`) */
  z.strictObject({ druh: z.literal('soZnackou'), znacky: z.array(znackaSchema).min(1).max(20), okrem: z.array(znackaSchema).min(1).max(20).optional() }),
  z.strictObject({ druh: z.literal('bezZnaciek'), znacky: z.array(znackaSchema).min(1).max(20) }),
  z.strictObject({ druh: z.literal('prvaSoZnackou'), znacka: znackaSchema }),
])

/** Miesto prvého kusu; `okrem` = miestnosť so značkou bez týchto značiek („izba“ okrem obývačky – J-N2-3 = J-N5-2). */
const miestoKusuSchema = z.union([
  z.strictObject({ znacka: znackaSchema, okrem: z.array(znackaSchema).min(1).max(20).optional() }),
  z.strictObject({ okno: z.literal(true) }),
  z.strictObject({ kazda: z.literal(true) }),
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
  z.strictObject({
    druh: z.literal('odvodene'),
    /** `dvere` = súčet dverí miestností (lišta pri dverách, J-N1-3) */
    velicina: z.enum(['obvod', 'obvodBezDveri', 'pocetMiestnosti', 'dvere']),
    zDlazdice: id,
    /** počet miestností o `menej` menší (prechodové lišty: o jednu menej) */
    menej: cele(0, 99, 'Počet').optional(),
    /** vety pri návrhu („o jednu menej než miestností s novou podlahou“, „Jedna miestnosť – …“) */
    popis: text(160).optional(),
    popisJedna: text(160).optional(),
    /** ďalšie dlaždice do zjednotenia miestností (silikón z dlažby aj obkladu, J-N1-3) */
    aj: z.array(id).min(1).max(10).optional(),
  }),
  z.strictObject({ druh: z.literal('zPrace'), modul: kodModuluSchema, dlazdica: id, ak: podmienkaPraceSchema.nullable() }),
  z.strictObject({ druh: z.literal('kusyVMiestnostiach'), predvolene: z.array(miestoKusuSchema).max(10) }),
  /** plochy práce iného konfigurátora (dlažba 09 nad pokládkou 01, J-N1-1) */
  z.strictObject({ druh: z.literal('plochyPrace'), modul: kodModuluSchema, dlazdica: id, ak: podmienkaPraceSchema.nullable() }),
])

const pravidloRozsahuSchema = z.strictObject({
  podla: z.enum(['dlhsiaStrana', 'kratsiaStrana', 'plocha']),
  pasma: z.array(z.strictObject({ do: cislo.nullable(), katalog: uuidSchema.nullable(), popis: text(120) })).min(1).max(20),
})

const vlastnaVolbaDefSchema = z.strictObject({
  druh: z.enum(['nazovCena', 'rozmer', 'percento', 'vyska', 'material']),
  text: neprazdny(60),
  znacky: z.array(znackaSchema).max(20),
  /** vzor v poli názvu („napr. Šatník podľa výkresu“, J-N5-8) */
  placeholder: text(80).optional(),
})

/** Voľba podľa plochy miestnosti pri kladení kusov veci (výkon klimatizácie, J-N2-2; objem a výkon – kolo k25, R7). */
const volbaPodlaPlochySchema = z.strictObject({
  velicina: z.enum(['podlaha', 'objem', 'vykon']),
  pasma: z.array(z.strictObject({ do: cislo.nullable(), volba: id })).min(1).max(10),
})

/** Polia údajov riadku, do ktorých smie ísť text výskytu (J-N5-1) – polia cenníka bez miestnosti. */
const POLIA_UDAJA = ['vyrobca', 'popis', 'typ', 'orientacia', 'rozmer', 'kodProduktu', 'profesia'] as const

const zakladParametra = { id, nazov: neprazdny(120), podmienka: podmienkaVyskytuSchema.nullable() }

/** Čipy návrhov pri čísle v zákazke („novostavba 25“, kolo k25) – nič predoznačené. */
const navrhyCislaSchema = z
  .array(z.strictObject({ hodnota: cislo, popis: neprazdny(40) }))
  .min(1)
  .max(10)

const parameterSchema = z.discriminatedUnion('typ', [
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('cena'),
    volby: z.array(volbaCenySchema).max(50),
    predvolena: id.nullable(),
    pravidlo: pravidloRozsahuSchema.nullable(),
    ukazCenu: z.boolean(),
    vlastna: vlastnaVolbaDefSchema.nullable(),
    /** voľba podľa plochy miestnosti pri kladení kusov */
    podlaPlochy: volbaPodlaPlochySchema.optional(),
    /** cena čipu = cena celého kusu s touto voľbou (J-N5-7) */
    cenaPriCipe: z.literal('kus').optional(),
    /** voľby sa dajú povedať agentovi (J-N3-6) */
    vPrikaze: z.literal(true).optional(),
    /** nový výskyt bez zvolenej voľby – nič predoznačené (N5 §2.4) */
    bezPredvolenej: z.literal(true).optional(),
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
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('info'),
    volby: z.array(volbaInfoSchema).max(50),
    predvolena: id.nullable(),
    /** voľba podľa plochy miestnosti pri kladení kusov */
    podlaPlochy: volbaPodlaPlochySchema.optional(),
  }),
  z.strictObject({ ...zakladParametra, typ: z.literal('prepinac'), kratko: neprazdny(60) }),
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('cislo'),
    jednotka: text(20),
    predvolene: cislo,
    popis: text(200),
    /** rozsah pri poli v zákazke („3 – 8 cm“, kolo k25 R5) – mimo sa ráta so zadaným číslom a ukáže sa upozornenie */
    min: cislo.optional(),
    max: cislo.optional(),
    /** čipy pri poli (nič predoznačené) */
    navrhy: navrhyCislaSchema.optional(),
  }),
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('text'),
    placeholder: text(200),
    /** text výskytu do údajov riadkov (dekor do „Materiál / popis“, J-N5-1) */
    udaj: z.strictObject({ pole: z.enum(POLIA_UDAJA), sucasti: z.array(id).min(1).max(20).optional() }).optional(),
  }),
  z.strictObject({ ...zakladParametra, typ: z.literal('farba'), predvolena: farbaSchema }),
  z.strictObject({
    ...zakladParametra,
    typ: z.literal('rezerva'),
    volby: z.array(volbaPriplatkuSchema).max(10),
    predvolena: id.nullable(),
    /** čip „vlastná“ s poľom % (výskyt smie mať vlastné percento 0 – 100) */
    vlastna: z.strictObject({ text: neprazdny(40) }).optional(),
  }),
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
  z.strictObject({
    druh: z.literal('hlavne'),
    krat: kladneMnozstvo('Počet na kus.').optional(),
    /** rezerva v % (lišty + 5 %) a deliteľ (lišta má 2,4 m) – ⌈r2(hlavné × (1 + rezerva)) ÷ deliteľ⌉ */
    rezerva: percentoSchema.optional(),
    delitel: delitelSchema.optional(),
    /** „lišta má“ */
    textDelitela: neprazdny(60).optional(),
    /** ešte × hodnota číselného parametra dlaždice (dĺžka trasy na kus, dĺžka linky – J-N2-1 = J-N5-3) */
    zParametra: id.optional(),
  }),
  z.strictObject({ druh: z.literal('cleny'), cleny: z.array(id).min(1).max(20) }),
  z.strictObject({
    druh: z.literal('kusyDlazdic'),
    znacka: znackaSchema,
    tvary: z.tuple([neprazdny(40), neprazdny(40), neprazdny(40)]),
    /**
     * „jeden na každé 4“ / „jedno vystačí na 15 m²“ – počet ⌈N ÷ deliteľ⌉ (nahor); kladnosť a celé číslo pri kusoch
     * stráži `overDefiniciu` (§2.5 bod 3 – plocha smie mať desatinný deliteľ)
     */
    delitel: cislo.optional(),
    /** N = riadky súčastí so značkou, ktoré naozaj vznikli */
    zRiadkov: z.literal(true).optional(),
    /** iba výskyty dlaždíc so značkou, ktorých voľby spĺňajú podmienku (podložka iba pod podlahy, ktoré ju potrebujú) */
    ak: podmienkaVyskytuSchema.optional(),
    /** „jedno vystačí na“ (chýba = „1 na každé“) */
    textDelitela: neprazdny(60).optional(),
    /** veta pri výskyte, ktorý podmienku nespĺňa („má podložku v sebe“) */
    textMimo: neprazdny(80).optional(),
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
            z.strictObject({ druh: z.literal('soZnackou'), znacky: z.array(znackaSchema).min(1).max(20), okrem: z.array(znackaSchema).min(1).max(20).optional() }),
            z.strictObject({ druh: z.literal('bezZnaciek'), znacky: z.array(znackaSchema).min(1).max(20) }),
          ])
          .nullable(),
      }),
      /** raster z rozmerov miestnosti (SDK strop – rady, dĺžka radov, body závesov; kolo k25 R6), rozmery v m */
      z.strictObject({
        druh: z.literal('raster'),
        smer: z.enum(['dlhsia', 'kratsia']),
        rozostup: kladneMnozstvo('Rozostup radov v m.'),
        odSteny: kladneMnozstvo('Odstup prvého a posledného radu od steny v m.'),
        meria: z.enum(['dlzka', 'rady', 'body']),
        rozostupBodov: kladneMnozstvo('Rozostup bodov (závesov) v rade v m.').optional(),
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
          /** číslo pri práci – hodnota číselného parametra výskytu práce (hrúbka poteru, kolo k25 R5) */
          z.strictObject({ druh: z.literal('cisloPrace'), parameter: id, jednotka: text(20) }),
        ]),
      )
      .max(5),
    navyse: cislo.nullable(),
    zaVyskyt: z.boolean(),
    rezerva: z.boolean(),
    balenie: kladneMnozstvo('Veľkosť balenia.').nullable(),
    odporucane: z.array(z.strictObject({ volba: id, ak: podmienkaPraceSchema, text: neprazdny(120) })).max(10),
    /** riadok v jednotke spotreby (bm, kg) z celých balení – iba s balením (kolo k25 R4) */
    riadokV: z.literal('jednotke').optional(),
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
  /** súčasť nesie dlaždicu bez hlavného riadku (✕ v rozpočte odoberie výskyt) */
  hlavna: z.literal(true).optional(),
})

const odpocetSchema = z.strictObject({
  ak: podmienkaVyskytuSchema.nullable(),
  clen: id,
  odcitaj: z.strictObject({ dlazdica: id, ak: podmienkaVyskytuSchema.nullable(), cleny: z.array(id).min(1).max(20) }),
  popis: text(60),
})

const hodnotaParametraSchema = z.union([text(500), z.boolean()])

/** Výber miestností návrhu „Naraz:“ – výber ako pri dlaždici alebo podľa prepojenia na iný konfigurátor. */
const navrhMiestnostiSchema = z.strictObject({
  id,
  text: neprazdny(80),
  vyber: z.union([vyberMiestnostiSchema, z.strictObject({ druh: z.literal('podlaPrepojenia') })]),
  /** tvary pre agenta („izby“, „izieb“) */
  slova: z.array(neprazdny(80)).max(10).optional(),
})

const prepojenieSchema = z.strictObject({
  modul: kodModuluSchema,
  dlazdica: id,
  /** parameter s voľbami tam; chýba = voľba tam sa neberie (iba s `parameter`) */
  podla: id.optional(),
  /** parameter tu; chýba = vec bez voľby (mapovanie prázdne) */
  parameter: id.optional(),
  /** voľba tam → voľba tu; null = nenavrhovať */
  volby: z.record(id, id.nullable()),
  /** voľba tu podľa značky miestnosti pre voľby tam bez mapovania (J-N4-2) */
  podlaMiestnosti: z.array(z.strictObject({ znacka: znackaSchema, volba: id })).min(1).max(20).optional(),
  inak: id.nullable(),
  /** pevné parametre navrhnutého výskytu tu (J-N1-4) */
  parametre: z.record(id, hodnotaParametraSchema).optional(),
  veta: neprazdny(200),
  tlacidlo: neprazdny(80),
  frazy: z.array(neprazdny(120)).max(10).optional(),
})

/** Čo z iného konfigurátora stačí, aby sa dlaždica hodila (J-N6-1) – začiatky slov predmetu / sekcie. */
const obsahModuluSchema = z.strictObject({
  modul: kodModuluSchema,
  predmet: z.array(neprazdny(40)).min(1).max(10).optional(),
  sekcia: z.array(neprazdny(40)).min(1).max(10).optional(),
  okrem: z.array(neprazdny(40)).min(1).max(10).optional(),
  co: neprazdny(60),
})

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
  /** do 40 – 17 Klimatizácie má veci s 29 a 31 súčasťami (docs/KONFIGURATOR-KLIMATIZACIE.md §2.2) */
  sucasti: z.array(sucastSchema).max(40),
  nazovRiadku: sablonaSchema,
  opakovanie: z.strictObject({ pridatText: neprazdny(60) }).nullable(),
  skupinaMiestnosti: id.nullable(),
  odpocty: z.array(odpocetSchema).max(20),
  navrhMnozstva: z
    .strictObject({
      text: neprazdny(60),
      velicina: z.enum(['okna', 'dvere', 'miestnostiSoZnackou', 'miestnostiSOknom', 'miestnostiSDverami']),
      znacka: znackaSchema.nullable(),
      /** pri návrhu so značkou: miestnosti bez týchto značiek (J-N2-3) */
      okrem: z.array(znackaSchema).min(1).max(20).optional(),
      /** koncovky príkazu pre agenta („do kazdej izby“, J-N3-4) */
      slova: z.array(neprazdny(80)).max(10).optional(),
    })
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
  /** výskyty ako karty volieb cenového parametra („Pridané podlahy“) */
  kartyVolieb: z.strictObject({ parameter: id, nadpis: neprazdny(80) }).optional(),
  /** návrhy „Naraz:“ v bloku výskytu */
  navrhyMiestnosti: z.array(navrhMiestnostiSchema).max(10).optional(),
  /** návrh výskytov z iného konfigurátora */
  prepojenie: prepojenieSchema.optional(),
  /** tiché vety v bloku výskytu podľa jeho voľby (bez `ak` vždy), s odkazom na iný konfigurátor (J-N5-5) */
  poznamky: z
    .array(
      z.strictObject({
        ak: podmienkaVyskytuSchema.optional(),
        text: neprazdny(200),
        kym: podmienkaStavuSchema.optional(),
        odkaz: z.strictObject({ modul: kodModuluSchema, text: neprazdny(80) }).optional(),
      }),
    )
    .max(10)
    .optional(),
  /** väzba na obsah zákazky (J-N6-1) */
  kZakazke: z.union([z.strictObject({ vzdy: z.literal(true) }), z.strictObject({ obsah: z.array(obsahModuluSchema).min(1).max(10) })]).optional(),
  /** ďalšie mená dlaždice pre agenta (synonymá a frázy, J-N5-6 + J-N6-6) */
  frazy: z.array(neprazdny(120)).max(20).optional(),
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
  /** výskyty podľa prepojenia dlaždice (jeden za každú mapovanú voľbu) */
  podlaPrepojenia: z.literal(true).optional(),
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
        /** frázy agenta („podlozku a listy“) */
        frazy: z.array(neprazdny(120)).max(10).optional(),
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
      /** predvolená MJ vlastnej práce (J-N6-7) */
      mjVlastnej: neprazdny(20).optional(),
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
          /** „Podľa zákazky“ – dlaždice s platnou väzbou na zákazku (J-N6-2) */
          podlaZakazky: z.literal(true).optional(),
          /** frázy agenta (J-N1-6 = J-N3-3 = J-N4-5) */
          frazy: z.array(neprazdny(120)).max(10).optional(),
        }),
      )
      .max(20),
    /** prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky (kľúč `k-<uuid položky>`) */
    prepisPodlaPolozky: z.boolean().optional(),
    /** rovnaké položky cenníka v jednom riadku rozpočtu (`k-<uuid položky>:<sekcia>`) */
    zlucitRiadky: z.boolean().optional(),
    /** položky s vlastnou cenou v cenníku si ju nechajú (riadok `own`) */
    predajZCennika: z.boolean().optional(),
    /** rozpočet naživo po sekciách bez zlučovania */
    rozpocetPoSekciach: z.boolean().optional(),
    /** údaje položky cenníka (výrobca, dekor, rozmer, kód) do generovaného riadku */
    udajeDoRiadku: z.boolean().optional(),
    /** súčty v MJ („52 hod“, J-N6-5) */
    sucetMnozstva: z.strictObject({ mj: neprazdny(20) }).optional(),
    /** zhoda počtov s iným konfigurátorom (J-N3-2) */
    zhodyPoctov: z
      .array(
        z.strictObject({
          id,
          nazov: neprazdny(60),
          dlazdice: z.array(id).min(1).max(10),
          modul: kodModuluSchema,
          polozky: z.array(uuidSchema).min(1).max(10),
          dlazdicaTam: id.optional(),
        }),
      )
      .max(10)
      .optional(),
    /** cena z cenníka dodávateľa ako nákup – cenník − rabat = naša cena, predaj = naša × (1 + prirážka) (kolo k25 R3) */
    cennikAkoNakup: z.literal(true).optional(),
    /** potrebný výkon na m³ – predvolené W na m³ a čipy pri poli v zákazke (kolo k25 R7) */
    vykonNaM3: z.strictObject({ predvolene: kladneMnozstvo('Potrebný výkon na m³ (W).'), navrhy: navrhyCislaSchema.optional() }).optional(),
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
  // vlastná voľba so značkami; vlastné percento rezervy (05) je voľba bez značiek
  const vlastna = 'vlastna' in p && p.vlastna ? [{ id: '\u0000vlastna', znacky: 'znacky' in p.vlastna ? p.vlastna.znacky : [] }] : []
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

/** Pásma vzostupne s posledným „nad“ (cenové pravidlo rozsahu, voľba podľa plochy). */
function overPasma(pasma: readonly { do: string | null }[], cesta: string, chyba: (cesta: string, sprava: string) => void): void {
  const posledne = pasma[pasma.length - 1] as { do: string | null }
  if (posledne.do !== null) chyba(cesta, 'Posledné pásmo musí byť „nad“ (bez hornej hranice).')
  const hranice = pasma.slice(0, -1).map((x) => x.do)
  if (hranice.some((x) => x === null)) chyba(cesta, 'Hornú hranicu môže vynechať iba posledné pásmo.')
  const cisla = hranice.filter((x): x is string => x !== null).map(Number)
  if (cisla.some((x, i) => i > 0 && x <= (cisla[i - 1] as number))) chyba(cesta, 'Pásma musia ísť vzostupne.')
}

/** Dlaždica počíta z iného konfigurátora (materiál z prác 02, plochy práce 09) – jej konfigurátor je závislý. */
const jeZavisla = (dl: Dlazdica) => dl.mnozstvo.druh === 'zPrace' || dl.mnozstvo.druh === 'plochyPrace'

const KODY_MODULOV: ReadonlySet<string> = new Set(MODULY.map((m) => m.kod))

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
 *
 * Konfigurátor 05 (docs/KONFIGURATOR-PODLAHA.md §2.5): rezerva aj pri dlaždici z miestností (rezerva výskytu), karty
 * volieb nad cenovým parametrom dlaždice s opakovaním, kusy dlaždíc so značkou nad plochou iba s deliteľom (pri kusoch
 * celé 1 – 999) a s podmienkou nad parametrami označených dlaždíc, rezerva a deliteľ pravidla `hlavne` mimo skupiny,
 * hlavná súčasť najviac raz a iba bez hlavného riadku, `menej` iba pri počte miestností, „podľa prepojenia“ iba pri
 * dlaždici s prepojením, prepojenie na iný konfigurátor (so `zdroje` aj jeho dlaždica, parameter a voľby), názov
 * materiálu aj mimo skupiny, poznámky výskytu nad parametrami dlaždice.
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
    if (p) overPasma(p.pasma, cesta, chyba)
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
      // zdroj z miestností alebo z plôch práce (J-N1-3 – silikón z dlažby a obkladu 09); `aj` = ďalšie také dlaždice
      const z = dl.mnozstvo
      const zMiestnosti = (x: Dlazdica | undefined) => x?.mnozstvo.druh === 'miestnosti' || x?.mnozstvo.druh === 'plochyPrace'
      if (!zMiestnosti(podlaId.get(z.zDlazdice))) chyba(`${cesta}.mnozstvo`, 'Odvodené množstvo musí odkazovať na dlaždicu s množstvom z miestností.')
      jedinecne([z.zDlazdice, ...(z.aj ?? [])], `${cesta}.mnozstvo.aj`, 'Dlaždica odvodeného množstva')
      for (const x of z.aj ?? []) {
        if (!podlaId.has(x)) chyba(`${cesta}.mnozstvo.aj`, `Odvodené množstvo odkazuje na neznámu dlaždicu „${x}“.`)
        else if (!zMiestnosti(podlaId.get(x))) chyba(`${cesta}.mnozstvo.aj`, `Dlaždica „${(podlaId.get(x) as Dlazdica).nazov}“ sa neráta z miestností – odvodené množstvo z nej nevznikne.`)
      }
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
        // rezerva výskytu (05): aj dlaždica s množstvom z miestností alebo z plôch práce (09) – hlavné množstvo s rezervou
        if (!skupina && dl.mnozstvo.druh !== 'miestnosti' && dl.mnozstvo.druh !== 'plochyPrace') chyba(c, 'Rezerva patrí iba do materiálu k práci alebo k dlaždici z miestností.')
        if (p.volby.some((o) => d(o.percento).gt(100))) chyba(c, 'Rezerva smie byť najviac 100 %.')
      }
      if (p.typ === 'cena' && p.vlastna?.druh === 'material') {
        // variant materiálu (02) alebo parameter kariet (výrobok s balením – Iná dlažba 09, J-N1-2)
        const variant = dl.sucasti.some((s) => s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === p.id) || dl.kartyVolieb?.parameter === p.id
        if (!variant) chyba(`${c}.vlastna`, 'Vlastný materiál sa dá pridať iba pri variante materiálu.')
      }
    })
    if (rezervy.length > 1) chyba(`${cesta}.parametre`, skupina ? 'Materiál k práci smie mať najviac jednu rezervu.' : 'Dlaždica smie mať najviac jednu rezervu.')
    // názov položky cenníka (`{ material: true }`) smie mať riadok materiálu aj hlavný riadok či súčasť mimo skupiny (05);
    // skupina hlavný riadok nemá
    overSablonuMaterialu(dl.nazovRiadku, `${cesta}.nazovRiadku`, skupina === null)
    dl.sucasti.forEach((s, si) => {
      const c = `${cesta}.sucasti.${si}`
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
      if (s.mnozstvo.druh === 'hlavne' && (s.mnozstvo.rezerva !== undefined || s.mnozstvo.delitel !== undefined)) {
        chyba(`${c}.mnozstvo`, 'Rezerva a dĺžka kusu patria iba k riadku mimo materiálu k práci – materiál má rezervu skupiny.')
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
    if (dlazdiceSCestou(zdrojovaDef).some((x) => jeZavisla(x.dl))) {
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
      if ((m.zaklad.druh === 'miestnosti' || m.zaklad.druh === 'raster') && zdroj.mnozstvo.druh !== 'miestnosti') chyba(`${c}.mnozstvo`, `Práca „${zdroj.nazov}“ sa nepočíta z miestností.`)
      m.nasobky.forEach((n, ni) => {
        if (n.druh === 'cisloPrace') {
          // číslo pri práci (kolo k25 R5): číselný parameter zdrojovej práce
          const par = zdroj.parametre.find((x) => x.id === n.parameter)
          if (par?.typ !== 'cislo') chyba(`${c}.mnozstvo.nasobky.${ni}`, `Práca „${zdroj.nazov}“ nemá číselný parameter „${n.parameter}“.`)
          return
        }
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
  const textMiesta = (m: MiestoKusu) =>
    'znacka' in m ? `miestnosť so značkou ${m.znacka}${m.okrem ? ` okrem ${m.okrem.join(', ')}` : ''}` : 'okno' in m ? 'miestnosť s oknom' : 'ktorákoľvek miestnosť'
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
          // plocha z miestností (podlahy pre podložku, 05) alebo z plôch práce (dlažba a obklad pre škárovaciu hmotu, 09)
          // sa smie rátať iba s deliteľom („jedno vystačí na 15 m²“)
          const plocha = (x.mnozstvo.druh === 'miestnosti' || x.mnozstvo.druh === 'plochyPrace') && m.delitel !== undefined
          if (x.id !== dl.id && !NA_KUSY.has(x.mnozstvo.druh) && !plocha) chyba(`${c}.mnozstvo`, `Dlaždica „${x.nazov}“ so značkou „${m.znacka}“ sa neráta na kusy – počet kusov z nej nevznikne.`)
          if (x.id !== dl.id && m.ak !== undefined) overVyskytu(x, m.ak, `${c}.mnozstvo.ak`)
        }
      }
      // deliteľ (05): pri kusoch celé 1 – 999 (ako 04), pri ploche kladné číslo do 999
      if (m.druh === 'kusyDlazdic' && m.delitel !== undefined) {
        const kusy = m.zRiadkov === true || (soZnackou.get(m.znacka) ?? []).every((x) => NA_KUSY.has(x.mnozstvo.druh))
        const n = d(m.delitel)
        if (kusy && (!n.isInteger() || n.lt(1) || n.gt(999))) chyba(`${c}.mnozstvo`, 'Deliteľ musí byť celé číslo 1 – 999.')
        else if (!kusy && (!n.gt(0) || n.gt(999))) chyba(`${c}.mnozstvo`, 'Deliteľ musí byť kladné číslo do 999.')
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

  // --- konfigurátor 05: karty, odvodené množstvo, hlavná súčasť, prepojenie, návrhy, poznámky (docs/KONFIGURATOR-PODLAHA.md §2.5)
  for (const { dl, cesta } of dlazdice) {
    const karty = dl.kartyVolieb
    if (karty) {
      const par = dl.parametre.find((p) => p.id === karty.parameter)
      if (par?.typ !== 'cena') chyba(`${cesta}.kartyVolieb`, `Karty volieb potrebujú cenový parameter dlaždice „${dl.nazov}“ – „${karty.parameter}“ ním nie je.`)
      if (dl.opakovanie === null) chyba(`${cesta}.kartyVolieb`, `Dlaždica „${dl.nazov}“ s kartami volieb musí mať „+ Pridať ďalšie …“.`)
      if (dl.navrhMnozstva !== null) chyba(`${cesta}.kartyVolieb`, `Dlaždica „${dl.nazov}“ s kartami volieb nemá návrh množstva.`)
    }
    const zdroj = dl.mnozstvo
    if (zdroj.druh === 'odvodene' && zdroj.menej !== undefined && zdroj.velicina !== 'pocetMiestnosti') chyba(`${cesta}.mnozstvo`, '„O koľko menej“ patrí iba k počtu miestností.')
    const hlavne = dl.sucasti.filter((s) => s.hlavna === true)
    if (hlavne.length > 1) chyba(`${cesta}.sucasti`, `Dlaždica „${dl.nazov}“ smie mať najviac jednu hlavnú súčasť.`)
    if (hlavne.length > 0 && dl.bezHlavnehoRiadku !== true) chyba(`${cesta}.sucasti`, `Hlavná súčasť patrí iba k dlaždici bez hlavného riadku („${dl.nazov}“).`)
    const navrhy = dl.navrhyMiestnosti ?? []
    jedinecne(navrhy.map((n) => n.id), `${cesta}.navrhyMiestnosti`, 'Návrh miestností')
    navrhy.forEach((n, ni) => {
      if (n.vyber.druh === 'podlaPrepojenia' && !dl.prepojenie) chyba(`${cesta}.navrhyMiestnosti.${ni}`, `Návrh „${n.text}“ podľa prepojenia potrebuje prepojenie dlaždice „${dl.nazov}“.`)
    })
    ;(dl.poznamky ?? []).forEach((p, pi) => {
      overVyskytu(dl, p.ak ?? null, `${cesta}.poznamky.${pi}.ak`)
      if (p.kym) overStav(p.kym, `${cesta}.poznamky.${pi}.kym`)
    })
    const pr = dl.prepojenie
    if (!pr) continue
    const c = `${cesta}.prepojenie`
    if (pr.modul === def.modulKod) chyba(c, 'Prepojenie musí odkazovať na iný konfigurátor.')
    if (dl.mnozstvo.druh !== 'miestnosti' && dl.mnozstvo.druh !== 'plochyPrace' && dl.mnozstvo.druh !== 'kusyVMiestnostiach') {
      chyba(c, 'Prepojenie patrí k dlaždici z miestností alebo k veci po miestnostiach.')
    }
    if (pr.parameter === undefined) {
      // vec bez voľby (vešiak 09 ← 01): navrhne sa každý výskyt tam, mapovanie nemá čo určiť (J-N1-4)
      if (pr.podla !== undefined) chyba(c, 'Prepojenie podľa voľby tam potrebuje parameter tu.')
      if (Object.keys(pr.volby).length > 0 || pr.inak !== null || pr.podlaMiestnosti !== undefined) chyba(c, 'Prepojenie bez parametra tu nemá mapovanie volieb.')
    } else {
      const tu = dl.parametre.find((p) => p.id === pr.parameter)
      if (!tu || !('volby' in tu)) chyba(c, `Prepojenie odkazuje na neznámy parameter s voľbami „${pr.parameter}“.`)
      else {
        const ciele = [...Object.values(pr.volby), pr.inak, ...(pr.podlaMiestnosti ?? []).map((x) => x.volba)]
        for (const v of ciele) if (v !== null && !tu.volby.some((o) => o.id === v)) chyba(c, `Parameter „${tu.nazov}“ nemá voľbu „${v}“.`)
      }
      if (pr.podla === undefined && Object.keys(pr.volby).length > 0) chyba(c, 'Mapovanie volieb potrebuje parameter tam („podľa“).')
    }
    if (pr.podlaMiestnosti) jedinecne(pr.podlaMiestnosti.map((x) => x.znacka), `${c}.podlaMiestnosti`, 'Značka miestnosti')
    if (pr.parametre) {
      overHodnoty(dl, pr.parametre, `${c}.parametre`)
      if (pr.parameter !== undefined && Object.hasOwn(pr.parametre, pr.parameter)) chyba(`${c}.parametre`, `Pevné parametre nesmú obsahovať „${pr.parameter}“ – ten určuje mapovanie.`)
    }
    if (dl.mnozstvo.druh === 'plochyPrace' && (pr.modul !== dl.mnozstvo.modul || pr.dlazdica !== dl.mnozstvo.dlazdica)) {
      chyba(c, 'Prepojenie dlaždice z plôch práce musí ísť na tú istú prácu, z ktorej sa berú plochy.')
    }
    if (!moznosti.zdroje || pr.modul === def.modulKod) continue
    const ina = moznosti.zdroje[pr.modul]
    const tam = ina ? dlazdicaDefinicie(ina, pr.dlazdica) : undefined
    if (!tam) {
      chyba(c, `Konfigurátor „${pr.modul}“ nemá dlaždicu „${pr.dlazdica}“ – prepojenie by nič nenavrhlo.`)
      continue
    }
    // tvar (J-N4-1): miestnosti s miestnosťami, kusy s kusmi
    const tuKusy = dl.mnozstvo.druh === 'kusyVMiestnostiach'
    const tamKusy = NA_KUSY.has(tam.mnozstvo.druh)
    if (tuKusy !== tamKusy) chyba(c, `Prepojenie spája miestnosti s miestnosťami alebo kusy s kusmi – „${tam.nazov}“ sa ráta ${tamKusy ? 'na kusy' : 'z miestností'}.`)
    if (pr.podla === undefined) continue
    const podla = tam.parametre.find((p) => p.id === pr.podla)
    if (!podla || !('volby' in podla)) chyba(c, `Dlaždica „${tam.nazov}“ v konfigurátore „${pr.modul}“ nemá parameter s voľbami „${pr.podla}“.`)
    else for (const v of Object.keys(pr.volby)) if (!podla.volby.some((o) => o.id === v)) chyba(c, `Parameter „${podla.nazov}“ v konfigurátore „${pr.modul}“ nemá voľbu „${v}“.`)
  }
  /** Výskyt štartu „podľa prepojenia“ iba pri dlaždici s prepojením. */
  const overPrepojenieStartu = (vs: VyskytStartu, c: string) => {
    if (vs.podlaPrepojenia !== true) return
    const dl = podlaId.get(vs.dlazdica)
    if (dl && !dl.prepojenie) chyba(c, `Dlaždica „${dl.nazov}“ nemá prepojenie – výskyt „podľa prepojenia“ sa nedá použiť.`)
  }
  def.rychleStarty.forEach((r, ri) => r.vyskyty.forEach((vs, vi) => overPrepojenieStartu(vs, `rychleStarty.${ri}.vyskyty.${vi}`)))
  def.kroky.forEach((k, ki) =>
    k.odporucania.forEach((o, oi) => {
      if (o.vyskyt) overPrepojenieStartu(o.vyskyt, `kroky.${ki}.odporucania.${oi}.vyskyt`)
      ;(o.aj ?? []).forEach((vs, ai) => overPrepojenieStartu(vs, `kroky.${ki}.odporucania.${oi}.aj.${ai}`))
    }),
  )

  overK17(def, moznosti, { dlazdice, podlaId, chyba, jedinecne, overPrace })
  overK25(def, dlazdice, chyba)

  const u = upozornenia.length > 0 ? { upozornenia } : {}
  return chyby.length > 0 ? { ok: false, chyby, ...u } : { ok: true, definicia: def, ...u }
}

/** Pomocníci `overDefiniciu`, ktoré potrebujú kontroly kola k17 (`overK17`). */
type PomocniciOverenia = {
  dlazdice: readonly { dl: Dlazdica; cesta: string }[]
  podlaId: ReadonlyMap<string, Dlazdica>
  chyba: (cesta: string, sprava: string) => void
  jedinecne: (ids: readonly string[], cesta: string, co: string) => void
  overPrace: (zdroj: Dlazdica | undefined, p: PodmienkaPrace | null | undefined, cesta: string) => void
}

/**
 * Kontroly polí kola k17 (konfigurátory 06 – 18, docs/KOLO-K17.md U1 – U21): plochy práce iného konfigurátora (iný
 * modul, karty, bez skupiny miestností, odpočtov a návrhu; so `zdroje` práca z miestností v nezávislom konfigurátore),
 * „okrem“ pri mieste kusu a návrhu (iba so značkou, bez prieniku), karty veci (bez zvyčajných počtov a „Naraz:“),
 * voľba podľa plochy (iba vec, jeden parameter, pásma vzostupne, voľby existujú), cena celého kusu pri čipe (s cenou
 * pri čipoch), voľby v príkaze (iba vec), text do údajov riadku (súčasti existujú, jedno pole raz), násobok parametrom
 * (číselný parameter, nie v materiáli k práci), odkaz vety (iný konfigurátor), väzba na zákazku (iný konfigurátor,
 * slová s písmenom), štart „Podľa zákazky“ (bez výskytov, nie „ku všetkým prácam“, aspoň jedna dlaždica s väzbou),
 * jedinečné frázy, súčet v MJ (niektorá dlaždica má tú MJ) a zhoda počtov (dlaždice na kusy, iný konfigurátor; so
 * `zdroje` aj dlaždica tam).
 */
function overK17(def: DefiniciaKonfiguratora, moznosti: MoznostiOverenia, h: PomocniciOverenia): void {
  const { dlazdice, podlaId, chyba, jedinecne, overPrace } = h
  const jeVec = (dl: Dlazdica) => dl.mnozstvo.druh === 'kusyVMiestnostiach'
  const naKusy = (dl: Dlazdica) => dl.mnozstvo.druh === 'kusy' || dl.mnozstvo.druh === 'kusyVMiestnostiach' || dl.mnozstvo.druh === 'vypinac'
  const inyModul = (kod: string, cesta: string, co: string) => {
    if (kod === def.modulKod) chyba(cesta, `${co} musí odkazovať na iný konfigurátor.`)
    else if (!KODY_MODULOV.has(kod)) chyba(cesta, `${co} odkazuje na neznámy konfigurátor „${kod}“.`)
  }

  for (const { dl, cesta } of dlazdice) {
    const zdroj = dl.mnozstvo
    // U1 – plochy práce iného konfigurátora (J-N1-1)
    if (zdroj.druh === 'plochyPrace') {
      const c = `${cesta}.mnozstvo`
      if (zdroj.modul === def.modulKod) chyba(c, 'Plochy práce musia byť z iného konfigurátora.')
      if (!dl.kartyVolieb) chyba(`${cesta}.kartyVolieb`, `Dlaždica „${dl.nazov}“ z plôch práce potrebuje karty volieb.`)
      if (dl.skupinaMiestnosti !== null) chyba(`${cesta}.skupinaMiestnosti`, 'Plochy práce nemajú skupinu miestností – jednu plochu má najviac jeden výrobok.')
      if (dl.odpocty.length > 0) chyba(`${cesta}.odpocty`, 'Plochy práce nemajú odpočty.')
      if (dl.navrhMnozstva !== null) chyba(`${cesta}.navrhMnozstva`, 'Plochy práce nemajú návrh množstva.')
      const ina = moznosti.zdroje && zdroj.modul !== def.modulKod ? moznosti.zdroje[zdroj.modul] : undefined
      if (moznosti.zdroje && zdroj.modul !== def.modulKod && !ina) chyba(c, `Konfigurátor „${zdroj.modul}“ nemá dlaždice – plochy nie je z čoho vziať.`)
      if (ina) {
        if (dlazdiceSCestou(ina).some((x) => jeZavisla(x.dl))) chyba(c, `Konfigurátor „${zdroj.modul}“ sám počíta z iného konfigurátora – plochy z neho brať nemožno.`)
        const tam = dlazdicaDefinicie(ina, zdroj.dlazdica)
        if (!tam) chyba(c, `Konfigurátor „${zdroj.modul}“ nemá prácu „${zdroj.dlazdica}“.`)
        else if (tam.mnozstvo.druh !== 'miestnosti') chyba(c, `Práca „${tam.nazov}“ sa nepočíta z miestností – plochy z nej nevzniknú.`)
        else overPrace(tam, zdroj.ak, `${c}.ak`)
      }
    }
    // U8 – „okrem“ pri mieste kusu (J-N2-3 = J-N5-2)
    if (zdroj.druh === 'kusyVMiestnostiach') {
      zdroj.predvolene.forEach((m, mi) => {
        if ('znacka' in m && m.okrem?.includes(m.znacka)) chyba(`${cesta}.mnozstvo.predvolene.${mi}`, `Miesto kusu nesmie mať značku „${m.znacka}“ aj medzi „okrem“.`)
      })
    }
    // U8, U18 – návrh množstva: „okrem“ iba so značkou, slová agenta jedinečné
    const n = dl.navrhMnozstva
    if (n?.okrem) {
      if (n.znacka === null) chyba(`${cesta}.navrhMnozstva.okrem`, '„Okrem“ v návrhu potrebuje značku miestnosti.')
      else if (n.okrem.includes(n.znacka)) chyba(`${cesta}.navrhMnozstva.okrem`, `Návrh nesmie mať značku „${n.znacka}“ aj medzi „okrem“.`)
    }
    if (n?.slova) jedinecne(n.slova, `${cesta}.navrhMnozstva.slova`, 'Slovo návrhu')
    // U10 – karty veci (J-N4-3): zvyčajné počty sú po dlaždici, nie po karte; „Naraz:“ pri kartách veci odložené (K9)
    if (dl.kartyVolieb && jeVec(dl)) {
      if (dl.zvycajne) chyba(`${cesta}.zvycajne`, 'Karty s kusmi nemajú zvyčajné počty – kusy sa pridávajú na kartách.')
      if ((dl.navrhyMiestnosti ?? []).length > 0) chyba(`${cesta}.navrhyMiestnosti`, 'Návrhy „Naraz:“ pri kartách s kusmi zatiaľ nie sú – kusy sa pridávajú na karte.')
    }
    // U7, U13, U16, U18 – parametre
    if (dl.parametre.filter((p) => (p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy).length > 1) {
      chyba(`${cesta}.parametre`, `Dlaždica „${dl.nazov}“ smie mať voľbu podľa plochy najviac v jednom parametri.`)
    }
    const udaje: { pole: string; sucasti: readonly string[] | null }[] = []
    dl.parametre.forEach((p, pi) => {
      const c = `${cesta}.parametre.${pi}`
      if ((p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy) {
        if (!jeVec(dl)) chyba(`${c}.podlaPlochy`, 'Voľba podľa plochy patrí iba k veci po miestnostiach.')
        overPasma(p.podlaPlochy.pasma, `${c}.podlaPlochy`, chyba)
        for (const x of p.podlaPlochy.pasma) if (!p.volby.some((o) => o.id === x.volba)) chyba(`${c}.podlaPlochy`, `Parameter „${p.nazov}“ nemá voľbu „${x.volba}“.`)
      }
      if (p.typ === 'cena' && p.cenaPriCipe === 'kus' && !p.ukazCenu) chyba(`${c}.cenaPriCipe`, 'Cena celého kusu pri čipe potrebuje „pri čipoch ukázať cenu“.')
      if (p.typ === 'cena' && p.vPrikaze === true && !jeVec(dl)) chyba(`${c}.vPrikaze`, 'Voľby v príkaze agenta patria iba k veci po miestnostiach.')
      if (p.typ === 'cena' && p.bezPredvolenej === true && p.predvolena !== null) chyba(`${c}.bezPredvolenej`, 'Bez predvolenej voľby nemôže mať parameter predvolenú voľbu.')
      if (p.typ === 'text' && p.udaj) {
        for (const sid of p.udaj.sucasti ?? []) if (!dl.sucasti.some((s) => s.id === sid)) chyba(`${c}.udaj.sucasti`, `Údaj odkazuje na neznámu súčasť „${sid}“.`)
        const sucasti = p.udaj.sucasti ?? null
        const zrazka = udaje.some((u) => u.pole === (p.udaj as { pole: string }).pole && (u.sucasti === null || sucasti === null || u.sucasti.some((x) => sucasti.includes(x))))
        if (zrazka) chyba(`${c}.udaj`, `Dva texty dlaždice „${dl.nazov}“ idú do toho istého údaja riadku „${p.udaj.pole}“.`)
        udaje.push({ pole: p.udaj.pole, sucasti })
      }
    })
    // U6 – násobok číselným parametrom (J-N2-1 = J-N5-3)
    dl.sucasti.forEach((s, si) => {
      const m = s.mnozstvo
      if (m.druh !== 'hlavne' || m.zParametra === undefined) return
      const c = `${cesta}.sucasti.${si}.mnozstvo`
      if (zdroj.druh === 'zPrace') return void chyba(c, 'Násobok parametrom nepatrí do materiálu k práci.')
      const par = dl.parametre.find((p) => p.id === m.zParametra)
      if (par?.typ !== 'cislo') chyba(c, `Množstvo súčasti „${s.nazov}“ odkazuje na parameter „${m.zParametra}“, ktorý nie je číslo.`)
    })
    // U15 – veta s odkazom na iný konfigurátor (J-N5-5)
    ;(dl.poznamky ?? []).forEach((p, pi) => {
      if (p.odkaz) inyModul(p.odkaz.modul, `${cesta}.poznamky.${pi}.odkaz`, 'Odkaz vety')
    })
    // U11 – väzba na obsah zákazky (J-N6-1)
    const vazba = dl.kZakazke
    if (vazba && 'obsah' in vazba) {
      vazba.obsah.forEach((o, oi) => {
        const c = `${cesta}.kZakazke.obsah.${oi}`
        inyModul(o.modul, `${c}.modul`, 'Väzba na zákazku')
        for (const [pole, slova] of [
          ['predmet', o.predmet],
          ['sekcia', o.sekcia],
          ['okrem', o.okrem],
        ] as const) {
          if (slova?.some((x) => normalizujSlovo(x) === '')) chyba(`${c}.${pole}`, 'Slovo väzby musí mať aspoň jedno písmeno alebo číslicu.')
        }
      })
    }
    // U18 – frázy agenta dlaždice
    if (dl.frazy) jedinecne(dl.frazy, `${cesta}.frazy`, 'Fráza')
  }

  // U11, U18 – rýchle štarty: frázy, „Podľa zákazky“ (J-N6-2)
  const sVazbou = dlazdice.some((x) => x.dl.kZakazke !== undefined)
  def.rychleStarty.forEach((r, ri) => {
    const c = `rychleStarty.${ri}`
    if (r.frazy) jedinecne(r.frazy, `${c}.frazy`, 'Fráza')
    if (r.podlaZakazky !== true) return
    if (r.vyskyty.length > 0) chyba(`${c}.vyskyty`, 'Štart „Podľa zákazky“ nemá vlastné výskyty – pridá dlaždice s väzbou na zákazku.')
    if (r.vsetkyZPrace) chyba(c, 'Štart „Podľa zákazky“ nemôže byť zároveň „ku všetkým prácam“.')
    if (!sVazbou) chyba(c, 'Štart „Podľa zákazky“ potrebuje aspoň jednu dlaždicu s väzbou na zákazku.')
  })

  // U12 – súčty v MJ (J-N6-5)
  const mj = def.sucetMnozstva?.mj
  if (mj !== undefined && !dlazdice.some((x) => x.dl.mj === mj)) chyba('sucetMnozstva', `Žiadna dlaždica nemá MJ „${mj}“ – súčet v MJ by bol prázdny.`)

  // U19 – zhoda počtov s iným konfigurátorom (J-N3-2)
  const zhody = def.zhodyPoctov ?? []
  jedinecne(
    zhody.map((z) => z.id),
    'zhodyPoctov',
    'Zhoda počtov',
  )
  zhody.forEach((z, zi) => {
    const c = `zhodyPoctov.${zi}`
    inyModul(z.modul, `${c}.modul`, 'Zhoda počtov')
    jedinecne(z.dlazdice, `${c}.dlazdice`, 'Dlaždica')
    jedinecne(z.polozky, `${c}.polozky`, 'Položka')
    for (const x of z.dlazdice) {
      const dl = podlaId.get(x)
      if (!dl) chyba(`${c}.dlazdice`, `Zhoda počtov odkazuje na neznámu dlaždicu „${x}“.`)
      else if (!naKusy(dl)) chyba(`${c}.dlazdice`, `Dlaždica „${dl.nazov}“ sa neráta na kusy – počet sa nedá porovnať.`)
    }
    if (z.dlazdicaTam === undefined || !moznosti.zdroje || z.modul === def.modulKod) return
    const ina = moznosti.zdroje[z.modul]
    if (!ina || !dlazdicaDefinicie(ina, z.dlazdicaTam)) chyba(`${c}.dlazdicaTam`, `Konfigurátor „${z.modul}“ nemá dlaždicu „${z.dlazdicaTam}“ – odkaz by viedol nikam.`)
  })
}

/** Číslo s jednotkou do vety chyby („3 cm“, „0,5“). */
function cisloVety(x: string, jednotka = ''): string {
  return `${x.replace('.', ',')}${jednotka ? `\u00a0${jednotka}` : ''}`
}

/**
 * Kontroly polí kola k25 (docs/KOLO-K25.md R3 – R7): číselný parameter s rozsahom (najmenej a najviac kladné, najmenej
 * ≤ predvolené ≤ najviac, návrhy jedinečné a v rozsahu), riadok v jednotke spotreby iba s balením, raster s rozostupom
 * bodov iba a vždy pri bodoch, pásma výkonu iba pri konfigurátore s W na m³, návrhy W na m³ jedinečné a kladné. Číslo
 * pri práci a raster nad prácou z miestností overuje časť skupín materiálu (so `zdroje`).
 */
function overK25(def: DefiniciaKonfiguratora, dlazdice: readonly { dl: Dlazdica; cesta: string }[], chyba: (cesta: string, sprava: string) => void): void {
  const overNavrhy = (navrhy: readonly { hodnota: string }[] | undefined, cesta: string, mimo: (x: string) => string | null) => {
    const videne = new Set<string>()
    ;(navrhy ?? []).forEach((n, ni) => {
      const kluc = d(n.hodnota).toString()
      if (videne.has(kluc)) chyba(`${cesta}.${ni}`, `Návrh ${cisloVety(n.hodnota)} je pri poli dvakrát.`)
      videne.add(kluc)
      const veta = mimo(n.hodnota)
      if (veta) chyba(`${cesta}.${ni}`, veta)
    })
  }
  for (const { dl, cesta } of dlazdice) {
    dl.parametre.forEach((p, pi) => {
      const c = `${cesta}.parametre.${pi}`
      if (p.typ === 'cislo') {
        const j = p.jednotka
        if (p.min !== undefined && !d(p.min).gt(0)) chyba(`${c}.min`, `Najmenšia hodnota parametra „${p.nazov}“ musí byť väčšia ako 0.`)
        if (p.max !== undefined && !d(p.max).gt(0)) chyba(`${c}.max`, `Najväčšia hodnota parametra „${p.nazov}“ musí byť väčšia ako 0.`)
        if (p.min !== undefined && p.max !== undefined && d(p.min).gt(d(p.max))) {
          chyba(`${c}.max`, `Parameter „${p.nazov}“: najmenej ${cisloVety(p.min, j)} je viac ako najviac ${cisloVety(p.max, j)}.`)
        }
        const mimo = (x: string): boolean => (p.min !== undefined && d(x).lt(d(p.min))) || (p.max !== undefined && d(x).gt(d(p.max)))
        const rozsah =
          p.min !== undefined && p.max !== undefined ? `${cisloVety(p.min)} – ${cisloVety(p.max, j)}` : p.min !== undefined ? `najmenej ${cisloVety(p.min, j)}` : `najviac ${cisloVety(p.max ?? '0', j)}`
        if (mimo(p.predvolene)) chyba(`${c}.predvolene`, `Predvolená hodnota ${cisloVety(p.predvolene, j)} parametra „${p.nazov}“ je mimo rozsahu (${rozsah}).`)
        overNavrhy(p.navrhy, `${c}.navrhy`, (x) => (mimo(x) ? `Návrh ${cisloVety(x, j)} parametra „${p.nazov}“ je mimo rozsahu (${rozsah}).` : null))
      }
      if ((p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy?.velicina === 'vykon' && def.vykonNaM3 === undefined) {
        chyba(`${c}.podlaPlochy`, `Pásma výkonu parametra „${p.nazov}“ potrebujú v konfigurátore „Potrebný výkon na m³“.`)
      }
    })
    dl.sucasti.forEach((s, si) => {
      const m = s.mnozstvo
      if (m.druh !== 'spotreba') return
      const c = `${cesta}.sucasti.${si}.mnozstvo`
      if (m.riadokV === 'jednotke' && m.balenie === null) chyba(c, `Riadok „${s.nazov}“ v jednotke spotreby potrebuje balenie – ráta sa z celých balení.`)
      if (m.zaklad.druh === 'raster') {
        if (m.zaklad.meria === 'body' && m.zaklad.rozostupBodov === undefined) chyba(`${c}.zaklad`, `Riadok „${s.nazov}“ ráta body (závesy) – potrebuje rozostup bodov v rade.`)
        if (m.zaklad.meria !== 'body' && m.zaklad.rozostupBodov !== undefined) chyba(`${c}.zaklad`, `Rozostup bodov patrí iba k riadku, ktorý ráta body (závesy) – „${s.nazov}“ ich neráta.`)
      }
    })
  }
  if (def.vykonNaM3) overNavrhy(def.vykonNaM3.navrhy, 'vykonNaM3.navrhy', (x) => (d(x).gt(0) ? null : `Návrh výkonu na m³ musí byť väčší ako 0.`))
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
  // predvolená MJ vlastnej práce (J-N6-7)
  if (def.texty.mjVlastnej !== undefined) out.add(def.texty.mjVlastnej)
  return [...out].sort()
}
