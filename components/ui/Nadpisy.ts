/**
 * Triedy nadpisov pod nadpisom obrazovky (Vzhľad B §2) – jedna stupnica v celej aplikácii:
 *
 * | trieda          | veľkosť      | kde                                                                         |
 * |-----------------|--------------|-----------------------------------------------------------------------------|
 * | `NADPIS_CASTI`  | 18 px / 800  | časť obrazovky (`h2` nad boxom aj v hlavičke boxu) – Správa, Ponuka, Údaje   |
 * |                 |              | zákazky, Môj účet; nadpis dialógu a panela                                   |
 * | `NADPIS_BLOKU`  | 15 px / 800  | blok vnútri časti alebo panela (`h3`: Poznámky, Termín, Položky zostavy)     |
 *
 * Nadpis obrazovky (30 px / 800) kreslí `HlavickaObrazovky`; štítok stĺpca a skupiny (11 px / 800 verzálkami) je
 * utilita `stitok-stlpca`.
 */
export const NADPIS_CASTI = 'text-lg font-extrabold leading-7 tracking-[-0.01em] text-ink'

/** Nadpis bloku vnútri časti alebo panela (15 px / 800). */
export const NADPIS_BLOKU = 'text-[15px] font-extrabold text-ink'
