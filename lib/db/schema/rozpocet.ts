import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { rezimCeny, skupinaModulu, stavVerzie } from './enumy.ts'
import { katalogPolozka } from './katalog.ts'
import { konfiguratorDefinicia } from './konfigurator.ts'
import {
  bytea,
  casovaPeciatka,
  cenaMj,
  mnozstvo,
  podiel,
  sadzbaDph,
  sledovanieZmienBezOdkazu,
  textPrazdny,
} from './spolocne.ts'
import { zakazka } from './zakazka.ts'

/** Desatinné číslo ako reťazec (rovnaké ako `Cislo` v lib/kalkulacia). */
type CisloText = string

/** Termín modulu (jsonb). Zodpovedá `Modul.termin` z Handoffu; `od`/`do` sú dátumy `YYYY-MM-DD`. */
export type TerminModuluJson = {
  rezim: 'dohoda' | 'datumy'
  od: string | null
  do: string | null
  text: string
}

/**
 * Konštanty výpočtu plôch miestností (jsonb `nastavenia.vypocet_miestnosti` a snímka `verzia_rozpoctu.vypocet_miestnosti`),
 * tvar `VypocetMiestnosti` z lib/kalkulacia.
 */
export type VypocetMiestnostiJson = {
  plochaDveri: CisloText
  plochaOkna: CisloText
  sirkaDveri: CisloText
  vyskaDveri: CisloText
  vyskaMiestnosti: CisloText
}

/** Predvolené konštanty (rovnaké ako `VYCHODZI_VYPOCET_MIESTNOSTI` v lib/kalkulacia/konfigurator/miestnosti.ts). */
export const PREDVOLENY_VYPOCET_MIESTNOSTI: VypocetMiestnostiJson = {
  plochaDveri: '1.6',
  plochaOkna: '1.8',
  sirkaDveri: '0.8',
  vyskaDveri: '2',
  vyskaMiestnosti: '2.6',
}

/**
 * Voľby dynamického konfigurátora v module (jsonb `modul.volby`) = `KonfigModulu` z lib/kalkulacia/konfigurator bez
 * `definiciaId` (tá je v stĺpci `definicia_id`). Tvar overuje zod (lib/operacie); DB stráži iba, že je to objekt.
 */
export type VolbyModuluJson = Record<string, unknown>

/** Jedna splátka platobných podmienok (jsonb). `podiel` je podiel zo sumy s DPH (0,5 = 50 %). */
export type PlatbaModuluJson = { podiel: CisloText; udalost: string }

/** Voľné údaje položky z Excelu (miestnosť, výrobca, materiál, rozmer, kód produktu …). */
export type UdajePolozkyJson = Record<string, string>

/**
 * Snímka hlavičky a textov ponuky z času odoslania verzie (jsonb `verzia_rozpoctu.snimka_ponuky`): všetko, čo PDF
 * a náhľad pre klienta berú mimo položiek – údaje firmy, názov zákazky, meno a adresa klienta, platnosť a texty
 * ponuky. Prázdny text = nevyplnené (zástupný text doplní až `zostavHlavicku`). Logo je v `logo_ponuky`
 * (`snimka_logo_id`), číslo ponuky a dátum vystavenia v stĺpcoch verzie. Nič interné (nákup, prirážky, dodávateľ,
 * interné poznámky) sem nepatrí – typ na to nemá polia.
 */
