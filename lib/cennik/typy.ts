/**
 * Typy cenníka firmy (katalog_polozka + katalog_cena) pre čisté funkcie lib/cennik – bez DB a Reactu, použiteľné
 * na serveri aj v prehliadači. Čísla sú desatinné reťazce (`Cislo`), `null` = bez hodnoty (nie 0).
 */
import type { Cislo } from '@/lib/kalkulacia'

/** Odkiaľ je cena v histórii cien (rovnaké hodnoty ako enum `zdroj_ceny`). */
export type ZdrojCenyCennika = 'rucne' | 'cennik' | 'ponuka_dodavatela' | 'zakazka' | 'import'

/** Jeden záznam histórie cien položky cenníka. */
export type CenaCennika = {
  id: string
  /** dátum `YYYY-MM-DD`, od ktorého cena platí */
  platnostOd: string
  nakupMj: Cislo | null
  cennikovaCena: Cislo | null
  /** podiel 0 – 1 (0,12 = 12 %); null = 0 */
  rabat: Cislo | null
  /** predajná cena, za ktorú sa položka predala (história zákaziek); na výpočet sa nepoužíva */
  predajMj: Cislo | null
  zdroj: ZdrojCenyCennika
  zdrojPopis: string
  /** čas vzniku (ISO 8601) – pri rovnakom dátume platnosti platí neskôr zapísaná */
  vytvorene: string
}

/** Ceny, z ktorých sa skladá položka zákazky. */
export type ZakladCeny = Pick<CenaCennika, 'nakupMj' | 'cennikovaCena' | 'rabat'>

/**
 * Režim ceny položky z cenníka: `list` = cenníková cena s rabatom (predaj = cenník), `inherit` = nákup × (1 + prirážka
 * modulu), `bezCeny` = cenník cenu nemá (položka zákazky bude „bez ceny“, režim inherit bez nákupu).
 */
export type RezimCennika = 'list' | 'inherit' | 'bezCeny'

/** Položka cenníka v tvare, z ktorého vie vzniknúť položka zákazky (konfigurátor, „Pridať“). */
export type PolozkaCennikaZaklad = {
  id: string
  nazov: string
  mj: string
  /** údaje pre položku zákazky (výrobca, rozmer …) – bez miestnosti */
  udaje: Readonly<Record<string, string>>
  dodavatel: { id: string; nazov: string } | null
  /** null = 1 */
  predvoleneMnozstvo: Cislo | null
  /** kód výmery zákazky, null = bez väzby */
  predvolenaVazba: string | null
  /** aktuálna cena (posledná platná k dnešku), null = bez ceny */
  cena: ZakladCeny | null
}

/** Šablóna sekcie modulu (poradie krokov konfigurátora). */
export type SablonaSekcieCennika = { id: string; nazov: string; poradie: number }
