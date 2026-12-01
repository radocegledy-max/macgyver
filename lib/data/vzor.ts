/**
 * Vzor firmy (kolo k24 a-A2, R5): vzorová zákazka zo seedu s pevným id – „Zo vzoru“ kopíruje jej poslednú verziu
 * (zdroj sa nemení, `lib/data/jadro/zakazky.ts`). Bez závislostí: číta ho server (stráž archivácie) aj prehliadač
 * (štítok v zozname zákaziek, pás v ráme).
 */

/** Pevné id vzorovej zákazky (seed `lib/data/jadro/seed.ts`). */
export const VZOR_ZAKAZKA_ID = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

/** Je zákazka vzorom firmy? */
export function jeVzorFirmy(zakazkaId: string | null | undefined): boolean {
  return zakazkaId === VZOR_ZAKAZKA_ID
}

/** Tichý štítok vzoru v zozname zákaziek. */
export const STITOK_VZORU = 'vzor firmy'

/** Tichý pás v otvorenom vzore (rám zákazky). */
export const VETA_VZORU = 'Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru.'

/** Archivovať a obnoviť vzor smie iba správca (rozhranie aj server). */
export const ARCHIVACIA_VZORU = 'Vzor firmy archivuje a obnovuje iba správca.'
