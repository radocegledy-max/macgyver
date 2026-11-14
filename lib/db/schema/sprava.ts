import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { konfiguratorDefinicia } from './konfigurator.ts'
import type { PlatbaModuluJson, TerminModuluJson } from './rozpocet.ts'
import { casovaPeciatka, mnozstvo, podiel, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'

/**
 * Číselníky a nastavenia konfigurátorov (časť Správa, docs/KONCEPT-2.md §4). Zapisuje iba Admin cez lib/sprava,
 * každá zmena ide do AuditLogu. Riadky sa nemažú, deaktivujú sa (`aktivna = false`) – staré zákazky a cenník
 * ich hodnoty používajú ako text.
 */

/** Merná jednotka (m², bm, ks …). Značka je kľúč a nemení sa; položky zákaziek a cenníka ju majú ako text. */
export const mernaJednotka = pgTable(
  'merna_jednotka',
  {
    znacka: text('znacka').primaryKey(),
    nazov: textPrazdny('nazov'),
    poradie: integer('poradie').notNull().default(0),
    aktivna: boolean('aktivna').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('merna_jednotka_znacka_uq').on(sql`lower(${t.znacka})`),
    check('merna_jednotka_znacka', sql`${t.znacka} <> '' and ${t.znacka} = btrim(${t.znacka}) and char_length(${t.znacka}) <= 20`),
  ],
)

/** Šablóna sekcie konfigurátora: sekcie, ktoré dostane nová zákazka a podľa ktorých sa delí cenník modulu. */
export const sablonaSekcie = pgTable(
  'sablona_sekcie',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulKod: text('modul_kod').notNull(),
    nazov: text('nazov').notNull(),
    poradie: integer('poradie').notNull().default(0),
    aktivna: boolean('aktivna').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    // názov je v module jedinečný bez ohľadu na veľkosť písmen (párovanie s `katalog_polozka.sekcia` a sekciami zákazky)
    uniqueIndex('sablona_sekcie_nazov_uq').on(t.modulKod, sql`lower(${t.nazov})`),
    index('sablona_sekcie_poradie_idx').on(t.modulKod, t.poradie),
    check('sablona_sekcie_nazov', sql`${t.nazov} <> '' and ${t.nazov} = btrim(${t.nazov}) and char_length(${t.nazov}) <= 200`),
    check('sablona_sekcie_modul', sql`${t.modulKod} ~ '^[a-z0-9-]{1,80}$'`),
  ],
)

/**
 * Šablóna miestnosti (kód a názov, napr. Chodba) – čipy miestností v kroku 2: predvolené rozmery, dvere, okná, značky
 * („mokra“, „kupelna“ …, podľa nich dynamický konfigurátor vyberá predvolené miestnosti) a „v novej zákazke“.
 */
export const sablonaMiestnosti = pgTable(
  'sablona_miestnosti',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kod: text('kod').notNull(),
    nazov: textPrazdny('nazov'),
    poradie: integer('poradie').notNull().default(0),
    aktivna: boolean('aktivna').notNull().default(true),
    /** predvolená dĺžka a šírka v m; `null` = bez rozmeru */
    dlzka: mnozstvo('dlzka'),
    sirka: mnozstvo('sirka'),
    dvere: integer('dvere').notNull().default(1),
    okna: integer('okna').notNull().default(0),
    znacky: text('znacky').array().notNull().default(sql`'{}'::text[]`),
    /** nová prázdna zákazka dostane túto miestnosť (predvolene nie) */
    vNovejZakazke: boolean('v_novej_zakazke').notNull().default(false),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('sablona_miestnosti_kod_uq').on(sql`lower(${t.kod})`),
    check('sablona_miestnosti_kod', sql`${t.kod} <> '' and ${t.kod} = btrim(${t.kod}) and char_length(${t.kod}) <= 20`),
  ],
)

