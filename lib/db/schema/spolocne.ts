import { customType, integer, numeric, text, timestamp } from 'drizzle-orm/pg-core'

/**
 * Spoločné typy stĺpcov schémy.
 *
 * Čísla (peniaze, množstvá, prirážky) sú v DB `numeric` a v aplikácii desatinné reťazce (`Cislo = string`):
 * Drizzle ich pri predvolenom režime vracia ako reťazec, takže sa nikdy nedostanú do `number`.
 * `null` znamená „bez hodnoty“ (bez ceny, bez množstva) a nikdy sa nezamieňa s 0.
 */

/** Časová pečiatka s časovým pásmom (server beží v UTC, zobrazuje sa v Europe/Bratislava). */
export const casovaPeciatka = (nazov: string) => timestamp(nazov, { withTimezone: true, mode: 'date' })

/** Množstvo a výmery: 3 desatinné miesta. */
export const mnozstvo = (nazov: string) => numeric(nazov, { precision: 14, scale: 3 })

/** Cena za MJ (nákup, pevná, cenníková): 4 desatinné miesta. */
export const cenaMj = (nazov: string) => numeric(nazov, { precision: 14, scale: 4 })

/**
 * Prirážka a rabat ako podiel (0,2 = 20 %): 10 desatinných miest.
 * Cieľová suma potrebuje presnú prirážku (napr. 9 000 € → 0,2143587421), import stačí 3 miesta.
 */
export const podiel = (nazov: string) => numeric(nazov, { precision: 14, scale: 10 })

/** Sadzba DPH ako podiel (0,23 = 23 %). */
export const sadzbaDph = (nazov: string) => numeric(nazov, { precision: 5, scale: 4 })

/** Binárne dáta (logo firmy do PDF). node-postgres vracia `Buffer`. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
})

/**
 * Stĺpce pre súbežnú úpravu (optimistic locking) na tabuľkách, ktoré sa editujú.
 *
 * - `verzia_riadku` sa zvyšuje pri **každej** zmene riadku. Zvyšuje ho trigger v DB
 *   (`rozpocet_zvys_verziu_riadku`, migrácia 0001), takže to nejde zabudnúť; dátová vrstva iba
 *   pridá podmienku `where verzia_riadku = :ocakavana` a pri 0 zmenených riadkoch hlási konflikt.
 * - `zmenene` nastaví ten istý trigger na `now()`, ak ho UPDATE výslovne nemení.
 * - `zmenil_id` vyplní dátová vrstva (kto zmenu urobil); pri zmazaní používateľa ostane `null`.
 *
 * `zmenil_id` odkazuje na `pouzivatel.id`; cudzí kľúč pridáva každá tabuľka sama (kvôli poradiu importov).
 */
export const sledovanieZmienBezOdkazu = () => ({
  verziaRiadku: integer('verzia_riadku').notNull().default(1),
  zmenene: casovaPeciatka('zmenene').notNull().defaultNow(),
})

export const textPrazdny = (nazov: string) => text(nazov).notNull().default('')
