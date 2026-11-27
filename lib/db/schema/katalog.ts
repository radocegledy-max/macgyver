import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { zdrojCeny } from './enumy.ts'
import { bytea, casovaPeciatka, cenaMj, mnozstvo, podiel, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'
import type { ViesJson } from './firma.ts'
import { zakazka } from './zakazka.ts'

/**
 * Dodávateľ (materiálu, práce). Položka má dodávateľa ako text (z Excelu), katalóg aj odkazom. Predvolený rabat
 * z cenníkovej ceny sa predvyplní pri novej cene jeho položky a použije pri importe riadku bez rabatu.
 */
export const dodavatel = pgTable(
  'dodavatel',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nazov: text('nazov').notNull(),
    ico: textPrazdny('ico'),
    /** DIČ, IČ DPH a adresa (migrácia 0014); `vies` = posledné overenie IČ DPH (zmena IČ DPH ho zruší). */
    dic: textPrazdny('dic'),
    icDph: textPrazdny('ic_dph'),
    adresa: textPrazdny('adresa'),
    vies: jsonb('vies').$type<ViesJson>(),
    kontakt: textPrazdny('kontakt'),
    email: textPrazdny('email'),
    telefon: textPrazdny('telefon'),
    web: textPrazdny('web'),
    poznamka: textPrazdny('poznamka'),
    /** Predvolený rabat z cenníkovej ceny (podiel 0 – 1, 0,12 = 12 %); `null` = žiadny. */
    predvolenyRabat: podiel('predvoleny_rabat'),
    aktivny: boolean('aktivny').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('dodavatel_nazov_uq').on(sql`lower(${t.nazov})`),
    check('dodavatel_predvoleny_rabat', sql`${t.predvolenyRabat} is null or (${t.predvolenyRabat} >= 0 and ${t.predvolenyRabat} <= 1)`),
  ],
)

/**
 * Obrázky položiek cenníka podľa obsahu (migrácia 0011): `id` = SHA-256 dát (hex), riadok sa nikdy nemení (trigger).
 * Duplikát položky zdieľa ten istý riadok; nepoužitý obrázok zmaže `db:uprac`. Typ (JPEG, PNG, WebP) a rozmery
 * určil server z obsahu súboru (lib/cennik/obrazok.ts).
 */