export type SnimkaPonukyJson = {
  /**
   * formát snímky (pri nezlučiteľnej zmene tvaru sa zvýši; pole pridané tak, aby ho staršie vydanie mohlo ignorovať,
   * formát nemení – návrat na predošlé vydanie potom kreslí snímku ďalej zo snímky)
   */
  format: 1
  /** firma zákazky v čase odoslania (od kola k9 z tabuľky `firma`, predtým z Nastavení) */
  firma: { nazov: string; adresa: string; ico: string; dic: string; icDph: string }
  zakazka: string
  klient: string
  adresa: string
  /** IČO, DIČ a IČ DPH firemného odberateľa (kolo k9); v snímkach pred k9 chýba = prázdne */
  odberatel?: { ico: string; dic: string; icDph: string }
  /**
   * firma bola v čase odoslania platiteľ DPH (kolo k10); v snímkach pred k10 chýba = platiteľ. Neplatiteľ: odoslaná
   * ponuka je bez DPH (sadzba 0, jedna suma „Spolu“) bez ohľadu na neskoršiu zmenu firmy alebo jej nastavenia.
   */
  platitelDph?: boolean
  platnostDni: number
  texty: { uvod: string; zaver: string }
}

/**
 * Logo firmy z odoslaných ponúk (obrázok podľa obsahu: `id` = SHA-256 dát v hex). Pri odoslaní verzie sa sem uloží
 * logo firmy zákazky (rovnaké logo iba raz) a verzia naň odkazuje – po výmene loga firmy v Správe má stará ponuka
 * stále logo z času odoslania. Riadok je nemenný (trigger) a kým naň odkazuje verzia, nedá sa zmazať.
 */
