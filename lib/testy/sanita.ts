/**
 * Testovacie dáta konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory (iba pre testy): definícia 09
 * s pevnými id položiek cenníka a sekciami cenníka firmy, snímka cien po naplnení (32 položiek firmy s vlastnou
 * prirážkou, 4 obnovené s cenou firmy a vlastnou prirážkou, 9 cien „príklad“ pri prirážke modulu 20 % – riadky
 * `inherit`), údaje položiek (výrobca, popis, rozmer, kód), miestnosti vzoru (`MIESTNOSTI_VZORU_01` so značkami –
 * WC má `wc`) a stavy konfigurátorov 01 (štart „Kúpeľňa“) a 03 (štarty „Iba kúpeľňa a WC“, „Kompletná“) pre plochy
 * práce a prepojenia.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { definiciaSanita, KOD_MODULU_09, NOVE_POLOZKY_09, POLOZKY_09, PRIKLADY_09 } from '@/lib/data/jadro/definicie/sanita'
import type { OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { DEFINICIA_01_ID, definicia01, idKatalogu01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from './konfigurator'
import { DEFINICIA_03_ID, definicia03, idKatalogu03, prazdnyKonfig03 } from './zdravotechnika'

export const DEFINICIA_09_ID = '99999999-9999-4999-8999-999999999999'

/** Prirážka modulu 09 v ostrej DB a vo vzore (Excel R74: predaj = nákup × 1,2). */
export const PRIRAZKA_09 = '0.2'

type PolozkaCennika = { nakup: string | null; predaj: string | null; mj: string; sekcia: string; udaje: Record<string, string> }

