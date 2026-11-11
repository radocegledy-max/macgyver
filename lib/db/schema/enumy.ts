import { pgEnum } from 'drizzle-orm/pg-core'

/** Stav zákazky: Rozpracované / Odoslané / Schválené / Realizácia / Ukončené. */
export const stavZakazky = pgEnum('stav_zakazky', ['rozpracovane', 'odoslane', 'schvalene', 'realizacia', 'ukoncene'])

/**
 * Stav verzie rozpočtu. Iba `rozpracovana` sa dá meniť; ostatné stavy sú uzamknuté
 * (odoslaná verzia je nemenná, ďalšia zmena = nová verzia).
 */
export const stavVerzie = pgEnum('stav_verzie', ['rozpracovana', 'odoslana', 'schvalena', 'zamietnuta'])

/** Skupina modulu (farba v dizajne, `data-g`). */
export const skupinaModulu = pgEnum('skupina_modulu', ['stavba', 'povrchy', 'interier', 'rezia'])

/** Režim ceny položky (Handoff, typ `Polozka.rezim`). */
export const rezimCeny = pgEnum('rezim_ceny', ['inherit', 'own', 'fixed', 'list'])

/** Pôvod zmeny v AuditLogu. */
export const zdrojZmeny = pgEnum('zdroj_zmeny', ['rucne', 'ai', 'import', 'system'])

/** Stav AI návrhu: čaká / prijatý / zamietnutý. */
export const stavAiNavrhu = pgEnum('stav_ai_navrhu', ['caka', 'prijaty', 'zamietnuty'])

/** Odkiaľ je cena v histórii cien katalógu (AI cenu bez zdroja nenavrhne). */
export const zdrojCeny = pgEnum('zdroj_ceny', ['rucne', 'cennik', 'ponuka_dodavatela', 'zakazka', 'import'])
