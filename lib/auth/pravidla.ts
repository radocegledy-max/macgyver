/**
 * Pravidlá prihlásenia spoločné pre server aj prehliadač (bez závislostí na serveri).
 */

/** Minimálna dĺžka hesla (2FA je voliteľné, preto prísnejšie než predvolených 8). */
export const MIN_DLZKA_HESLA = 12
export const MAX_DLZKA_HESLA = 128

/** Kód chyby, keď používateľ s dočasným heslom volá niečo iné než zmenu hesla. */
export const KOD_MUSI_ZMENIT_HESLO = 'MUSI_ZMENIT_HESLO'
/** Kód chyby, keď je nové heslo rovnaké ako súčasné. */
export const KOD_ROVNAKE_HESLO = 'NOVE_HESLO_ROVNAKE'