export const logoPonuky = pgTable(
  'logo_ponuky',
  {
    id: text('id').primaryKey(),
    typ: text('typ').notNull(),
    data: bytea('data').notNull(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
  },
  (t) => [check('logo_ponuky_id', sql`${t.id} ~ '^[0-9a-f]{64}$'`)],
)

/**
 * Verzia rozpočtu zákazky. Odoslaná verzia je **nemenná**: kým je `uzamknuta_kedy` vyplnené,
 * triggery v DB (migrácia 0001) nedovolia meniť ju ani jej moduly, sekcie, položky, výmery
 * a miestnosti. Ďalšia zmena = nová verzia so `zdrojova_verzia_id`.
 */
export const verziaRozpoctu = pgTable(
  'verzia_rozpoctu',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    zakazkaId: uuid('zakazka_id')
      .notNull()
      .references(() => zakazka.id, { onDelete: 'cascade' }),
    /** Poradové číslo verzie v zákazke (1, 2, …). */
    cislo: integer('cislo').notNull(),
    stav: stavVerzie('stav').notNull().default('rozpracovana'),
    zdrojovaVerziaId: uuid('zdrojova_verzia_id').references((): AnyPgColumn => verziaRozpoctu.id, {
      onDelete: 'set null',
    }),
    sadzbaDph: sadzbaDph('sadzba_dph').notNull().default('0.23'),
    /** Prenesenie daňovej povinnosti (§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.) → DPH 0 % a doložka v PDF. */
    prenesenieDanovejPovinnosti: boolean('prenesenie_danovej_povinnosti').notNull().default(false),
    /** Číslo ponuky v PDF; prideľuje sa pri odoslaní. */
    cisloPonuky: text('cislo_ponuky'),
    /**
     * Snímka hlavičky a textov ponuky z času odoslania (PDF a náhľad uzamknutej verzie sa kreslia z nej); `null` =
     * rozpracovaná verzia alebo verzia odoslaná pred zavedením snímok (tá berie aktuálne údaje).
     */
    snimkaPonuky: jsonb('snimka_ponuky').$type<SnimkaPonukyJson>(),
    /** logo firmy z času odoslania (`logo_ponuky`); `null` = bez loga alebo bez snímky */
    snimkaLogoId: text('snimka_logo_id').references(() => logoPonuky.id, { onDelete: 'restrict' }),
    poznamka: textPrazdny('poznamka'),
    /**
     * Snímka konštánt výpočtu plôch z Nastavení pri založení zákazky (kópia verzie ju prenesie) – zmena v Správe
     * nezmení už vygenerované riadky.
     */
    vypocetMiestnosti: jsonb('vypocet_miestnosti').$type<VypocetMiestnostiJson>().notNull().default(PREDVOLENY_VYPOCET_MIESTNOSTI),
    uzamknutaKedy: casovaPeciatka('uzamknuta_kedy'),
    uzamkolId: text('uzamkol_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('verzia_cislo_v_zakazke_uq').on(t.zakazkaId, t.cislo),
    unique('verzia_cislo_ponuky_uq').on(t.cisloPonuky),
    check('verzia_cislo_kladne', sql`${t.cislo} > 0`),
    check('verzia_sadzba_dph', sql`${t.sadzbaDph} >= 0 and ${t.sadzbaDph} <= 1`),
    // rozpracovaná ⇔ neuzamknutá
    check('verzia_stav_uzamknutie', sql`(${t.stav} = 'rozpracovana') = (${t.uzamknutaKedy} is null)`),
    // snímka iba pri odoslanej verzii, logo iba so snímkou
    check('verzia_snimka_ponuky', sql`${t.snimkaPonuky} is null or (${t.uzamknutaKedy} is not null and jsonb_typeof(${t.snimkaPonuky}) = 'object')`),
    check('verzia_snimka_logo', sql`${t.snimkaLogoId} is null or ${t.snimkaPonuky} is not null`),
  ],
)

/**
 * Miestnosť verzie (krok 2): kód (nové m1, m2 …; z importu 1.01 …), názov, rozmery, dvere, okná a značky. Voľby
 * dynamického konfigurátora na ňu odkazujú **kódom** (kópia verzie mení id, nie kód).
 */
export const miestnost = pgTable(
  'miestnost',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    verziaId: uuid('verzia_id')
      .notNull()
      .references(() => verziaRozpoctu.id, { onDelete: 'cascade' }),
    kod: text('kod').notNull(),
    nazov: textPrazdny('nazov'),
    /** Kľúč triedenia (môže byť desatinný – vkladanie medzi susedov v lib/operacie). */
    poradie: doublePrecision('poradie').notNull().default(0),
    plocha: mnozstvo('plocha'),
    /** rozmery v m; `null` = chýba (miestnosť prispeje nulou), výška `null` = predvolená výška verzie */
    dlzka: mnozstvo('dlzka'),
    sirka: mnozstvo('sirka'),
    vyska: mnozstvo('vyska'),
    dvere: integer('dvere').notNull().default(0),
    okna: integer('okna').notNull().default(0),
    /** značky miestnosti („mokra“, „kupelna“ …) zo šablóny miestností */
    znacky: text('znacky').array().notNull().default(sql`'{}'::text[]`),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('miestnost_kod_vo_verzii_uq').on(t.verziaId, t.kod),
    check('miestnost_dlzka_check', sql`${t.dlzka} is null or ${t.dlzka} >= 0`),
    check('miestnost_sirka_check', sql`${t.sirka} is null or ${t.sirka} >= 0`),
    check('miestnost_vyska_check', sql`${t.vyska} is null or ${t.vyska} >= 0`),
    check('miestnost_dvere_check', sql`${t.dvere} between 0 and 99`),
    check('miestnost_okna_check', sql`${t.okna} between 0 and 99`),
  ],
)

/**
 * Výmera zákazky (pomenovaná premenná, napr. `steny`). Zadaná má `hodnota`, odvodená `vyraz`
 * (napr. `steny + stropy - malba_zelena`); hodnotu odvodenej počíta engine.
 */
export const vymera = pgTable(
  'vymera',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    verziaId: uuid('verzia_id')
      .notNull()
      .references(() => verziaRozpoctu.id, { onDelete: 'cascade' }),
    kod: text('kod').notNull(),
    nazov: text('nazov').notNull(),
    mj: textPrazdny('mj'),
    /** Kľúč triedenia (môže byť desatinný – vkladanie medzi susedov v lib/operacie). */
    poradie: doublePrecision('poradie').notNull().default(0),
    hodnota: mnozstvo('hodnota'),
    vyraz: text('vyraz'),
    miestnostId: uuid('miestnost_id').references(() => miestnost.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('vymera_kod_vo_verzii_uq').on(t.verziaId, t.kod),
    index('vymera_poradie_idx').on(t.verziaId, t.poradie),
  ],
)

