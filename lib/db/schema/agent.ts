import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, smallint, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { aiNavrh } from './ai.ts'
import { pouzivatel } from './auth.ts'
import { katalogPolozka } from './katalog.ts'
import { casovaPeciatka, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'
import { zakazka } from './zakazka.ts'

/**
 * Agent (kolo k10, docs/AGENT.md §2): skripty firmy, úlohy agenta, návrhy zo zvyklostí a prijaté pravidlá
 * „zvyčajne aj“. Iba nové tabuľky – migrácia 0016 existujúce dáta nemení.
 */

/**
 * Skript firmy = pomenovaný postup, ktorý beží bez AI: zoznam krokov (`kroky`, JSONB overené `krokySkriptuSchema`
 * v lib/agent/kroky.ts). Spúšťa ho Admin a Rozpočtár (čip v paneli agenta, príkaz, Nová zákazka); upravuje Admin
 * v Správe → Agent → Skripty. Zmeny idú do AuditLogu (entita `agent_skript`).
 */
export const agentSkript = pgTable(
  'agent_skript',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nazov: text('nazov').notNull(),
    popis: textPrazdny('popis'),
    /** spúšťacie frázy (príkaz, ktorý skript spustí aj bez presného názvu) */
    frazy: text('frazy').array().notNull().default(sql`'{}'::text[]`),
    kroky: jsonb('kroky').$type<unknown[]>().notNull(),
    format: smallint('format').notNull().default(1),
    aktivny: boolean('aktivny').notNull().default(true),
    /** odkiaľ skript vznikol: `rucne` (Správa) · `zakazka` (Uložiť zákazku ako skript) · `ai` (prijatý návrh AI) · `zvyklost` */
    povod: text('povod').notNull().default('rucne'),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('agent_skript_nazov_uq').on(sql`lower(${t.nazov})`),
    check('agent_skript_nazov', sql`${t.nazov} <> '' and ${t.nazov} = btrim(${t.nazov}) and char_length(${t.nazov}) <= 120`),
    check('agent_skript_popis', sql`char_length(${t.popis}) <= 300`),
    check('agent_skript_frazy', sql`cardinality(${t.frazy}) <= 10`),
    check('agent_skript_kroky', sql`jsonb_typeof(${t.kroky}) = 'array'`),
    check('agent_skript_povod', sql`${t.povod} in ('rucne', 'zakazka', 'ai', 'zvyklost')`),
  ],
)

/**
 * Úloha agenta = jeden príkaz alebo klik v paneli: kto, kedy, na ktorej obrazovke, druh (skript / pravidlo / AI)
 * a výsledok. Podklad pre „použitý N-krát, naposledy“, štatistiku kreditu a opakované príkazy (`kluc`). Text príkazu
 * ostáva iba v databáze aplikácie. Záznamy prežijú zmazanie zákazky, skriptu aj používateľa (odkazy sa vynulujú).
 */
