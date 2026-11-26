/**
 * Dynamický konfigurátor – čisté funkcie enginu (docs/KONFIGURATOR-DYNAMICKY.md §3, §4): veličiny miestností,
 * podmienky, ceny, názvy, generátor riadkov, odhad a tvorba volieb; materiál z prác zdroja (`praca.ts`,
 * docs/KONFIGURATOR-MATERIAL.md §3). Typy sú v `typy.ts`.
 */
export type * from './typy'

export { hodnotaVeliciny, najcastejsiaVyska, r2, suctyMiestnosti, velicinyMiestnosti, VYCHODZI_VYPOCET_MIESTNOSTI, vyskaMiestnosti } from './miestnosti'
export type { VstupVeliciny } from './miestnosti'

export {
  hodnotaParametra,
  hodnotyVyskytu,
  jeParameterSVolbami,
  jeViditelny,
  platiPodmienkaStavu,
  platiPodmienkaVyskytu,
  predvolenaHodnota,
  vlastneVolbyParametra,
  volbyParametra,
  zvolenaVolba,
} from './podmienky'
export type { HodnotyVyskytu, Volba, ZvolenaHodnota } from './podmienky'

export {
  cenaPodlaVolby,
  cenaSucasti,
  cenaVyskytu,
  katalogCeny,
  klucCenyRiadku,
  klucCenySucasti,
  klucPolozky,
  klucPrepisu,
  maCenu,
  nakupZoSnimky,
  nakupZPredaja,
  pasmoPravidla,
  poliaCeny,
  r4,
  zdrojCeny,
} from './ceny'
export type { CenaSucasti, PoliaCeny } from './ceny'

export {
  BEZ_KUSOV,
  kodyVoVolbach,
  kusyVMiestnosti,
  kusyVyskytu,
  miestoKusu,
  obsadeneKusmi,
  rozdelenieNavrhu,
  splnaMiesto,
  zlucZaniknute,
  zvysokNavrhu,
} from './kusy'
export type { KusyVyskytu, MiestnostKusu } from './kusy'

export { kdeVyskytu, kratkyPopis, nazovZoSablony, textMiestnosti, textRozmeru } from './nazov'
export type { KontextNazvu, MiestnostiNazvu } from './nazov'

export {
  aktivneDlazdice,
  dlazdicaVlastnejPrace,
  dlazdiceModulu,
  generujModul,
  maVyskyt,
  platiStav,
  POLIA_GENEROVANE,
  polozkaZRiadku,
} from './generuj'
export type { DlazdicaVKroku, VstupGenerovania } from './generuj'

export {
  jedenKus,
  konfigZRychlehoStartu,
  najdiDlazdicu,
  navrhMnozstva,
  novyVyskyt,
  obsadeneMiestnosti,
  pridajZoStartu,
  rozmiestnenieStartu,
  TEXT_MIESTA_VECI,
  vyberMiestnosti,
} from './volby'
export type { MiestoVeci, MoznostiVyskytu, PreskocenieStartu, VysledokPridaniaZoStartu } from './volby'

export { modulZGenerovania, odhadVolieb } from './odhad'
export type { OdhadVolieb } from './odhad'

export {
  BEZ_VARIANTU,
  ceil6,
  klucAko,
  mnozstvoPrac,
  modulyOdporucani,
  odporucaniaSkupiny,
  odporucanyVariant,
  parametreSpotreby,
  percentoRezervy,
  pracaExistuje,
  praceSkupiny,
  praceZdroja,
  praceZdrojov,
  praceZPrace,
  platiPodmienkaPrace,
  velicinyPodlaKodu,
  vyhovujucePrace,
  vypocetSpotreby,
  zdrojeDefinicie,
  zdrojeGenerovania,
} from './praca'
export type { KontextSpotreby, PraceZdrojov, ZdrojZPrace } from './praca'
