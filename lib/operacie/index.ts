/**
 * Operácie – jediný spôsob zmeny dát (ANALYZA §5). Zdieľa ich klient (obchod, UI), server (ukladanie, AuditLog)
 * aj AI (návrhy operácií). Čisté funkcie bez Reactu a DB.
 */
export type * from './typy'

export {
  idSchema,
  kodModuluSchema,
  kodVymerySchema,
  modulSchema,
  modulZmenySchema,
  NAJVIAC_OPERACII,
  novaPolozkaSchema,
  operaciaSchema,
  operacieSchema,
  platbaSchema,
  polozkaSchema,
  polozkaZmenySchema,
  rezimCenySchema,
  rozpocetSchema,
  rozpocetZmenySchema,
  sekciaSchema,
  terminSchema,
  TYPY_OPERACII,
  vymeraSchema,
  vymeraZmenySchema,
  miestnostZmenySchema,
} from './schemy'

export {
  idDefinicieSchema,
  kodMiestnostiSchema,
  konfigKlucSchema,
  konfigModuluSchema,
  miestnostSchema,
  podmienkaVyskytuSchema,
  podmienkaPraceSchema,
  kladneMnozstvo,
  delitelSchema,
  percentoSchema,
  RE_ID_DEFINICIE,
  RE_KOD_MIESTNOSTI,
  RE_KLUC_POLOZKY,
  RE_KLUC_PREPISU,
  RE_KONFIG_KLUC,
  RE_ZNACKA,
  idVyskytuSchema,
  rozmiestnenieSchema,
  snimkaCenySchema,
  uuidSchema,
  volbaCenySchema,
  volbaInfoSchema,
  volbaPriplatkuSchema,
  volbaVyskySchema,
  vypocetMiestnostiSchema,
  znackaSchema,
  farbaSchema,
  zdrojVlastnejPraceSchema,
  poliaVolby,
  prepisCenySchema,
  vyskytSchema,
  vlastnaDlazdicaSchema,
} from './schemy-konfiguratora'

export { normalizujKonfig, normalizujMiestnost, normalizujVypocet, normalizujVyskyt } from './konfig'

export { kanonicke, naPresnost, PRAVIDLA_CISEL, rovnakeCisla } from './cisla'
export type { DruhCisla } from './cisla'

export { mapaChyb, overOperaciu, textChyby } from './validacia'
export type { VysledokOverenia } from './validacia'

export { aplikujDavku, aplikujOperaciu, rovnake } from './aplikuj'

export {
  dotknuteEntity,
  KLUC_ROZPOCTU,
  klucMiestnosti,
  klucModulu,
  klucOperacie,
  klucPolozky,
  klucSekcie,
  klucVymery,
  rozlozKluc,
  zlucOperacie,
} from './entity'
export type { KlucEntity, TypEntity } from './entity'

export { rozdielDavky } from './rozdiel'
export type {
  HodnotyPolozky,
  MoznostiRozdielu,
  RozdielDavky,
  RozdielModulu,
  RozdielSuctov,
  SuctyRozdielu,
  VysledokRozdielu,
  ZmenaEntity,
  ZmenaPola,
  ZmenaPolozky,
} from './rozdiel'

export {
  cielovaPrirazka,
  doplnCenu,
  doplnCeny,
  novaPolozka,
  odstranPoznamku,
  odstranSplatku,
  pridajPolozku,
  pridajPoznamku,
  pridajSplatku,
  pridajSplatkuDoSuctu,
  upravModul,
  upravPolozku,
  upravPoznamku,
  upravRozpocet,
  upravSplatku,
  upravVymeru,
  vlozZoSchranky,
  vratVazbu,
  zapisBunku,
  zmenRezim,
  zmenTermin,
} from './bunka'
export type { RezimEditora, VysledokCielovejPrirazky } from './bunka'

export * from './sekcie'

export { nastavVazbuPolozky, odstranPolozku, presunPolozku, upravUdajPolozky } from './polozky'

export { davkaSchema, vysledokUlozeniaSchema } from './protokol'
export type { Davka, KonfliktUlozenia, Ulozit, VerzieEntit, VysledokUlozenia, ZdrojZmeny } from './protokol'