export const agentUloha = pgTable(
  'agent_uloha',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kedy: casovaPeciatka('kedy').notNull().defaultNow(),
    ktoId: text('kto_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    obrazovka: text('obrazovka').notNull(),
    druh: text('druh').notNull(),
    vysledok: text('vysledok').notNull(),
    skriptId: uuid('skript_id').references(() => agentSkript.id, { onDelete: 'set null' }),
    zakazkaId: uuid('zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    aiNavrhId: uuid('ai_navrh_id').references(() => aiNavrh.id, { onDelete: 'set null' }),
    text: textPrazdny('text'),
    /** normalizovaný príkaz (`klucPrikazu`) – opakované príkazy */
    kluc: textPrazdny('kluc'),
    /** podrobnosti úlohy (napr. kroky prijatého návrhu AI, ktoré sa dajú uložiť ako skript) */
    obsah: jsonb('obsah').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index('agent_uloha_kedy_idx').on(t.kedy.desc()),
    index('agent_uloha_skript_idx').on(t.skriptId, t.kedy.desc()),
    index('agent_uloha_kluc_idx').on(t.kluc).where(sql`${t.druh} = 'ai' and ${t.vysledok} = 'prijaty'`),
    check('agent_uloha_obrazovka', sql`${t.obrazovka} ~ '^[a-z-]{1,40}$'`),
    check('agent_uloha_druh', sql`${t.druh} in ('skript', 'pravidlo', 'ai')`),
    check('agent_uloha_vysledok', sql`${t.vysledok} in ('hotovo', 'navrh', 'prijaty', 'zamietnuty', 'nic', 'chyba')`),
    check('agent_uloha_text', sql`char_length(${t.text}) <= 2000 and char_length(${t.kluc}) <= 300`),
    check('agent_uloha_obsah', sql`jsonb_typeof(${t.obsah}) = 'object'`),
  ],
)

/**
 * Návrh zo zvyklostí – výsledok deterministického rozboru odoslaných ponúk (lib/agent/zvyklosti.ts), ktorý čaká na
 * Admina. `odtlacok` je stabilný: zamietnutý ani prijatý návrh sa po ďalšom prepočte nevráti. Čakajúci návrh, ktorý
 * rozbor prestal nachádzať, dostane stav `neplatny` (skrytý).
 */
export const agentNavrh = pgTable(
  'agent_navrh',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    druh: text('druh').notNull(),
    odtlacok: text('odtlacok').notNull(),
    stav: text('stav').notNull().default('caka'),
    modulKod: text('modul_kod'),
    /** obsah návrhu podľa druhu (`obsahNavrhuSchema`) */
    obsah: jsonb('obsah').$type<Record<string, unknown>>().notNull(),
    /** dôkaz: `{ pocet, z, zakazky: [{ id, cislo, nazov }] }` – „v 5 zo 6 ponúk“ */
    dokaz: jsonb('dokaz').$type<Record<string, unknown>>().notNull(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    prepocitane: casovaPeciatka('prepocitane').notNull().defaultNow(),
    rozhodolId: text('rozhodol_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    rozhodnute: casovaPeciatka('rozhodnute'),
    /** skript alebo pravidlo, ktoré vzniklo prijatím (bez cudzieho kľúča – môže byť zmazané) */
    vysledokId: uuid('vysledok_id'),
  },
  (t) => [
    uniqueIndex('agent_navrh_odtlacok_uq').on(t.odtlacok),
    index('agent_navrh_stav_idx').on(t.stav, t.vytvorene.desc()),
    check('agent_navrh_druh', sql`${t.druh} in ('skript', 'zvycajne', 'prirazka', 'texty', 'prikaz')`),
    check('agent_navrh_stav', sql`${t.stav} in ('caka', 'prijaty', 'zamietnuty', 'neplatny')`),
    check('agent_navrh_rozhodnutie', sql`(${t.stav} in ('prijaty', 'zamietnuty')) = (${t.rozhodnute} is not null)`),
    check('agent_navrh_json', sql`jsonb_typeof(${t.obsah}) = 'object' and jsonb_typeof(${t.dokaz}) = 'object'`),
    check('agent_navrh_odtlacok', sql`char_length(${t.odtlacok}) between 1 and 200`),
  ],
)

/**
 * Prijaté pravidlo „zvyčajne aj“: k položke cenníka A firma zvyčajne pridáva položku B (dôkaz `pocet` z `z` ponúk).
 * Skladanie ho vyhodnotí bez AI (Súvislosti) a ponúkne „Pridať“ s pravidlom množstva B (`PravidloMnozstva`).
 * Pravidlo zanikne so zmazaním ktorejkoľvek položky cenníka.
 */
export const agentPravidlo = pgTable(
  'agent_pravidlo',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulKod: text('modul_kod').notNull(),
    akKatalogPolozkaId: uuid('ak_katalog_polozka_id')
      .notNull()
      .references(() => katalogPolozka.id, { onDelete: 'cascade' }),
    pridatKatalogPolozkaId: uuid('pridat_katalog_polozka_id')
      .notNull()
      .references(() => katalogPolozka.id, { onDelete: 'cascade' }),
    pravidlo: jsonb('pravidlo').$type<Record<string, unknown>>().notNull(),
    pocet: integer('pocet').notNull(),
    z: integer('z').notNull(),
    aktivne: boolean('aktivne').notNull().default(true),
    navrhId: uuid('navrh_id').references(() => agentNavrh.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('agent_pravidlo_uq').on(t.akKatalogPolozkaId, t.pridatKatalogPolozkaId),
    index('agent_pravidlo_modul_idx').on(t.modulKod),
    check('agent_pravidlo_modul', sql`${t.modulKod} ~ '^[a-z0-9-]{1,80}$'`),
    check('agent_pravidlo_rozne', sql`${t.akKatalogPolozkaId} <> ${t.pridatKatalogPolozkaId}`),
    check('agent_pravidlo_dokaz', sql`${t.pocet} >= 1 and ${t.z} >= ${t.pocet}`),
    check('agent_pravidlo_json', sql`jsonb_typeof(${t.pravidlo}) = 'object'`),
  ],
)
