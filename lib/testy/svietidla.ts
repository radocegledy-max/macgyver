/**
 * Testovacie dáta konfigurátora 10 Svietidlá (iba pre testy): cenník firmy (hárok „Svietidlá“ – prirážka modulu 50 %,
 * 4 položky s vlastnou prirážkou po naplnení: IDEAL LUX 0,4285714286, BRAZOS 0,25, WORKS 0,2497951752, EYE 0,25 –
 * pevné ceny Excelu), 3 nové položky s cenou „príklad“ (LED pás IP20 / IP65 v m, zdroj), definícia 10 s pevnými id,
 * prázdne voľby so snímkou cien a stav konfigurátora 04 pre prepojenie (`ine`).
 */
import type { Miestnost } from '@/lib/kalkulacia'
import type { KonfigModulu, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { definiciaSvietidla, NOVE_POLOZKY_10, POLOZKY_10, SEKCIA_10 } from '@/lib/data/jadro/definicie/svietidla'
import { cennikModulu } from './cennik-modulu'
import { definicia04, miestnostiSablony04, prazdnyKonfig04 } from './elektroinstalacia'
import { idVyskytov } from './konfigurator'

export const DEFINICIA_10_ID = '10101010-1010-4010-8010-101010101010'

/** Predvolená prirážka konfigurátora 10 (vzor: predaj = nákup × 1,5; 4 položky pevnou cenou). */
export const PRIRAZKA_10 = '0.5'

const P = POLOZKY_10
const R = (popis: string, vyrobca: string, kodProduktu: string) => ({ popis, vyrobca, kodProduktu })
export const CENNIK_10 = cennikModulu({
  skupina: '8010',
  prirazka: PRIRAZKA_10,
  sekcia: SEKCIA_10,
  cennik: {
    [P.zavesneMale]: { nakup: '37.1', predaj: '53', mj: 'ks', udaje: R('Priemer: 130 mm\nVýška: min 175 / max 2265 mm\nMateriál: kov\nFarba: biela\nSvetelný zdroj: GU10 max 1 x 28W\nStupeň ochrany: IP 20', 'IDEAL LUX', 'IDL 232690') },
    [P.nastenne]: { nakup: '24.5328', predaj: '30.666', mj: 'ks', udaje: R('Materiál pochrómovaná oceľ, sklo\nVýkon max. 1 x 25W\nIP krytie IP44 Zdroj: 3 W Led 370 Lm 3000 K', 'NOWODVORSKI', 'NOW 6948') },
    [P.zavesne]: { nakup: '43.94', predaj: '54.916', mj: 'ks', udaje: R('Priemer 33.00cm\nVýška 110.00cm\nMateriál lakovaná oceľ\nVýkon max. 1 x 60W\nIP krytie IP20 Zdroj: 10,5 W Led 1521 Lm 3000 K', 'NOWODVORSKI', 'NOW 6612') },
    [P.bodove]: { nakup: '20.6', predaj: '25.75', mj: 'ks', udaje: R('Šírka 9.00cm\nVýška 11.00cm\nFarba čierna\nMateriál ABS, lakovaná oceľ\nVýkon max. 1 x 10W / GU10\nIP krytie IP20', 'NOWODVORSKI', 'NOW 8930') },
    [P.plafon]: { nakup: '24.17', predaj: '36.255', mj: 'ks', udaje: R('Stropná kruhová LED plafoniera s minimalistickým rámčekom, biela. 230V, 3000K, LED 10W 800 lm Ra 80', 'Rendl', 'R12842') },
    [P.tienidlo]: { nakup: '50', predaj: '75', mj: 'ks', udaje: R('DOUBLE 40/30 tienidlo Chintz svetlo sivá/biele PVC, textil max. 23W', 'Rendl', 'R11553') },
    [P.difuzer]: { nakup: '11.38', predaj: '17.07', mj: 'ks', udaje: R('Kruhový difuzér pre textilné tienidla, mliečny akrylát.', 'Rendl', 'G11867') },
    [P.kombix]: {
      nakup: '75.45',
      predaj: '113.175',
      mj: 'ks',
      udaje: R(
        'Závesné svietidlo s centrálnou stropnou základňou a dvomi jednotlivými textilnými závesmi s kovovou päticou E27. Závesy sú opatrené stropnym chrómovým úchytom, ktorý je umiestnený do individuálnej vziadelnosti od základne. Dĺžka káblu 3 m.',
        'Rendl',
        'R11781',
      ),
    },
    [P.plafon30]: { nakup: '57.5', predaj: '86.25', mj: 'ks', udaje: R('Stropná kruhová LED plafoniera s minimalistickým rámčekom, biela. 230V LED 30W 3000K', 'Rendl', 'R12844') },
    // staré položky bez ceny (ks) – definícia ich nepoužíva (K4)
    'LED pás kúpeľňa': { nakup: null, predaj: null, mj: 'ks', udaje: { vyrobca: 'LED Eco' } },
    'LED pás izba': { nakup: null, predaj: null, mj: 'ks', udaje: { vyrobca: 'LED Eco' } },
  },
  nove: NOVE_POLOZKY_10,
})

/** Definícia 10 s pevnými id (všetky položky existujú). */
export const definicia10 = () => definiciaSvietidla(CENNIK_10.odkazy())

/** Prázdne voľby modulu 10 (so snímkou cien). */
export function prazdnyKonfig10(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_10_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: CENNIK_10.snimka(), ...zmena }
}

/**
 * Stav 04 pre prepojenie (`ine`): štart „Kompletná elektroinštalácia bytu“ nad `miestnosti` (zvyčajné počty svetiel –
 * WC 1, Kúpeľňa 3, Kuchyňa 3, Obývačka 2, izby 2, Chodba 3 so značkou `chodba`, inak 1; voľba „Stropné“) alebo `konfig`.
 */
export function ine04(miestnosti: Miestnost[] = miestnostiSablony04(), konfig?: KonfigModulu, zapnuty = true): Record<string, ZdrojPrac> {
  const d04 = definicia04()
  const k = konfig ?? konfigZRychlehoStartu(d04, d04.rychleStarty[0]!, prazdnyKonfig04(), miestnosti, { ...VYCHODZI_VYPOCET_MIESTNOSTI }, idVyskytov('e'))
  return { elektroinstalacia: { zapnuty, definicia: d04, konfig: k } }
}
