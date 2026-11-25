import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { bytea, casovaPeciatka, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'

/**
 * Uložený výsledok overenia IČ DPH vo VIES (jsonb `vies` pri firme, dodávateľovi a klientovi zákazky, migrácia 0014):
 * stav (platné / neplatné), overené číslo (normalizované, s kódom krajiny), čas overenia (ISO 8601, `requestDate` VIES)
 * a čo VIES vrátil – názov a adresa (prázdne = krajina ich neposkytuje alebo číslo je neplatné). „VIES neodpovedá“ sa
 * neukladá. Výsledok platí iba pre `icDph` – zmena IČ DPH ho zruší (dátová vrstva ho pri zmene čísla vynuluje).
 */
export type ViesJson = {
  stav: 'platne' | 'neplatne'
  icDph: string
  kedy: string
  nazov: string
  adresa: string
}

/**
 * Firma, ktorá vystavuje ponuku (migrácia 0014): všetko, čo bolo do kola k9 v `nastavenia` (údaje firmy, logo, texty
 * a platnosť ponuky), raz pre každú firmu. Práve jedna je predvolená (dostane ju nová zákazka bez výberu, sprievodca,
 * import, zo vzoru) a predvolená je vždy aktívna. Neaktívna firma sa novým zákazkám neponúka, existujúce si ju nechajú.
 * Firma použitá v zákazke sa nedá zmazať (FK `zakazka.firma_id` restrict). Prázdne pole = v ponuke zástupný text.
 */
export const firma = pgTable(
  'firma',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nazov: textPrazdny('nazov'),
    ico: textPrazdny('ico'),
    dic: textPrazdny('dic'),
    icDph: textPrazdny('ic_dph'),
    adresa: textPrazdny('adresa'),
    /** Logo do PDF (obrázok) a jeho MIME typ; `null` = `[LOGO FIRMY]`. */
    logo: bytea('logo'),
    logoTyp: text('logo_typ'),
    /** Texty ponuky pre klienta: úvod nad položkami, záver pod súčtami, platnosť v dňoch od vydania. */
    ponukaUvod: textPrazdny('ponuka_uvod'),
    ponukaZaver: textPrazdny('ponuka_zaver'),
    ponukaPlatnostDni: integer('ponuka_platnost_dni').notNull().default(30),
    /** Posledné overenie IČ DPH vo VIES; `null` = neoverené. */
    vies: jsonb('vies').$type<ViesJson>(),
    /**
     * Platiteľ DPH (migrácia 0015). Neplatiteľ: ponuky jeho zákaziek sú bez DPH (engine počíta so sadzbou 0, jedna
     * suma „Spolu“, v ponuke veta „Dodávateľ nie je platiteľ DPH.“); sadzba a prenesenie uložené na verzii sa nemenia.
     * Odoslaná verzia má údaj v snímke ponuky.
     */
    platitelDph: boolean('platitel_dph').notNull().default(true),
    /**
     * Predpona čísla zákazky a ponuky (migrácia 0015): 0 – 6 znakov `A–Z0–9` (veľké písmená, bez diakritiky), medzi
     * firmami jedinečná – aj prázdna (najviac jedna firma bez predpony). Číslo zákazky = `PREDPONA-RRRR-NNN`, pri
     * prázdnej `RRRR-NNN`. Zmena platí iba pre nové čísla (trigger `pridel_cislo`).
     */
    predponaCisla: textPrazdny('predpona_cisla'),
    aktivna: boolean('aktivna').notNull().default(true),
    predvolena: boolean('predvolena').notNull().default(false),
    /** Poradie v zozname a vo výbere (menšie skôr). */
    poradie: integer('poradie').notNull().default(0),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    // najviac jedna predvolená (aspoň jednu stráži dátová vrstva – predvolená sa nedá zmazať ani deaktivovať)
    uniqueIndex('firma_predvolena_uq').on(t.predvolena).where(sql`${t.predvolena}`),
    // predpona je uložená veľkými písmenami (CHECK) – jedinečnosť bez ohľadu na veľkosť písmen stačí obyčajným indexom
    uniqueIndex('firma_predpona_cisla_uq').on(t.predponaCisla),
    index('firma_poradie_idx').on(t.poradie),
    check('firma_logo', sql`(${t.logo} is null) = (${t.logoTyp} is null)`),
    check('firma_platnost_ponuky', sql`${t.ponukaPlatnostDni} between 1 and 365`),
    check('firma_predvolena_aktivna', sql`not ${t.predvolena} or ${t.aktivna}`),
    check('firma_vies', sql`${t.vies} is null or jsonb_typeof(${t.vies}) = 'object'`),
    check('firma_nazov', sql`char_length(${t.nazov}) <= 200`),
    check('firma_predpona_cisla', sql`${t.predponaCisla} ~ '^[A-Z0-9]{0,6}$'`),
  ],
)
