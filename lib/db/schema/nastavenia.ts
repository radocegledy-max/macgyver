import { sql } from 'drizzle-orm'
import { bigint, boolean, check, integer, jsonb, numeric, pgTable, smallint, text } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { PREDVOLENY_VYPOCET_MIESTNOSTI, type VypocetMiestnostiJson } from './rozpocet.ts'
import { bytea, podiel, sadzbaDph, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'
import type { NastaveniaDiktatora } from '@/lib/diktator/typy'
import type { SablonaHarmonogramu } from '@/lib/harmonogram/typy'

/**
 * Nastavenia aplikácie – vždy presne jeden riadok (`id = 1`, vloží ho migrácia 0001).
 *
 * Stĺpce `firma_*` a `ponuka_*` sú **zastarané, zmazať v ďalšom kole**: od migrácie 0014 sú údaje firmy, logo a texty
 * ponuky v tabuľke `firma` (migrácia z nich založila prvú, predvolenú firmu). Aplikácia ich už nečíta ani nemení;
 * ostávajú iba kvôli návratu na predošlé vydanie, ktoré ich číta.
 */
export const nastavenia = pgTable(
  'nastavenia',
  {
    id: smallint('id').primaryKey().default(1),
    /** zastarané (migrácia 0014 → `firma`), zmazať v ďalšom kole */
    firmaNazov: textPrazdny('firma_nazov'),
    firmaIco: textPrazdny('firma_ico'),
    firmaDic: textPrazdny('firma_dic'),
    firmaIcDph: textPrazdny('firma_ic_dph'),
    firmaAdresa: textPrazdny('firma_adresa'),
    /** Logo do PDF (obrázok) a jeho MIME typ; `null` = `[LOGO FIRMY]`. */
    firmaLogo: bytea('firma_logo'),
    firmaLogoTyp: text('firma_logo_typ'),
    predvolenaSadzbaDph: sadzbaDph('predvolena_sadzba_dph').notNull().default('0.23'),
    predvolenaPrirazka: podiel('predvolena_prirazka').notNull().default('0.2'),
    /** Minimálna prirážka pre kontrolu „prirážka pod minimom“; `null` = bez kontroly. */
    minimalnaPrirazka: podiel('minimalna_prirazka'),
    /** AI pre celú aplikáciu (zákazka ju vie vypnúť zvlášť). */
    aiZapnute: boolean('ai_zapnute').notNull().default(true),
    /** Denný limit tokenov (vstup + výstup) na používateľa; `null` = bez limitu. */
    aiDennyLimitTokenov: bigint('ai_denny_limit_tokenov', { mode: 'number' }).default(1_000_000),
    /** Denný limit nákladov na používateľa v USD; `null` = bez limitu. */
    aiDennyLimitNakladovUsd: numeric('ai_denny_limit_nakladov_usd', { precision: 12, scale: 4 }).default('5'),
    /** zastarané (migrácia 0014 → `firma`), zmazať v ďalšom kole – texty ponuky: úvod nad položkami, záver pod nimi. */
    ponukaUvod: textPrazdny('ponuka_uvod'),
    ponukaZaver: textPrazdny('ponuka_zaver'),
    /** zastarané (migrácia 0014 → `firma`), zmazať v ďalšom kole – platnosť ponuky v dňoch od vydania. */
    ponukaPlatnostDni: integer('ponuka_platnost_dni').notNull().default(30),
    /** Cena cenníka staršia než toľko mesiacov sa v konfigurátore označí „stará cena“; `null` = bez upozornenia. */
    staraCenaMesiacov: integer('stara_cena_mesiacov'),
    /** Konštanty výpočtu plôch miestností (Správa); pri založení zákazky sa skopírujú do verzie. */
    vypocetMiestnosti: jsonb('vypocet_miestnosti').$type<VypocetMiestnostiJson>().notNull().default(PREDVOLENY_VYPOCET_MIESTNOSTI),
    /**
     * „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“ (migrácia 0018, kolo k25 R1) – iba predvolený režim formulára
     * ceny a importu v Správe; cenník ostáva bez DPH (cena s DPH sa pri zadaní prepočíta sadzbou `predvolena_sadzba_dph`).
     * Predvolené `false` = dnešné správanie. Staršie vydanie stĺpec nečíta.
     */
    zadanieCienSDph: boolean('zadanie_cien_s_dph').notNull().default(false),
    /** Číselník profesií s farbami a predvolené nadväznosti etáp harmonogramu (migrácia 0019); `null` = vstavaná šablóna. */
    harmonogramSablona: jsonb('harmonogram_sablona').$type<SablonaHarmonogramu>(),
    /** Konfigurácia nástroja Diktátor (migrácia 0020): zapnuté firmy, číslovanie, šablóny krokov a externé osoby. */
    diktatorNastavenia: jsonb('diktator_nastavenia').$type<NastaveniaDiktatora>(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('nastavenia_jediny_riadok', sql`${t.id} = 1`),
    check('nastavenia_sadzba_dph', sql`${t.predvolenaSadzbaDph} >= 0 and ${t.predvolenaSadzbaDph} <= 1`),
    check(
      'nastavenia_limity',
      sql`(${t.aiDennyLimitTokenov} is null or ${t.aiDennyLimitTokenov} >= 0) and (${t.aiDennyLimitNakladovUsd} is null or ${t.aiDennyLimitNakladovUsd} >= 0)`,
    ),
    check('nastavenia_logo', sql`(${t.firmaLogo} is null) = (${t.firmaLogoTyp} is null)`),
    check('nastavenia_platnost_ponuky', sql`${t.ponukaPlatnostDni} between 1 and 365`),
    check('nastavenia_stara_cena', sql`${t.staraCenaMesiacov} is null or ${t.staraCenaMesiacov} between 1 and 120`),
  ],
)