/** Položky cenníka 09 firmy (kópia ostrej DB 28. 11. 2026, `cennik-06-18.txt`): nákup, predaj, MJ, sekcia, údaje. */
export const CENNIK_09: Readonly<Record<string, PolozkaCennika>> = {
  Dlažba: { nakup: '27.683', predaj: '32', mj: 'm2', sekcia: 'Dlažba / Obklad', udaje: { popis: 'svetlo béžová', rozmer: '600 x 600', vyrobca: 'RAKO', kodProduktu: 'DAK63793' } },
  // zmes dvoch riadkov Excelu (cena mozaiky, údaje RAKO) – definícia ju nepoužíva (§4.1)
  Obklad: { nakup: '116.95', predaj: '135', mj: 'm2', sekcia: 'Dlažba / Obklad', udaje: { popis: 'svetlo béžová', rozmer: '600 x 1200', vyrobca: 'RAKO', kodProduktu: 'DAKV1793' } },
  'Škárovacia hmota': { nakup: '13.43', predaj: '15.25', mj: 'ks', sekcia: 'Dlažba / Obklad', udaje: { popis: 'aquastatic', vyrobca: 'Ceresit' } },
  Silikón: { nakup: '7.86', predaj: '9.133', mj: 'ks', sekcia: 'Dlažba / Obklad', udaje: { vyrobca: 'Ceresit' } },
  'Ukončovacie profily jolly': { nakup: null, predaj: null, mj: 'ks', sekcia: 'Dlažba / Obklad', udaje: {} },
  'Ukonč. lista L na dver. otvor': { nakup: '8.925', predaj: '10.267', mj: 'ks', sekcia: 'Dlažba / Obklad', udaje: { vyrobca: 'Aries' } },
  'Umývadlo na dosku': {
    nakup: '69.62',
    predaj: '75',
    mj: 'ks',
    sekcia: 'Umývadlá / Batérie',
    udaje: { popis: 'bez otvoru pre batériu a prepadu o šírke 60,5 cm', rozmer: '600x405x140', vyrobca: 'SAPHO', kodProduktu: 'CA590' },
  },
  'Pileta umývadlová': { nakup: '13.71', predaj: '18.042', mj: 'ks', sekcia: 'Umývadlá / Batérie', udaje: { vyrobca: 'SAPHO', kodProduktu: 'CV1002' } },
  'Polsifón nábytkový': { nakup: '6.18', predaj: '8.233', mj: 'ks', sekcia: 'Umývadlá / Batérie', udaje: { popis: 'pre úsporu miesta', vyrobca: 'Alcaplast', kodProduktu: 'A434' } },
  'Modul podom. pre umývadlo': { nakup: '88.75', predaj: '97.375', mj: 'ks', sekcia: 'Umývadlá / Batérie', udaje: { popis: 'pre nástennú bateriu', vyrobca: 'WERIT', kodProduktu: '174-92200000-00' } },
  // zmes dvoch riadkov Excelu (cena WC, kód umývadla) – definícia ju nepoužíva (§4.1)
  'Súprava kotviaca': { nakup: '25.75', predaj: '32.6', mj: 'set', sekcia: 'Umývadlá / Batérie', udaje: { rozmer: '135x175', vyrobca: 'WERIT', kodProduktu: '1733001000000' } },
  'Batéria umývadlová podom.': { nakup: '179.96', predaj: '220.5', mj: 'ks', sekcia: 'Umývadlá / Batérie', udaje: { popis: 'chróm', rozmer: '177', vyrobca: 'Tres', kodProduktu: 'K926230001' } },
  'Sprchové dvere posuvné': { nakup: '400.99', predaj: '507.583', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { popis: 'chróm, ľavé', rozmer: '1100mm', vyrobca: 'Radaway', kodProduktu: '3870150101L' } },
  'Prahová lišta': { nakup: '400.99', predaj: '507.583', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { popis: 'ANNEA, Black line', rozmer: '1000', vyrobca: 'Sanswiss', kodProduktu: 'SANE06' } },
  'Podlahový žľab': { nakup: '139.34', predaj: '155.83', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { rozmer: '1050mm', vyrobca: 'Alcaplast', kodProduktu: '104-1050' } },
  'Rošt pre podlahový žľab': { nakup: '34.5', predaj: '38.33', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { popis: 'lesklý', rozmer: '1050mm', vyrobca: 'Alcaplast', kodProduktu: 'LINE-1050L' } },
  'Sprchový set podomietkový': { nakup: '326.93', predaj: '404.2', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { popis: 'chróm', vyrobca: 'Tres', kodProduktu: 'K926228040' } },
  'Sprchová hlavica': { nakup: '43.15', predaj: '51.67', mj: 'ks', sekcia: 'Sprchový kút / Batéria', udaje: { popis: 'Project, Matt Black', rozmer: 'Ø 110 mm', vyrobca: 'Tres', kodProduktu: '29963112NM' } },
  Vaňa: { nakup: '218.12', predaj: '266', mj: 'ks', sekcia: 'Vaňa / Batéria', udaje: { popis: 'akrylát, biela', rozmer: '1300x700x390', vyrobca: 'Sapho', kodProduktu: '77511S' } },
  'Podstavec k vani': { nakup: '19.951', predaj: '24.33', mj: 'ks', sekcia: 'Vaňa / Batéria', udaje: { popis: 'nožičky k vani', rozmer: '600', kodProduktu: 'PO6060' } },
  'Sifón vaňový automat': { nakup: '14.42', predaj: '15.33', mj: 'ks', sekcia: 'Vaňa / Batéria', udaje: { popis: '57 cm, biely', rozmer: '570', vyrobca: 'ALCAPLAST', kodProduktu: 'A51BM' } },
  'Páska k vani': { nakup: '10.75', predaj: '14.142', mj: 'ks', sekcia: 'Vaňa / Batéria', udaje: { popis: 'zvukovoizolačná páska', rozmer: '3000', kodProduktu: '93400' } },
  'Vaňová batéria': { nakup: '394.24', predaj: '482.04', mj: 'ks', sekcia: 'Vaňa / Batéria', udaje: { popis: 'Project, Matt Black', vyrobca: 'Tres', kodProduktu: '21116101NM' } },
  'Modul podomietkový': { nakup: '87.69', predaj: '111', mj: 'ks', sekcia: 'WC', udaje: { popis: 'SLK Plus WC', rozmer: '500', vyrobca: 'WERIT', kodProduktu: '174-91100000-00' } },
  'Súprava zvukovej izolácie': { nakup: '9.12', predaj: '12.158', mj: 'ks', sekcia: 'WC', udaje: { vyrobca: 'Geberit', kodProduktu: '156050001' } },
  'Tlačítko ovládacie': { nakup: '28.44', predaj: '36', mj: 'ks', sekcia: 'WC', udaje: { popis: 'biely, matný chróm', vyrobca: 'WERIT', kodProduktu: '167-34000130-00' } },
  'Sedátko pomalé sklápanie': { nakup: '50.28', predaj: '56.5', mj: 'ks', sekcia: 'WC', udaje: { popis: 'Duraplast, softclose', vyrobca: 'Ideal Stand.', kodProduktu: 'T352701' } },
  'Závesné WC': { nakup: '100.22', predaj: '115.14', mj: 'ks', sekcia: 'WC', udaje: { popis: 'zadný odpad', rozmer: '360x300x530', vyrobca: 'Ideal Stand.', kodProduktu: 'T007801' } },
  'Radiátor rebrík': { nakup: '414.75', predaj: '481.2', mj: 'ks', sekcia: 'Radiátor / Ventilátor', udaje: { popis: 'chróm', rozmer: '600 X 790', vyrobca: 'P.M.H.', kodProduktu: 'AV2C' } },
  'Vykurovacia tyč HT2': { nakup: '150.2', predaj: '190.125', mj: 'ks', sekcia: 'Radiátor / Ventilátor', udaje: { popis: 'chróm, s termostatom', vyrobca: 'P.M.H.', kodProduktu: 'PMHHT2C300' } },
  Záslepka: { nakup: '1.52', predaj: '2.025', mj: 'ks', sekcia: 'Radiátor / Ventilátor', udaje: { vyrobca: 'Thermal', kodProduktu: '9990000057214' } },
  'Revízne dvierka': { nakup: null, predaj: null, mj: 'ks', sekcia: 'Radiátor / Ventilátor', udaje: {} },
  'Ventilátor axiálny s časov.': { nakup: '41.51', predaj: '52.542', mj: 'ks', sekcia: 'Radiátor / Ventilátor', udaje: { popis: 'biela', rozmer: '150 x 150', vyrobca: 'Sapho', kodProduktu: 'EI102' } },
  Vešiaky: { nakup: '9.96', predaj: '13.458', mj: 'ks', sekcia: 'Doplnky', udaje: { popis: 'Brúsená nehrdzavejúca oceľ', vyrobca: 'NIMCO', kodProduktu: 'UNM1305310' } },
  'Polička do sprchy pod obklad': { nakup: '150.64', predaj: '180.768', mj: 'ks', sekcia: 'Doplnky', udaje: { popis: 'ušľachtilá oceľ kartáčovaná', rozmer: '115x300', vyrobca: 'Schluter', kodProduktu: 'SW S1 D10 EB' } },
}

