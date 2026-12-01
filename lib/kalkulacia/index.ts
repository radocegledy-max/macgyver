/**
 * Výpočtový engine Rozpočtu v2 – verejné API.
 *
 * Čisté funkcie bez závislosti na UI, DB a Next.js. Vstupy aj výstupy sú serializovateľné (čísla ako desatinné
 * reťazce s bodkou). Peniaze a množstvá sa počítajú výhradne v decimal.js; riadok sa nezaokrúhľuje, zaokrúhľuje sa
 * až súčet (ROUND_HALF_UP na 2 desatinné miesta).
 */
export type * from './typy'

export { vyhodnotVymery, vyhodnotVyraz, rozoberVyraz, tokenizujVyraz, zavislostiVyrazu, zavisiOd } from './vymery'
export type { UzolVyrazu, VysledokRozboru, VysledokTokenizacie, VysledokVyrazu } from './vymery'

export { vypocitajPolozku } from './polozka'
export type { KontextPolozky } from './polozka'

export { sucetRiadkov, vypocitajModul } from './modul'
export type { KontextModulu } from './modul'

export { vypocitajZakazku, zaokruhlenieSuctu } from './zakazka'
export type { MoznostiZakazky } from './zakazka'

export { efektivnaSadzba, vypocitajDph, vypocitajSplatky } from './dph'

export { prirazkaPreCiel } from './ciel'

export { marzaZPrirazky, prirazkaZMarze } from './marza'
export type { Ciel, VysledokCiela } from './ciel'

export { odhadZCasti, porovnanieSRozpoctom } from './odhad'
export type { CastOdhadu, OdhadSumy } from './odhad'

export { minimumModulu, rovnakeMinimum, skontrolujModul } from './kontroly'
export type { MinimalnaPrirazka, VstupKontrol } from './kontroly'

export { NB, eur, fcislo, fd, fpr, fq, mjL, norm, parseNum, pct, pct2, pctKratko, plural, prirazkaVPoli, tvarBalenia } from './format'

export type { CisloVstup } from './desatinne'