/** Modul (konfigurátor) verzie: Stavba – práca … Režijné náklady. */
export const modul = pgTable(
  'modul',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    verziaId: uuid('verzia_id')
      .notNull()
      .references(() => verziaRozpoctu.id, { onDelete: 'cascade' }),
    /** Kód modulu (napr. `stavba-praca`), jedinečný vo verzii. */
    kod: text('kod').notNull(),
    poradie: integer('poradie').notNull(),
    nazov: text('nazov').notNull(),
    skupina: skupinaModulu('skupina').notNull(),
    zapnuty: boolean('zapnuty').notNull().default(true),
    /** Prirážka modulu ako podiel (0,2 = 20 %); dedia ju položky v režime `inherit`. */
    prirazka: podiel('prirazka').notNull().default('0.2'),
    poznamky: jsonb('poznamky').$type<string[]>().notNull().default([]),
    termin: jsonb('termin')
      .$type<TerminModuluJson>()
      .notNull()
      .default({ rezim: 'dohoda', od: null, do: null, text: '' }),
    platby: jsonb('platby').$type<PlatbaModuluJson[]>().notNull().default([]),
    /** Pripnutá revízia definície dynamického konfigurátora; `null` = modul bez volieb. */
    definiciaId: uuid('definicia_id').references(() => konfiguratorDefinicia.id, { onDelete: 'restrict' }),
    /** Voľby zákazky v konfigurátore (`KonfigModulu` bez `definiciaId`); `null` práve vtedy, keď `definicia_id` je null. */
    volby: jsonb('volby').$type<VolbyModuluJson>(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('modul_kod_vo_verzii_uq').on(t.verziaId, t.kod),
    index('modul_definicia_idx').on(t.definiciaId).where(sql`${t.definiciaId} is not null`),
    check('modul_volby', sql`(${t.definiciaId} is null) = (${t.volby} is null) and (${t.volby} is null or jsonb_typeof(${t.volby}) = 'object')`),
    index('modul_poradie_idx').on(t.verziaId, t.poradie),
    check('modul_poznamky_pole', sql`jsonb_typeof(${t.poznamky}) = 'array'`),
    check('modul_platby_pole', sql`jsonb_typeof(${t.platby}) = 'array'`),
    check('modul_termin_objekt', sql`jsonb_typeof(${t.termin}) = 'object'`),
  ],
)

/** Sekcia modulu (podfarbený riadok v Exceli). */
export const sekcia = pgTable(
  'sekcia',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulId: uuid('modul_id')
      .notNull()
      .references(() => modul.id, { onDelete: 'cascade' }),
    /**
     * Stabilný identifikátor sekcie naprieč verziami: kópia verzie dostane nové `id`, ale `kluc` zachová
     * (porovnanie verzií páruje podľa neho). Nová sekcia má `kluc = id`.
     */
    kluc: uuid('kluc').notNull().defaultRandom(),
    nazov: textPrazdny('nazov'),
    /** Kľúč triedenia (môže byť desatinný – vkladanie medzi susedov v lib/operacie). */
    poradie: doublePrecision('poradie').notNull(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    // cieľ zloženého cudzieho kľúča z položky (sekcia musí patriť tomu istému modulu)
    unique('sekcia_id_modul_uq').on(t.id, t.modulId),
    uniqueIndex('sekcia_kluc_v_module_uq').on(t.modulId, t.kluc),
    index('sekcia_poradie_idx').on(t.modulId, t.poradie),
  ],
)

/**
 * Položka rozpočtu (typ `Polozka` z Handoffu). Predajná cena MJ sa **neukladá**, vždy ju počíta engine.
 * `null` v číselných poliach = bez hodnoty (bez ceny, bez množstva), nie 0.
 */