const NAZVY = [...Object.keys(CENNIK_09), ...NOVE_POLOZKY_09.map((p) => p.nazov)]

/** Id položky cenníka 09 podľa názvu (testy). */
export function idKatalogu09(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 09 nie je.`)
  return `00000000-0000-4000-8009-${String(i + 1).padStart(12, '0')}`
}

/** Sekcia položky cenníka 09 (firma aj nové položky). */
export function sekcia09(nazov: string): string | null {
  return CENNIK_09[nazov]?.sekcia ?? NOVE_POLOZKY_09.find((p) => p.nazov === nazov)?.sekcia ?? null
}

/**
 * Odkazy naplnenia s pevnými id (všetky položky existujú; `chybajuce` = názvy, ktoré cenník „nemá“): položky 09,
 * pri `modul` 01 a 03 ich testovacie id.
 */
export function odkazy09(chybajuce: readonly string[] = []): OdkazyNaplnenia {
  return {
    kat: (nazov, modul = KOD_MODULU_09) => {
      const n = nazov.trim()
      if (chybajuce.includes(n)) return null
      if (modul === 'stavba-praca') return idKatalogu01(n)
      if (modul === 'zdravotechnika') return idKatalogu03(n)
      return modul === KOD_MODULU_09 ? idKatalogu09(n) : null
    },
    sekcia: sekcia09,
    mj: (nazov) => CENNIK_09[nazov]?.mj ?? NOVE_POLOZKY_09.find((p) => p.nazov === nazov)?.mj ?? null,
    definicie: {},
  }
}

/** Definícia 09 s pevnými id a sekciami cenníka firmy (všetky položky existujú). */
export function definicia09(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaSanita(odkazy09()), ...zmena }
}

/** Cena položky po naplnení: firma, obnovená (cena firmy) alebo príklad (nové typy, jolly, revízne dvierka). */
export function cena09(nazov: string): { nakup: string; predaj: string; priklad: boolean } {
  const firma = CENNIK_09[nazov]
  if (firma?.nakup && firma.predaj) return { nakup: firma.nakup, predaj: firma.predaj, priklad: false }
  const priklad = PRIKLADY_09[nazov]
  if (priklad) return { nakup: priklad.nakup, predaj: priklad.predaj, priklad: true }
  const nova = NOVE_POLOZKY_09.find((p) => p.nazov === nazov)
  if (!nova) throw new Error(`Položka „${nazov}“ nemá cenu.`)
  return { nakup: nova.cena.nakup, predaj: nova.cena.predaj, priklad: nova.cena.druh === 'priklad' }
}

/**
 * Vlastná prirážka položky po naplnení (`doplnVlastnePrirazky`): položky s predajom ≠ round4(nákup × 1,2) dostanú
 * najkratšiu prirážku, ktorá dá ich predaj (Polsifón 0,3322, Vešiaky 0,3512, ostatné round10); príklady a Polička bez nej.
 */
export function vlastnaPrirazka09(nazov: string): string | null {
  const c = cena09(nazov)
  if (r4(d(c.nakup).times(d(PRIRAZKA_09).plus(1))).eq(d(c.predaj))) return null
  return najkratsiaPrirazka(c.nakup, c.predaj)
}

/** Údaje položky (karta, ponuka): firma, obnovená, inak žiadne. */
function udaje09(nazov: string): Record<string, string> {
  return { ...(CENNIK_09[nazov]?.udaje ?? NOVE_POLOZKY_09.find((p) => p.nazov === nazov)?.udaje ?? {}) }
}

/**
 * Snímka cien všetkých položiek cenníka 09 tak, ako ju dá `cenyKatalogovDb` po naplnení: nákup, predaj položiek
 * s vlastnou prirážkou (riadok `own`), štítok „príklad“, názov a údaje (`udajeCennika`).
 */
export function snimka09(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const nazov of NAZVY) {
    const c = cena09(nazov)
    const predaj = predajPriVlastnejPrirazke({ nakupMj: c.nakup, cennikovaCena: null }, vlastnaPrirazka09(nazov))
    const u = udaje09(nazov)
    out[idKatalogu09(nazov)] = {
      nakupMj: c.nakup,
      cennikovaCena: null,
      rabat: null,
      platnostOd: c.priklad ? '2026-11-28' : '2026-01-01',
      priklad: c.priklad,
      ...(predaj !== null ? { predaj } : {}),
      nazov,
      ...(Object.keys(u).length > 0 ? { udaje: u } : {}),
    }
  }
  return out
}

/** Prázdne voľby modulu 09 (so snímkou cien 09). */
export function prazdnyKonfig09(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_09_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka09(), ...zmena }
}

/** Voľby 09 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig09(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig09({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** Výskyt karty dlažby / obkladu na plochy práce 01 (`karta09('d1', 'dlazba60', ['k01'])`), rezerva 10 %. */
export function karta09(id: string, vyrobok: string, plochy: string[], x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: { vyrobok, rezerva: 'r10' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...(plochy.length > 0 ? { plochy: [...plochy].sort() } : {}), ...x }
}

/** Výskyt bez miestností (škárovacia hmota, silikón, lišta, jolly). */
export function doplnok09(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Výskyt veci s kusmi po miestnostiach (`vec09('u1', { m5: 1 }, 0, { parametre: { bat: 'podom' } })`). */
export function vec09(id: string, kusy: Record<string, number>, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** 7 miestností vzoru (m5 Kúpeľňa 2,4 × 1,8, m6 WC so značkou `wc`, m7 Chodba s 5 dverami). */
export function miestnosti09(): Miestnost[] {
  return miestnostiVzoru()
}

/** Voľby 01 po štarte „Kúpeľňa“ nad miestnosťami vzoru (dlažba Kúpeľňa + WC 5,67 m², obklad Kúpeľňa 20,24 m², …). */
export function konfig01Kupelna(miestnosti: Miestnost[] = miestnosti09()): KonfigModulu {
  const def = definicia01()
  return konfigZRychlehoStartu(def, def.rychleStarty.find((s) => s.id === 'kupelna')!, prazdnyKonfig({ definiciaId: DEFINICIA_01_ID }), miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov('p'))
}

/** Voľby 03 po štarte (`kupelna` = „Iba kúpeľňa a WC“, `kompletna` = „Kompletná zdravotechnika bytu“). */
export function konfig03Start(id: 'kupelna' | 'kompletna', miestnosti: Miestnost[] = miestnosti09()): KonfigModulu {
  const def = definicia03()
  return konfigZRychlehoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfig03({ definiciaId: DEFINICIA_03_ID }), miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov('z'))
}

/**
 * Stav ostatných konfigurátorov zákazky (zdroje generátora – plochy práce 01; `ine` akcií a štartov – prepojenia na
 * 01 a 03); `null` = konfigurátor bez volieb, `zapnute` = ktoré sú zapnuté.
 */
export function ine09(k01: KonfigModulu | null, k03: KonfigModulu | null = null, zapnute: { z01?: boolean; z03?: boolean } = {}): Record<string, ZdrojPrac> {
  return {
    'stavba-praca': { zapnuty: zapnute.z01 ?? true, definicia: definicia01(), konfig: k01 },
    zdravotechnika: { zapnuty: zapnute.z03 ?? true, definicia: definicia03(), konfig: k03 },
  }
}

/** Vstup generátora 09 (miestnosti vzoru, predvolené konštanty, zdroje 01 a 03). */
export function vstup09(konfig: KonfigModulu, zdroje: Record<string, ZdrojPrac> = ine09(konfig01Kupelna()), miestnosti: Miestnost[] = miestnosti09(), definicia = definicia09()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje }
}

/** Rozpočet s modulom 09 (prirážka 20 %) a miestnosťami vzoru. */
export function rozpocet09(konfig: KonfigModulu | null = null, miestnosti: Miestnost[] = miestnosti09()): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti,
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod: KOD_MODULU_09,
        poradie: 9,
        nazov: 'Batérie / sanita / obklad / dlažba / radiátory',
        skupina: 'povrchy',
        zapnuty: true,
        prirazka: PRIRAZKA_09,
        sekcie: [],
        polozky: [],
        poznamky: [],
        termin: { rezim: 'dohoda', od: null, do: null, text: '' },
        platby: [],
        konfig,
      },
    ],
  }
}

export { POLOZKY_09 }
