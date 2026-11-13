/**
 * Zostavy konfigurátora – čisté funkcie (server aj prehliadač): rozvinutie zostavy nad cenníkom a výmerami zákazky,
 * výber používateľa, súhrn (engine) a jedna dávka operácií pridania; výber konfigurátora → nová zostava; texty.
 * Dáta a zápis sú v lib/data/sprava/zostavy.ts a lib/sprava/akcie.ts.
 */
export type * from './typy'
export {
  hlavnaSekcia,
  klucSkupiny,
  krokPoctu,
  maPocet,
  NAJVIAC_ZOSTAV,
  nasobiPocet,
  nasobokVymery,
  nazovVymery,
  novaPolozkaZRiadku,
  operacieVymer,
  operacieZostavy,
  pocetZTextu,
  popisKodu,
  navrhSPoctom,
  predvoleneVolby,
  rozvinZostavu,
  suhrnVyberu,
  vybraneRiadky,
  vyberRiadok,
  vymeryNavrhu,
  zmenMnozstvo,
  zostavaZVyberu,
  zostavyPasu,
} from './zostava'
export type {
  ChybajucaVymera,
  DoplnenaVymera,
  DovodVynechania,
  KontextRozvinutia,
  NavrhZostavy,
  PolozkaNovejZostavy,
  PridanieZostavy,
  RiadokZostavy,
  SuhrnVyberu,
  UpozornenieRiadku,
  VolbaRiadku,
  VolbyZostavy,
  VybranyRiadok,
  VynechanaPolozka,
  ZdrojMnozstva,
  ZostavaPasu,
} from './zostava'
export { textKoeficientu, textNasobku, textPoctu, textPravidla, textPridania, textUpozornenia, textVynechania, textZdroja } from './texty'