/**
 * Nastavenie konfigurátora (modulu) pre celú firmu: poradie a skrytie dlaždice, popis na dlaždici, zapnutie a prirážka
 * v novej zákazke, minimálna prirážka (upozornenie „pod minimom“) a predvolené texty novej zákazky (poznámky, termín,
 * platobné podmienky). Chýbajúci riadok = predvolené hodnoty (poradie podľa lib/moduly, zobrazený, nepredvybraný,
 * prirážky z Nastavení, bez popisu a predvolených textov).
 */
export const nastavenieModulu = pgTable(
  'nastavenie_modulu',
  {
    modulKod: text('modul_kod').primaryKey(),
    /** Poradie dlaždice na rozcestníku (menšie skôr). Poradie modulov v zákazke a v ponuke sa nemení. */
    poradie: integer('poradie').notNull().default(0),
    skryty: boolean('skryty').notNull().default(false),
    /**
     * „Predvybraný v novej zákazke“: nová prázdna zákazka má konfigurátor v kroku 1 už vybraný (zapnutý). Predvolene
     * nie – prázdna zákazka začína s ničím vybraným (Koncept 3, migrácia 0012); zákazka zo vzoru, z Excelu a zo
     * sprievodcu má konfigurátory podľa obsahu.
     */
    predvoleneZapnuty: boolean('predvolene_zapnuty').notNull().default(false),
    /** Prirážka modulu v novej zákazke (podiel, 0,2 = 20 %); `null` = predvolená prirážka z Nastavení. */
    predvolenaPrirazka: podiel('predvolena_prirazka'),
    /** Popis na dlaždici rozcestníka (čo sa v konfigurátore skladá); prázdny = predvolený text aplikácie. */
    popis: textPrazdny('popis'),
    /** Minimálna prirážka konfigurátora (podiel) pre upozornenie „prirážka pod minimom“; `null` = spoločná z Nastavení. */
    minimalnaPrirazka: podiel('minimalna_prirazka'),
    /** Poznámky modulu, ktoré dostane nová zákazka (zoznam textov ako `modul.poznamky`). */
    predvolenePoznamky: jsonb('predvolene_poznamky').$type<string[]>().notNull().default([]),
    /** Termín modulu novej zákazky (tvar `modul.termin`; Správa ponúka „dohodou“ s voľným textom). */
    predvolenyTermin: jsonb('predvoleny_termin')
      .$type<TerminModuluJson>()
      .notNull()
      .default({ rezim: 'dohoda', od: null, do: null, text: '' }),
    /** Platobné podmienky novej zákazky (splátky ako `modul.platby`; súčet podielov 1 alebo prázdne). */
    predvolenePlatby: jsonb('predvolene_platby').$type<PlatbaModuluJson[]>().notNull().default([]),
    /** Aktívna revízia definície dynamického konfigurátora pre nové použitie; `null` = konfigurátor bez definície (tabuľka). */
    definiciaId: uuid('definicia_id').references(() => konfiguratorDefinicia.id, { onDelete: 'restrict' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('nastavenie_modulu_kod', sql`${t.modulKod} ~ '^[a-z0-9-]{1,80}$'`),
    check('nastavenie_modulu_prirazka', sql`${t.predvolenaPrirazka} is null or (${t.predvolenaPrirazka} >= 0 and ${t.predvolenaPrirazka} <= 100)`),
    check('nastavenie_modulu_minimalna_prirazka', sql`${t.minimalnaPrirazka} is null or (${t.minimalnaPrirazka} >= 0 and ${t.minimalnaPrirazka} <= 100)`),
    // rovnaký limit ako MAX_POPIS_KONFIGURATORA v lib/sprava/vstupy.ts
    check('nastavenie_modulu_popis', sql`char_length(${t.popis}) <= 160`),
    check('nastavenie_modulu_poznamky_pole', sql`jsonb_typeof(${t.predvolenePoznamky}) = 'array'`),
    check('nastavenie_modulu_termin_objekt', sql`jsonb_typeof(${t.predvolenyTermin}) = 'object'`),
    check('nastavenie_modulu_platby_pole', sql`jsonb_typeof(${t.predvolenePlatby}) = 'array'`),
  ],
)
