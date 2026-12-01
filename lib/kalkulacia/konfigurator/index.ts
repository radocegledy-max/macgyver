/**
 * Dynamický konfigurátor – čisté funkcie enginu (docs/KONFIGURATOR-DYNAMICKY.md §3, §4): veličiny miestností,
 * podmienky, ceny, názvy, generátor riadkov, odhad a tvorba volieb; materiál z prác zdroja (`praca.ts`,
 * docs/KONFIGURATOR-MATERIAL.md §3). Typy sú v `typy.ts`.
 */
export type * from './typy'

export { hodnotaVeliciny, kodyOdvodene, najcastejsiaVyska, r2, suctyMiestnosti, velicinyMiestnosti, VYCHODZI_VYPOCET_MIESTNOSTI, vyskaMiestnosti } from './miestnosti'
export type { VstupVeliciny } from './miestnosti'

export {
  hodnotaParametra,
  hodnotyVyskytu,
  jeParameterSVolbami,
  jeViditelny,
  platiPodmienkaStavu,
  platiPodmienkaVyskytu,
  predvolenaHodnota,
  vlastnaRezerva,
  vlastneVolbyParametra,
  volbyParametra,
  zvolenaVolba,
} from './podmienky'
export type { HodnotyVyskytu, Volba, ZvolenaHodnota } from './podmienky'

export {
  cenaPodlaVolby,
  cenaSucasti,
  cenaZCennika,
  cenaVyskytu,
  katalogCeny,
  klucCenyRiadku,
  klucCenySucasti,
  klucPolozky,
  klucPrepisu,
  maCenu,
  nakupZoSnimky,
  nakupZPredaja,
  nasaCena,
  pasmoPravidla,
  poliaCeny,
  najkratsiaPrirazka,
  predajPriVlastnejPrirazke,
  prirazkaZPredaja,
  r4,
  volbaVyskytu,
  zdrojCeny,
} from './ceny'
export type { CenaSucasti, PoliaCeny, RezimCenyDefinicie } from './ceny'

export {
  BEZ_KUSOV,
  hodnotaPasma,
  kodyVoVolbach,
  kusyVMiestnosti,
  kusyVyskytu,
  miestoKusu,
  obsadeneKusmi,
  prazdneMiestnosti,
  navrhPodlaPlochy,
  parameterPodlaPlochy,
  plochaMiestnosti,
  rozdelenieNavrhu,
  skupinyPodlaPlochy,
  volbaPodlaPlochy,
  vykonNaM3Modulu,
  rozdelenieZvycajne,
  splnaMiesto,
  sucetKusov,
  veciKroku,
  zlucZaniknute,
  zvycajnyPocet,
  zvysokNavrhu,
} from './kusy'
export type { HodnotaPasma, KusyVyskytu, MiestnostKusu, NavrhPodlaPlochy, SkupinaPodlaPlochy } from './kusy'
export { cislaMimoRozsahu, mimoRozsahu } from './rozsah'
export type { CisloMimoRozsahu } from './rozsah'

export { kdeVyskytu, kratkyPopis, nazovZoSablony, textMiestnosti, textRozmeru } from './nazov'

export { dlazdiceNaDoplnenie, modulyVazieb, normalizujSlovo, obsahDefinicie, obsahZakazky, platiVazba, startDoplnenia, zodpovedaZaciatku } from './zakazka'
export type { DlazdicaNaDoplnenie } from './zakazka'

export { rovnakaMjKonfiguratora, sucetMnozstiev, sucetRiadkovVMj } from './sucty'
export type { KontextNazvu, MiestnostiNazvu } from './nazov'

export {
  aktivneDlazdice,
  cisloSucasti,
  delitelSucasti,
  dlazdicaVlastnejPrace,
  dlazdiceModulu,
  generujModul,
  jePridana,
  jeVecVMriezke,
  kratSucasti,
  maMiestnost,
  maVyskyt,
  nicNiePridane,
  parameterNasobku,
  platiStav,
  POLIA_GENEROVANE,
  polozkaZRiadku,
  pridaneVyskyty,
} from './generuj'
export type { DlazdicaVKroku, VstupGenerovania } from './generuj'

export {
  BEZ_VOLBY,
  jedenKus,
  jeKartaVeci,
  konfigZRychlehoStartu,
  najdiDlazdicu,
  nastavPodlaPlochy,
  navrhMnozstva,
  navrhPrepojenia,
  novyVyskyt,
  obsadeneMiestnosti,
  parameterKariet,
  plochyPreKartu,
  pridajZoStartu,
  rozmiestnenieStartu,
  startZOdporucania,
  TEXT_MIESTA_VECI,
  volbaKarty,
  vyberMiestnosti,
  vyskytySPrepojenia,
  zdrojPlochVolieb,
} from './volby'
export type { MiestoVeci, MoznostiVyskytu, PreskocenieStartu, SkupinaPrepojenia, VysledokPridaniaZoStartu } from './volby'

export { castiRiadkov, klucZluceneho, slugSekcie, zlucRiadky } from './zlucenie'

export { modulZGenerovania, odhadVolieb } from './odhad'
export type { OdhadVolieb } from './odhad'

export {
  BEZ_VARIANTU,
  ceil6,
  jednotkaZakladuSpotreby,
  klucAko,
  mnozstvoPrac,
  modulyNaCitanie,
  modulyOdporucani,
  odporucaniaSkupiny,
  odporucanyVariant,
  parametreSpotreby,
  percentoRezervy,
  pracaExistuje,
  rasterMiestnosti,
  sumaNaJednotku,
  sumaSkupinyNaJednotku,
  zakladSpotreby,
  praceSkupiny,
  praceZdroja,
  praceZdrojov,
  praceZPrace,
  platiPodmienkaPrace,
  velicinyPodlaKodu,
  vyhovujucePrace,
  vypocetSpotreby,
  zdrojeDefinicie,
  zdrojeMaterialu,
  zdrojeGenerovania,
} from './praca'
export type { KontextSpotreby, PraceZdrojov, ZdrojZPrace } from './praca'