export const polozka = pgTable(
  'polozka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulId: uuid('modul_id')
      .notNull()
      .references(() => modul.id, { onDelete: 'cascade' }),
    sekciaId: uuid('sekcia_id').notNull(),
    /**
     * Stabilný identifikátor položky naprieč verziami: kópia verzie dostane nové `id`, ale `kluc` zachová
     * (porovnanie verzií páruje podľa neho). Nová položka má `kluc = id`.
     */
    kluc: uuid('kluc').notNull().defaultRandom(),
    /** Kľúč triedenia v sekcii (môže byť desatinný – vkladanie medzi susedov v lib/operacie). */
    poradie: doublePrecision('poradie').notNull(),
    predmet: textPrazdny('predmet'),
    mj: textPrazdny('mj'),
    /** Kód výkresu (text ako v Exceli, napr. „V-03“). */
    vykres: textPrazdny('vykres'),
    dodavatel: textPrazdny('dodavatel'),
    /** Poznámka pre klienta (ide do ponuky). */
    poznamka: textPrazdny('poznamka'),
    /** Interná poznámka (do ponuky nikdy nejde). */
    internaPoznamka: textPrazdny('interna_poznamka'),
    mnozstvo: mnozstvo('mnozstvo'),
    /** Kód výmery, z ktorej sa berie množstvo (aktívna väzba), `null` = bez väzby. */
    vazba: text('vazba'),
    /** Ručne prepísané množstvo preruší väzbu; „vrátiť väzbu“ ju obnoví. */
    vazbaPrerusena: boolean('vazba_prerusena').notNull().default(false),
    nakupMj: cenaMj('nakup_mj'),
    rezim: rezimCeny('rezim').notNull().default('inherit'),
    vlastnaPrirazka: podiel('vlastna_prirazka'),
    pevnaCena: cenaMj('pevna_cena'),
    cennikovaCena: cenaMj('cennikova_cena'),
    rabat: podiel('rabat'),
    /** `false` = položka „mimo súčtu“ (rozhodnutie E1). */
    zapocitana: boolean('zapocitana').notNull().default(true),
    udaje: jsonb('udaje').$type<UdajePolozkyJson>().notNull().default({}),
    /** Voliteľný odkaz na katalóg (pôvod položky). */
    katalogPolozkaId: uuid('katalog_polozka_id').references(() => katalogPolozka.id, { onDelete: 'set null' }),
    /**
     * Generovaný riadok dynamického konfigurátora: `<výskyt>:hl` | `<výskyt>:<súčasť>`; `null` = ručná položka.
     * Jedinečný v module (`polozka_konfig_kluc_uq`).
     */
    konfigKluc: text('konfig_kluc'),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    foreignKey({
      name: 'polozka_sekcia_v_module_fk',
      columns: [t.sekciaId, t.modulId],
      foreignColumns: [sekcia.id, sekcia.modulId],
    }).onDelete('cascade'),
    index('polozka_poradie_idx').on(t.modulId, t.poradie),
    uniqueIndex('polozka_kluc_v_module_uq').on(t.modulId, t.kluc),
    index('polozka_sekcia_idx').on(t.sekciaId),
    index('polozka_vazba_idx').on(t.vazba).where(sql`${t.vazba} is not null`),
    check('polozka_rabat', sql`${t.rabat} is null or (${t.rabat} >= 0 and ${t.rabat} <= 1)`),
    check('polozka_udaje_objekt', sql`jsonb_typeof(${t.udaje}) = 'object'`),
    uniqueIndex('polozka_konfig_kluc_uq').on(t.modulId, t.konfigKluc).where(sql`${t.konfigKluc} is not null`),
    check('polozka_konfig_kluc_check', sql`${t.konfigKluc} is null or ${t.konfigKluc} ~ '^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$'`),
  ],
)