export const obrazokCennika = pgTable(
  'obrazok_cennika',
  {
    id: text('id').primaryKey(),
    typ: text('typ').notNull(),
    data: bytea('data').notNull(),
    sirka: integer('sirka').notNull(),
    vyska: integer('vyska').notNull(),
    /** veľkosť dát v bajtoch (do zoznamu a AuditLogu bez čítania dát) */
    velkost: integer('velkost').notNull(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
  },
  (t) => [
    check('obrazok_cennika_id', sql`${t.id} ~ '^[0-9a-f]{64}$'`),
    check('obrazok_cennika_typ', sql`${t.typ} in ('image/jpeg', 'image/png', 'image/webp')`),
    check('obrazok_cennika_rozmer', sql`${t.sirka} between 1 and 4000 and ${t.vyska} between 1 and 4000`),
    check('obrazok_cennika_velkost', sql`${t.velkost} = octet_length(${t.data}) and ${t.velkost} <= 1048576`),
  ],
)

/**
 * Údaje položky cenníka (jsonb) – rovnaké kľúče ako `polozka.udaje` (lib/konfigurator/udaje.ts): `vyrobca`, `popis`
 * (materiál / popis), `typ`, `orientacia`, `rozmer`, `kodProduktu`, `profesia`. Miestnosť do cenníka nepatrí
 * (je vlastnosťou zákazky), interné kľúče importu (`cislo`, `blok`, výrazy) tiež nie.
 */
export type UdajeCennikaJson = Record<string, string>

/**
 * Položka katalógu = **cenník firmy** (vzor pre položky rozpočtu, výber v konfigurátore, zdroj cien pre AI).
 * Ceny sú v histórii `katalog_cena`. Položka sa nemaže, archivuje sa (`aktivna = false`).
 */
export const katalogPolozka = pgTable(
  'katalog_polozka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Voliteľný kód (napr. kód produktu dodávateľa); jedinečný, kľúč párovania pri importe cenníka. */
    kod: text('kod'),
    nazov: text('nazov').notNull(),
    mj: textPrazdny('mj'),
    /** Voľný popis položky (číta ho AI). Do položky zákazky sa prenášajú `udaje`. */
    popis: textPrazdny('popis'),
    /** Kód modulu, do ktorého položka typicky patrí (napr. `stavba-praca`), `null` = všeobecná. */
    modulKod: text('modul_kod'),
    /** Názov sekcie v module (šablóna sekcií `sablona_sekcie`); prázdny = nezaradená. */
    sekcia: textPrazdny('sekcia'),
    /** Údaje, ktoré dostane položka zákazky pri výbere z cenníka (výrobca, rozmer …, bez miestnosti). */
    udaje: jsonb('udaje').$type<UdajeCennikaJson>().notNull().default({}),
    /** Poradie v sekcii (menšie skôr; pri zhode názov). */
    poradie: integer('poradie').notNull().default(0),
    /** Množstvo novej položky zákazky; `null` = 1. */
    predvoleneMnozstvo: mnozstvo('predvolene_mnozstvo'),
    /** Kód výmery (napr. `steny`), na ktorú sa množstvo naviaže, ak ju zákazka má a MJ sedí; `null` = bez väzby. */
    predvolenaVazba: text('predvolena_vazba'),
    /** Interná poznámka k položke cenníka (do zákazky ani ku klientovi nejde). */
    poznamka: textPrazdny('poznamka'),
    dodavatelId: uuid('dodavatel_id').references(() => dodavatel.id, { onDelete: 'set null' }),
    /**
     * Obrázok položky (`obrazok_cennika`, podľa obsahu); `null` = bez obrázka. `restrict`: obrázok, ktorý má niektorá
     * položka, sa nedá zmazať – upratovanie maže iba nepoužité, žiadna chyba ho položke potichu nevezme.
     */
    obrazokId: text('obrazok_id').references(() => obrazokCennika.id, { onDelete: 'restrict' }),
    /**
     * Vlastná prirážka položky (podiel, 0,38 = 38 %) – predaj = nákup × (1 + vlastná) v konfigurátore s „predajom
     * z cenníka“ (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.3, rozhodnutie koordinátora k15); `null` = prirážka
     * konfigurátora.
     */
    vlastnaPrirazka: podiel('vlastna_prirazka'),
    aktivna: boolean('aktivna').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('katalog_polozka_kod_uq').on(t.kod).where(sql`${t.kod} is not null`),
    index('katalog_polozka_modul_idx').on(t.modulKod),
    index('katalog_polozka_dodavatel_idx').on(t.dodavatelId),
    index('katalog_polozka_obrazok_idx').on(t.obrazokId).where(sql`${t.obrazokId} is not null`),
    check('katalog_polozka_udaje_objekt', sql`jsonb_typeof(${t.udaje}) = 'object'`),
    check('katalog_polozka_predvolene_mnozstvo', sql`${t.predvoleneMnozstvo} is null or ${t.predvoleneMnozstvo} > 0`),
    check('katalog_polozka_predvolena_vazba', sql`${t.predvolenaVazba} is null or ${t.predvolenaVazba} ~ '^[a-z_][a-z0-9_]{0,59}$'`),
    check('katalog_polozka_vlastna_prirazka', sql`${t.vlastnaPrirazka} is null or (${t.vlastnaPrirazka} >= 0 and ${t.vlastnaPrirazka} <= 100)`),
  ],
)

/**
 * História cien katalógovej položky. Platná cena k dátumu = posledný záznam s `platnost_od <= dátum`.
 * Každá cena má zdroj (AI navrhuje cenu iba so zdrojom).
 */
export const katalogCena = pgTable(
  'katalog_cena',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    katalogPolozkaId: uuid('katalog_polozka_id')
      .notNull()
      .references(() => katalogPolozka.id, { onDelete: 'cascade' }),
    platnostOd: date('platnost_od', { mode: 'string' }).notNull(),
    nakupMj: cenaMj('nakup_mj'),
    cennikovaCena: cenaMj('cennikova_cena'),
    rabat: podiel('rabat'),
    /** Predajná cena MJ, za ktorú sa položka reálne predala (história zákaziek). */
    predajMj: cenaMj('predaj_mj'),
    zdroj: zdrojCeny('zdroj').notNull(),
    /** Doplnenie zdroja čitateľné pre človeka (napr. „cenník Siko 2026/03“). */
    zdrojPopis: textPrazdny('zdroj_popis'),
    zdrojZakazkaId: uuid('zdroj_zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    dodavatelId: uuid('dodavatel_id').references(() => dodavatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('katalog_cena_platnost_idx').on(t.katalogPolozkaId, t.platnostOd.desc()),
    check('katalog_cena_rabat', sql`${t.rabat} is null or (${t.rabat} >= 0 and ${t.rabat} <= 1)`),
  ],
)
