/**
 * Ukážkový príkaz asistenta (ANALYZA R27, R56) – placeholder príkazového poľa, prázdne pole ho spustí a hláška
 * nerozpoznaného príkazu ho ponúkne. Čistá funkcia bez serverových závislostí (volá ju panel aj server).
 *
 * - **Stavba – práca:** text dizajnu doslova („zaokrúhli predaj na 9 000 €“, Main:764, Main:1692).
 * - **Ostatné moduly – cieľ predaja:** okrúhla suma blízko predaja otvoreného modulu. Krok zaokrúhlenia závisí od prvej
 *   platnej číslice (rád e): 1 → 10^(e − 1), 2 – 9 → 5 × 10^(e − 1), najmenej 10 € – najbližší násobok je okrúhly
 *   a líši sa od predaja najviac o 5 % (prvá číslica 1) alebo 12,5 %: 983,61 € → krok 50 → 1 000 €; 1 881 € → krok 100 → 1 900 €;
 *   4 780,38 € → krok 500 → 5 000 €; 25 866,05 € → krok 5 000 → 25 000 €; pri 300 € a 40 000 € (už okrúhle) ďalší
 *   krok nahor – 350 € a 45 000 €. Pre Stavbu by pravidlo dalo tiež 9 000 € (súlad s dizajnom).
 *   Najprv sa skúsi najbližší násobok, potom násobok nad predajom; použije sa prvý, ktorý engine naozaj dosiahne
 *   (`prirazkaPreCiel`: aspoň jedna nacenená položka dedí prirážku modulu, prirážka nevyjde záporná) s prirážkou modulu
 *   najviac 100 % (`NAJVIAC_PRIRAZKA_UKAZKY`) – cieľ, ktorý by vyžadoval vyššiu prirážku (Batérie a sanita: 5 000 € pri
 *   165,79 %, Okná: 2 500 € pri 152 %), ako príklad nedáva zmysel. Ukážka tak vždy vytvorí návrh, keď ju prázdne pole
 *   spustí.
 * - **Nulový predaj alebo cieľ nedosiahnuteľný s prirážkou do 100 %** (Klimatizácie bez množstiev, Batérie a sanita,
 *   Okná): ak niektorá položka dedí prirážku modulu, príkaz na prirážku („zvýš prirážku na 15 %“ – najbližší vyšší
 *   násobok 5 %); `lib/ai/prikaz.ts` ho rozozná bez AI a engine ukáže zmenu predaja (pri nulovom predaji žiadnu).
 * - **Žiadna položka prirážku nededí** (Podlaha, Čalúnenie – pevné a vlastné ceny): cieľ ani prirážka nič nezmenia,
 *   ukážka je pridanie položky – to rieši AI nástrojom navrhni_polozky (`ai: true`).
 *
 * Sumy počíta engine (decimal.js), text má tvar dizajnu: celé eurá, tisíce oddelené medzerou, „€“ za medzerou.
 */
import type { Modul, Rozpocet, VysledokZakazky } from '@/lib/kalkulacia'
import { fcislo, NB, prirazkaPreCiel, vypocitajZakazku } from '@/lib/kalkulacia'
import type { Desatinne } from '@/lib/kalkulacia/desatinne'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { PRAVIDLA_CISEL } from '@/lib/operacie'

/** Text dizajnu Stavby (Main:764). */
export const UKAZKOVY_PRIKAZ_STAVBY = 'zaokrúhli predaj na 9 000 €'
const STAVBA = 'stavba-praca'
/** Ukážka pre modul, v ktorom prirážku modulu nededí žiadna položka (AI pridá položku bez ceny a množstva). */
export const UKAZKOVY_PRIKAZ_POLOZKY = 'pridaj položku Doprava'

export type UkazkovyPrikaz = {
  text: string
  /** dizajn (Stavba) · cieľ predaja · prirážka modulu · pridanie položky */
  druh: 'dizajn' | 'predaj' | 'prirazka' | 'polozka'
  /** príkaz potrebuje AI (bez AI by ho server nerozpoznal) */
  ai: boolean
}

/** Celé číslo v tvare dizajnu: „9 000“ (obyčajná medzera ako v texte dizajnu, nie pevná). */
const cele = (x: Desatinne) => fcislo(cislo(x), 0, 0).replaceAll(NB, ' ')

/** Krok zaokrúhlenia predaja: pri prvej platnej číslici 1 desatina rádu, inak polovica rádu; najmenej 10 €. */
export function krokZaokruhlenia(predaj: Desatinne): Desatinne {
  const rad = new D(10).pow(predaj.e)
  return D.max(10, rad.div(predaj.lt(rad.times(2)) ? 10 : 2))
}

/** Kandidáti cieľa predaja: najbližší násobok kroku, potom najbližší násobok nad predajom (iný než predaj, kladný). */
export function kandidatiCiela(predaj: Desatinne): Desatinne[] {
  const k = krokZaokruhlenia(predaj)
  const blizko = predaj.div(k).toDecimalPlaces(0, D.ROUND_HALF_UP).times(k)
  const nahor = predaj.div(k).toDecimalPlaces(0, D.ROUND_FLOOR).plus(1).times(k)
  return [blizko, nahor].filter((c, i, v) => c.gt(0) && !c.eq(predaj) && v.findIndex((x) => x.eq(c)) === i)
}

/** Najvyššia prirážka modulu (podiel, 1 = 100 %), pri ktorej je cieľ predaja ešte rozumný príklad. */
export const NAJVIAC_PRIRAZKA_UKAZKY = '1'

/**
 * Cieľ predaja, ktorý engine dosiahne zmenou prirážky modulu (rovnaké podmienky ako `navrhCiela`) s prirážkou najviac
 * `NAJVIAC_PRIRAZKA_UKAZKY` (aj presne 100 %).
 */
function dosiahnutelny(modul: Modul, ciel: Desatinne, vysledok: VysledokZakazky): boolean {
  const v = prirazkaPreCiel(modul, { typ: 'predaj', hodnota: cislo(ciel) }, { vymery: vysledok.vymery })
  return v.ok && !d(v.prirazka).gt(NAJVIAC_PRIRAZKA_UKAZKY)
}

/** Ukážkový príkaz pre otvorený modul (pravidlá v hlavičke súboru). `vysledok` = výsledok enginu celej zákazky. */
export function ukazkovyPrikaz(rozpocet: Rozpocet, modulKod: string, vysledok?: VysledokZakazky): UkazkovyPrikaz {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (modulKod === STAVBA || !modul) return { text: UKAZKOVY_PRIKAZ_STAVBY, druh: 'dizajn', ai: false }
  const vz = vysledok ?? vypocitajZakazku(rozpocet)
  const predaj = d(vz.moduly[modulKod]?.predaj.zaokruhlene ?? '0')
  if (predaj.gt(0)) {
    const ciel = kandidatiCiela(predaj).find((c) => dosiahnutelny(modul, c, vz))
    if (ciel) return { text: `zaokrúhli predaj na ${cele(ciel)} €`, druh: 'predaj', ai: false }
  }
  if (modul.polozky.some((p) => p.rezim === 'inherit')) {
    const percenta = d(modul.prirazka).times(100).div(5).toDecimalPlaces(0, D.ROUND_FLOOR).plus(1).times(5)
    if (!percenta.gt(d(PRAVIDLA_CISEL.prirazka.max).times(100))) return { text: `zvýš prirážku na ${cele(percenta)} %`, druh: 'prirazka', ai: false }
  }
  return { text: UKAZKOVY_PRIKAZ_POLOZKY, druh: 'polozka', ai: true }
}
