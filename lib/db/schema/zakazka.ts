import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { stavZakazky } from './enumy.ts'
import { firma, type ViesJson } from './firma.ts'
import { casovaPeciatka, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'
import type { HarmonogramZakazky } from '@/lib/harmonogram/typy'

/**
 * Zákazka. Osobné údaje klienta sú v samostatnej tabuľke `zakazka_klient`,
 * aby sa nikdy nedostali do kontextu AI (modelu sa posiela iba zákazka bez klienta).
 */
export const zakazka = pgTable(
  'zakazka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /**
     * Číslo zákazky `PREDPONA-RRRR-NNN` (predpona firmy zákazky, rok založenia v Europe/Bratislava a poradie v roku
     * radu predpony, aspoň 3 číslice; firma bez predpony `RRRR-NNN`, migrácia 0015). Prideľuje ho trigger
     * `pridel_cislo` pri vložení (prázdny reťazec = prideliť) z počítadla `cislovanie_zakazok` – súbežné založenia
     * dostanú rôzne čísla (vrátená transakcia vráti aj počítadlo). Mení sa iba so zmenou firmy: zákazka dostane číslo
     * z radu novej firmy, pri návrate k firme, v ktorej už číslo mala, to isté späť (`zakazka_cislo_firmy`).
     */
    cislo: text('cislo').notNull().default(''),
    nazov: text('nazov').notNull(),
    stav: stavZakazky('stav').notNull().default('rozpracovane'),
    /** Zodpovedný rozpočtár. */
    zodpovednyId: text('zodpovedny_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    /**
     * Firma, ktorá ponuku vystavuje (migrácia 0014). Vkladanie bez nej dostane predvolenú firmu (`predvolena_firma_id()`
     * v DB – sprievodca, import, vzor, testy); použitá firma sa nedá zmazať. Odoslaná verzia má firmu v snímke.
     */
    firmaId: uuid('firma_id')
      .notNull()
      .default(sql`predvolena_firma_id()`)
      .references(() => firma.id, { onDelete: 'restrict' }),
    /** AI pre túto zákazku (admin ju vie vypnúť aj globálne v Nastaveniach). */
    aiPovolene: boolean('ai_povolene').notNull().default(true),
    /** Harmonogram prác a dodávok v nadväznostiach (migrácia 0019); `null` = zatiaľ neuložený (navrhne sa z rozpočtu). */
    harmonogram: jsonb('harmonogram').$type<HarmonogramZakazky>(),
    /** Archivovaná zákazka sa nezobrazuje v prehľade; `null` = aktívna. */
    archivovanaKedy: casovaPeciatka('archivovana_kedy'),
    archivovalId: text('archivoval_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('zakazka_cislo_uq').on(t.cislo),
    check('zakazka_cislo', sql`${t.cislo} ~ '^([A-Z0-9]{1,6}-)?[0-9]{4}-[0-9]{3,}$'`),
    index('zakazka_stav_idx').on(t.stav),
    index('zakazka_zodpovedny_idx').on(t.zodpovednyId),
    index('zakazka_firma_idx').on(t.firmaId),
    index('zakazka_aktivne_idx').on(t.zmenene).where(sql`${t.archivovanaKedy} is null`),
  ],
)

/**
 * Klient zákazky – osobné údaje (1 : 1 so zákazkou). **Nikdy sa neposielajú AI**
 * a nepatria do logov. Prázdny reťazec = nevyplnené. IČO, DIČ a IČ DPH (migrácia 0014) má iba firemný odberateľ;
 * `vies` = posledné overenie IČ DPH (zmena IČ DPH ho zruší).
 */
export const zakazkaKlient = pgTable('zakazka_klient', {
  zakazkaId: uuid('zakazka_id')
    .primaryKey()
    .references(() => zakazka.id, { onDelete: 'cascade' }),
  meno: textPrazdny('meno'),
  adresa: textPrazdny('adresa'),
  email: textPrazdny('email'),
  telefon: textPrazdny('telefon'),
  poznamka: textPrazdny('poznamka'),
  ico: textPrazdny('ico'),
  dic: textPrazdny('dic'),
  icDph: textPrazdny('ic_dph'),
  vies: jsonb('vies').$type<ViesJson>(),
  ...sledovanieZmienBezOdkazu(),
  zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
})

/**
 * Výkres zákazky (kód, napr. „V-01“, a voliteľne súbor). Položka odkazuje na výkres
 * textovým kódom (`polozka.vykres`), ako v Exceli.
 */
export const vykres = pgTable(
  'vykres',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    zakazkaId: uuid('zakazka_id')
      .notNull()
      .references(() => zakazka.id, { onDelete: 'cascade' }),
    kod: text('kod').notNull(),
    nazov: textPrazdny('nazov'),
    /** Cesta k súboru v úložisku aplikácie (relatívna), `null` = bez súboru. */
    suborCesta: text('subor_cesta'),
    suborNazov: text('subor_nazov'),
    suborTyp: text('subor_typ'),
    suborVelkost: bigint('subor_velkost', { mode: 'number' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('vykres_kod_v_zakazke_uq').on(t.zakazkaId, t.kod),
    check('vykres_subor_velkost', sql`${t.suborVelkost} is null or ${t.suborVelkost} >= 0`),
  ],
)

/**
 * Počítadlo čísel zákaziek po radoch predpony a rokoch (posledné pridelené poradie; prázdna predpona = rad bez
 * predpony, migrácia 0015); používa ho iba trigger `pridel_cislo`. Rad patrí predpone, nie firme – po zmene predpony
 * firmy sa čísla nikdy neopakujú.
 */
export const cislovanieZakazok = pgTable(
  'cislovanie_zakazok',
  {
    predpona: textPrazdny('predpona'),
    rok: integer('rok').notNull(),
    posledne: integer('posledne').notNull(),
  },
  (t) => [primaryKey({ columns: [t.predpona, t.rok] }), check('cislovanie_predpona', sql`${t.predpona} ~ '^[A-Z0-9]{0,6}$'`)],
)

/**
 * Čísla zákazky podľa firmy (migrácia 0015): číslo, ktoré zákazka má alebo mala s danou firmou. Pri zmene firmy
 * zákazky trigger `pridel_cislo` vráti rezervované číslo novej firmy, inak pridelí nové z jej radu a zapíše ho sem –
 * opakované prepínanie (aj „Vrátiť“) nespotrebuje čísla ani nerobí diery. Číslo je jedinečné v celej aplikácii.
 */
export const zakazkaCisloFirmy = pgTable(
  'zakazka_cislo_firmy',
  {
    zakazkaId: uuid('zakazka_id')
      .notNull()
      .references(() => zakazka.id, { onDelete: 'cascade' }),
    firmaId: uuid('firma_id')
      .notNull()
      .references(() => firma.id, { onDelete: 'cascade' }),
    cislo: text('cislo').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.zakazkaId, t.firmaId] }),
    uniqueIndex('zakazka_cislo_firmy_cislo_uq').on(t.cislo),
    index('zakazka_cislo_firmy_firma_idx').on(t.firmaId),
  ],
)
