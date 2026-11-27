/**
 * Testovacie dáta konfigurátora 05 Podlaha (iba pre testy): definícia 05 s pevnými id položiek cenníka, snímka cien
 * (nákup a predaj cenníka firmy – 4 položky s vlastnou prirážkou po seede, 2 nové položky s cenou „príklad“ pri
 * prirážke modulu 20 %), údaje položiek (výrobca, dekor, rozmer, kód), miestnosti vzoru (`MIESTNOSTI_VZORU_01`) a stav
 * konfigurátora 01 s plávajúcou podlahou (laminát v Obývačke, Spálni, Detskej izbe a Chodbe) pre prepojenie.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaPodlaha, NOVE_POLOZKY_05, POLOZKY_05, SEKCIA_05 } from '@/lib/data/jadro/definicie/podlaha'
import { DEFINICIA_01_ID, definicia01, miestnostiVzoru, prazdnyKonfig } from './konfigurator'

export const DEFINICIA_05_ID = '55555555-5555-4555-8555-555555555555'

/** Predvolená prirážka konfigurátora 05 (overené koordinátorom v ostrej DB – §10.1). */
export const PRIRAZKA_05 = '0.2'

/** Položky cenníka `podlaha` firmy (ostrá DB, §10.1): nákup, predaj (`predaj_mj`), MJ a údaje. */
export const CENNIK_05: Readonly<Record<string, { nakup: string; predaj: string; mj: string; udaje: Record<string, string> }>> = {
  [POLOZKY_05.laminat]: { nakup: '16.715', predaj: '21.708', mj: 'm2', udaje: { popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10', vyrobca: 'EGGER', kodProduktu: 'EHL085' } },
  [POLOZKY_05.podlozka]: { nakup: '39.057', predaj: '49.4462', mj: 'bal', udaje: { vyrobca: 'EGGER', kodProduktu: '5341500B' } },
  [POLOZKY_05.sokel]: { nakup: '6.156', predaj: '8.0644', mj: 'ks', udaje: { popis: 'Dub white', rozmer: '60x17x2400', vyrobca: 'EGGER', kodProduktu: '6210501' } },
  [POLOZKY_05.prechod]: { nakup: '24.13', predaj: '30.5245', mj: 'ks', udaje: { vyrobca: 'EGGER', kodProduktu: 'EF3P00329' } },
}

const NAZVY = [...Object.keys(CENNIK_05), ...NOVE_POLOZKY_05.map((p) => p.nazov)]

/** Id položky cenníka 05 podľa názvu (testy). */
export function idKatalogu05(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 05 nie je.`)
  return `00000000-0000-4000-8005-${String(i + 1).padStart(12, '0')}`
}

/** Definícia 05 s pevnými id (všetky položky existujú, sekcia „Materiál“). */
export function definicia05(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaPodlaha({ kat: idKatalogu05, nova: (p) => idKatalogu05(p.nazov), sekcia: () => SEKCIA_05 }), ...zmena }
}

/**
 * Vlastná prirážka položky po seede 05: položky firmy, ktorých predaj ≠ round4(nákup × 1,2), dostanú najkratšiu
 * prirážku, ktorá dá ich predaj (laminát 0,2987137302, podložka 0,266, sokel 0,31, prechodová 0,265); nové bez nej.
 */
export function vlastnaPrirazka05(nazov: string): string | null {
  const p = CENNIK_05[nazov]
  if (!p || r4(d(p.nakup).times(d(PRIRAZKA_05).plus(1))).eq(d(p.predaj))) return null
  return najkratsiaPrirazka(p.nakup, p.predaj)
}

/**
 * Snímka cien všetkých položiek cenníka 05 tak, ako ju dá `cenyKatalogovDb` po seede: nákup, predaj položiek
 * s vlastnou prirážkou, názov a údaje (`udajeCennika`); nové položky s cenou „príklad“ (bez predaja – riadok `inherit`).
 */
export function snimka05(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, p] of Object.entries(CENNIK_05)) {
    const predaj = predajPriVlastnejPrirazke({ nakupMj: p.nakup, cennikovaCena: null }, vlastnaPrirazka05(nazov))
    out[idKatalogu05(nazov)] = { nakupMj: p.nakup, cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false, ...(predaj !== null ? { predaj } : {}), nazov, udaje: { ...p.udaje } }
  }
  for (const p of NOVE_POLOZKY_05) {
    out[idKatalogu05(p.nazov)] = { nakupMj: p.prikladNakup, cennikovaCena: null, rabat: null, platnostOd: '2026-11-27', priklad: true, nazov: p.nazov, udaje: { ...p.udaje } }
  }
  return out
}

/** Prázdne voľby modulu 05 (so snímkou cien 05). */
export function prazdnyKonfig05(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_05_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka05(), ...zmena }
}

/** Výskyt podlahy s voľbou výrobku a miestnosťami (`podlaha('p1', 'laminat', ['m1'])`). */
export function podlaha05(id: string, vyrobok: string, miestnosti: string[], x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: { vyrobok, rezerva: 'r5' }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Výskyt doplnku (podložka, sokel, prechod) bez miestností. */
export function doplnok05(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby 05 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig05(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig05({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** Podlaha (výskyty) a tri doplnky naraz. */
export function sDoplnkami05(podlahy: Vyskyt[], x: Partial<KonfigModulu> = {}): KonfigModulu {
  return konfig05({ podlaha: podlahy, podlozka: [doplnok05('d1')], sokel: [doplnok05('d2')], prechod: [doplnok05('d3')] }, x)
}

/** 7 miestností vzoru (m1 – m7: Obývačka 5,2 × 4,2 · Kuchyňa · Spálňa · Detská izba · Kúpeľňa · WC · Chodba s 5 dverami). */
export function miestnosti05(): Miestnost[] {
  return miestnostiVzoru()
}

/** Kódy plávajúcej podlahy 01 vo vzore (`NA_LAMINAT` – Obývačka, Spálňa, Detská izba, Chodba). */
export const POKLADKA_01 = ['m1', 'm3', 'm4', 'm7']

/**
 * Stav konfigurátora 01 pre prepojenie (`KontextAkcie.ine`, `ZakladPohladu.ine`): plávajúca podlaha laminát v `kody`
 * a voliteľne ďalšie výskyty (vinyl, vlastný typ); `zapnuty` = modul 01 zapnutý.
 */
export function ine01(vyskyty: Vyskyt[] = [{ id: 'pl1', parametre: { typ: 'lam' }, miestnosti: [...POKLADKA_01], vlastne: null, kusy: null, rozmer: null, sucasti: {} }], zapnuty = true): Record<string, ZdrojPrac> {
  return {
    'stavba-praca': { zapnuty, definicia: definicia01(), konfig: prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty } } }) },
  }
}

/** Vstup generátora 05 (miestnosti vzoru, predvolené konštanty; prepojenie do generátora nevstupuje). */
export function vstup05(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnosti05(), definicia = definicia05()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/** Rozpočet s modulom podlaha (prirážka 20 %) a miestnosťami vzoru. */
export function rozpocet05(konfig: KonfigModulu | null = null, miestnosti: Miestnost[] = miestnosti05()): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti,
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod: 'podlaha',
        poradie: 5,
        nazov: 'Podlaha',
        skupina: 'stavba',
        zapnuty: true,
        prirazka: PRIRAZKA_05,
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
