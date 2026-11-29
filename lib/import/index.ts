/**
 * Importér Excelu – verejné API.
 *
 * `importujExcel(subor)` → `{ rozpocet, problemy, zdroj, prehlad }`: rovnaký výsledok slúži na seed vzorovej zákazky
 * aj na „import ľubovoľného Excelu v rovnakej štruktúre s náhľadom pred uložením“.
 */
export { importujExcel, importujZosit } from './importer'
export { chybaUlozenia } from './ulozenie'
export { KONFIGURACIA_HARKOV, KONFIGURACIA_ZHRNUTIA } from './konfiguracia'
export { nacitajZositExcel } from './zosit'
export type { Bunka, Harok, HodnotaBunky, Zosit } from './zosit'
export { idPolozky, idSekcie } from './typy'
export type {
  KodProblemu,
  KonfiguraciaHarku,
  KonfiguraciaZhrnutia,
  MoznostiImportu,
  PrehladHarku,
  ProblemImportu,
  RolaStlpca,
  VysledokImportu,
  ZdrojPolozky,
} from './typy'
export { KOD_STAVBY, POZNAMKY_STAVBY, VAZBY_STAVBY, VYMERY_VZORU, vytvorVzorovuZakazku, vzorovaZakazkaZExcelu } from './vzor'
