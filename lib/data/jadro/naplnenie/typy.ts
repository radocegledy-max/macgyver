/**
 * Naplnenie konfigurátorov 06 – 18 pri nasadení (docs/KOLO-K17.md K5, U25): tvar jedného riadku registra
 * (`NaplnenieModulu`) a výsledok naplnenia modulu. Každý modul má svoj súbor v `lib/data/jadro/naplnenie/<modul>.ts`
 * a jeden riadok v `register.ts`; spoločný pomocník (`pomocnik.ts`) ich naplní v transakcii `naplnSpravu` po 01 – 05.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, Uuid } from '@/lib/kalkulacia/konfigurator/typy'

/**
 * Cena položky, ktorú naplnenie zapíše (iba položke bez akéhokoľvek záznamu ceny):
 * - `priklad` – odhad (zdroj `rucne`, popis „Príklad z ukážky konfigurátora – overte“): rozhranie ukáže štítok
 *   „príklad“ a Kontrola pred odoslaním na ňu upozorní;
 * - `firmy` – cena firmy (zdroj `import`, `zdrojPopis` = odkiaľ: „ROZPOCET_VZOR_opraveny.xlsx, hárok …, riadok 8“) –
 *   napr. obnovená položka, ktorú import zlúčil s inou (docs/KONFIGURATOR-SANITA.md §4.1, J-N1-8); štítok „príklad“ nemá.
 *
 * `predaj` = predaj / MJ, ako ho má cenník (pri definícii s `predajZCennika` z neho naplnenie dopočíta vlastnú
 * prirážku, keď sa líši od nákup × (1 + prirážka konfigurátora)).
 */
export type CenaNaplnenia =
  | { druh: 'priklad'; nakup: Cislo; predaj: Cislo }
  | { druh: 'firmy'; nakup: Cislo; predaj: Cislo; zdrojPopis: string; cennikovaCena?: Cislo; rabat?: Cislo }

/**
 * Nová položka cenníka modulu. Založí sa, iba ak cenník modulu nemá aktívnu položku s tým istým názvom (po `trim()`);
 * inak sa použije tá (názov, MJ, sekcia, údaje ani prirážka sa jej nemenia – iba cena, ak žiadnu nemá).
 */
export type NovaPolozkaModulu = {
  nazov: string
  /** MJ v cenníku („ks“, „m2“, „bm“ – ako položky firmy) */
  mj: string
  /** sekcia v module (existujúca sekcia položiek firmy) */
  sekcia: string
  cena: CenaNaplnenia
  /** údaje do ponuky (výrobca, popis, rozmer, kód) – iba nová položka */
  udaje?: Readonly<Record<string, string>>
  /** vlastná prirážka pri založení (04: sekcia s 38 %); chýba = naplnenie ju dopočíta z ceny pri `predajZCennika` */
  vlastnaPrirazka?: Cislo
}

/**
 * Odkazy, nad ktorými sa skladá definícia (seed: databáza, testy: pevná mapa). Nové položky (`novePolozky`) sú
 * v nich už s id – definícia ich berie tým istým `kat(…)` ako položky firmy.
 */
export type OdkazyNaplnenia = {
  /**
   * id aktívnej položky cenníka podľa názvu (po `trim()`, pri zhode najmenšie id) v module `modul` (chýba = tento
   * modul); null = cenník ju nemá – naplnenie to zapíše do `chybajucePolozky` (voľba / riadok ostane bez ceny)
   */
  kat(nazov: string, modul?: string): Uuid | null
  /** sekcia položky cenníka tohto modulu podľa názvu; null = položka nie je alebo sekciu nemá */
  sekcia(nazov: string): string | null
  /** MJ položky cenníka tohto modulu podľa názvu; null / prázdna = položka nie je alebo MJ nemá */
  mj(nazov: string): string | null
  /**
   * aktívne definície ostatných konfigurátorov z databázy (01 – 05 a moduly naplnené skôr) – iba na čítanie, keď sa
   * definícia skladá nad iným konfigurátorom (vzor 02 nad 01); konfigurátory 06 – 18 plnené v tom istom behu tu nie sú
   */
  definicie: Readonly<Record<string, DefiniciaKonfiguratora>>
}

/**
 * Vlastné vynechanie krížových odkazov, ktoré so `zdroje` neprešli overením a spoločný pomocník ich nepozná (pozná
 * odporúčania `zKonfiguratora` a `prepojenie` dlaždíc): dostane definíciu a cesty chýb overenia (`kroky.0.dlazdice.1…`),
 * vráti definíciu bez nich a čo vynechal (vety do výstupu naplnenia: „zhoda počtov s konfigurátorom 01“).
 */
export type VynechanieOdkazov = (definicia: DefiniciaKonfiguratora, cesty: readonly string[]) => { definicia: DefiniciaKonfiguratora; vynechane: string[] }

/** Jeden riadok registra naplnení: čo pre modul pri nasadení založiť (iba ak modul ešte nemá žiadnu revíziu). */
export type NaplnenieModulu = {
  /** kód modulu z `lib/moduly` (06 – 18) */
  kod: string
  /** definícia nad odkazmi na cenník (čistá funkcia – volá sa aj v testoch s pevnými id) */
  definicia(k: OdkazyNaplnenia): DefiniciaKonfiguratora
  /** nové položky cenníka (príklad aj cena firmy) */
  novePolozky?: readonly NovaPolozkaModulu[]
  /** ceny „príklad“ existujúcim položkám modulu **bez akéhokoľvek záznamu ceny** (názov → nákup a predaj / MJ) */
  priklady?: Readonly<Record<string, { nakup: Cislo; predaj: Cislo }>>
  /** značky šablónam miestností podľa názvu (iba pridať): `{ 'Spálňa': ['spalna'] }` – zákazky sa nemenia */
  znackySablon?: Readonly<Record<string, readonly string[]>>
  /** vynechanie ďalších krížových odkazov, ktoré neprešli (zhoda počtov, plochy práce …) */
  vynechaj?: VynechanieOdkazov
}

/** Chýbajúca položka cenníka (`kat(…)` vrátil null). */
export type ChybajucaPolozka = { modul: string; nazov: string }

/** Čo naplnenie modulu urobilo (iba modul, ktorému sa založila revízia 1). */
export type VysledokModulu = {
  /** založené položky cenníka (z `novePolozky`; rovnomenná aktívna položka sa nezakladá) */
  novePolozky: number
  /** ceny „príklad“ (nové položky aj `priklady` existujúcim bez ceny) */
  cenyPrikladu: number
  /** ceny firmy (zdroj `import`) novým položkám */
  cenyFirmy: number
  /** položky cenníka modulu, ktoré dostali vlastnú prirážku podľa svojho predaja (iba definícia s `predajZCennika`) */
  vlastnePrirazky: number
  /** položky cenníka bez MJ, ktorým sa doplnila MJ riadku definície */
  doplneneMj: number
  /** šablóny miestností, ktorým pribudla značka */
  znackySablon: number
  /** položky, ktoré cenník nemá (voľby / riadky ostali bez ceny) – zoradené podľa modulu a názvu */
  chybajucePolozky: ChybajucaPolozka[]
  /** krížové odkazy, ktoré sa vynechali (v konfigurátore, na ktorý odkazujú, nesedia) – vety */
  vynechane: string[]
}

/** Výsledok naplnenia konfigurátorov 06 – 18: kód modulu → výsledok (iba moduly, ktorým sa založila definícia). */
export type VysledokModulov = Record<string, VysledokModulu>
