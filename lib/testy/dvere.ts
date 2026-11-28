/**
 * Testovacie dáta konfigurátora 11 Dvere (iba pre testy): definícia 11 s pevnými id položiek cenníka a sekciami Excelu,
 * snímka cien tak, ako ju dá cenník po naplnení (7 položiek firmy s vlastnou prirážkou – riadky `own`, púzdro
 * s cenníkovou cenou 1 045 € a rabatom 15 % – `list`, krídla a mušľa pri prirážke modulu 25 % – `inherit`, nová kľučka
 * „príklad“), údaje položiek a pomocníci na voľby.
 */
import type { Miestnost } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaDvere, NOVE_POLOZKY_11, POLOZKY_11, SEKCIE_11 } from '@/lib/data/jadro/definicie/dvere'
import type { OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { idKatalogu01, miestnostiVzoru } from './konfigurator'

export const DEFINICIA_11_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

/** Prirážka modulu 11 (overené v kópii ostrej – §5.3). */
export const PRIRAZKA_11 = '0.25'

type PolozkaTestu = { nakup: string; predaj: string; sekcia: string; udaje: Record<string, string>; cennikova?: string; rabat?: string; nova?: true }

const { vstupne: V, puzdro: PU, interierove: I, posuvne: P, kovanie: K } = SEKCIE_11
const VSTUPNE_UDAJE = { popis: 'CPL -šedé, trieda RC2 - DPB 2', rozmer: '1970 x 800', vyrobca: 'Solodoor', orientacia: 'Pravé' }

/** Položky cenníka `dvere` (cenník 06 – 18): nákup, predaj (`predaj_mj`), sekcia, údaje; nová kľučka „príklad“. */
export const CENNIK_11: Readonly<Record<string, PolozkaTestu>> = {
  [POLOZKY_11.vstupne]: { nakup: '431.8', predaj: '482', sekcia: V, udaje: VSTUPNE_UDAJE },
  [POLOZKY_11.zarubnaVstupna]: { nakup: '165.65', predaj: '183', sekcia: V, udaje: VSTUPNE_UDAJE },
  [POLOZKY_11.bezpKlucka]: { nakup: '44.13', predaj: '49.4256', sekcia: V, udaje: {} },
  [POLOZKY_11.vlozka]: { nakup: '30.88', predaj: '40.144', sekcia: V, udaje: {} },
  [POLOZKY_11.prah]: { nakup: '17.03', predaj: '19.5845', sekcia: V, udaje: { popis: 'DUB 12 - Bielený lakovaný', rozmer: '800 x 150', kodProduktu: 'EAN: 8584138207446' } },
  [POLOZKY_11.puzdro]: {
    nakup: '888.25',
    predaj: '1045',
    sekcia: PU,
    udaje: { popis: 'jednokrídlové + sada drevo pre púzdra AKTIVE + tichý doraz obojstranný', rozmer: '800mm/št. výška', vyrobca: 'JAP' },
    cennikova: '1045',
    rabat: '0.15',
  },
  [POLOZKY_11.kridlo]: { nakup: '63.47', predaj: '79.3375', sekcia: I, udaje: { vyrobca: 'Solodoor' } },
  [POLOZKY_11.zarubna]: { nakup: '175.59', predaj: '195.1', sekcia: I, udaje: { popis: '110', rozmer: '1970x600', vyrobca: 'Solodoor', kodProduktu: 'CPL 60 biela' } },
  [POLOZKY_11.posuvne]: { nakup: '63.47', predaj: '79.3375', sekcia: P, udaje: { vyrobca: 'Solodoor' } },
  [POLOZKY_11.musla]: { nakup: '63.47', predaj: '79.3375', sekcia: K, udaje: { popis: 'Nikel matný', kodProduktu: '2647Z' } },
  [POLOZKY_11.doprava]: { nakup: '18', predaj: '18', sekcia: K, udaje: {} },
  ...Object.fromEntries(NOVE_POLOZKY_11.map((p) => [p.nazov, { nakup: p.cena.nakup, predaj: p.cena.predaj, sekcia: p.sekcia, udaje: { ...(p.udaje ?? {}) }, nova: true as const }])),
}

const NAZVY = Object.keys(CENNIK_11)

/** Id položky cenníka 11 podľa názvu (testy). */
export function idKatalogu11(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov.trim())
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 11 nie je.`)
  return `00000000-0000-4000-8011-${String(i + 1).padStart(12, '0')}`
}

/** Odkazy na cenník testu: 11 pevné id a sekcie, 01 cez `idKatalogu01`; `chybajuce` = názvy, ktoré cenník „nemá“. */
export function odkazy11(chybajuce: readonly string[] = []): OdkazyNaplnenia {
  return {
    kat: (nazov, modul) => {
      if (chybajuce.includes(nazov)) return null
      if (modul === 'stavba-praca') return idKatalogu01(nazov)
      return modul === undefined || modul === 'dvere' ? idKatalogu11(nazov) : null
    },
    sekcia: (nazov) => CENNIK_11[nazov]?.sekcia ?? null,
    mj: (nazov) => (CENNIK_11[nazov] ? 'ks' : null),
    definicie: {},
  }
}

/** Definícia 11 s pevnými id a sekciami Excelu (všetky položky existujú). */
export function definicia11(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaDvere(odkazy11()), ...zmena }
}

/**
 * Vlastná prirážka po naplnení 11: položky firmy s predajom ≠ round4(nákup × 1,25) a bez cenníkovej ceny dostanú
 * najkratšiu prirážku (vstupné 0,1162575266, zárubňa DPB2 0,1047389073, kľučka 0,12, vložka 0,3, prah 0,15, obložková
 * zárubňa 0,1111111111, doprava 0); krídla, mušľa a kľučka „príklad“ nie, púzdro (cenníková cena) nie.
 */
export function vlastnaPrirazka11(nazov: string): string | null {
  const p = CENNIK_11[nazov]
  if (!p || p.cennikova !== undefined || r4(d(p.nakup).times(d(PRIRAZKA_11).plus(1))).eq(d(p.predaj))) return null
  return najkratsiaPrirazka(p.nakup, p.predaj)
}

/** Snímka cien všetkých položiek 11 (ako `cenyKatalogovDb` po naplnení): nákup, predaj / cenníková cena, názov, údaje. */
export function snimka11(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, p] of Object.entries(CENNIK_11)) {
    const predaj = predajPriVlastnejPrirazke({ nakupMj: p.nakup, cennikovaCena: p.cennikova ?? null }, vlastnaPrirazka11(nazov))
    out[idKatalogu11(nazov)] = {
      nakupMj: p.nakup,
      cennikovaCena: p.cennikova ?? null,
      rabat: p.rabat ?? null,
      platnostOd: p.nova ? '2026-11-28' : '2026-01-01',
      priklad: p.nova === true,
      ...(predaj !== null ? { predaj } : {}),
      nazov,
      udaje: { ...p.udaje },
    }
  }
  return out
}

/** Prázdne voľby modulu 11 (so snímkou cien 11). */
export function prazdnyKonfig11(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_11_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka11(), ...zmena }
}

/** Voľby 11 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig11(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig11({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** Vstup generátora 11 (miestnosti vzoru, predvolené konštanty). */
export function vstup11(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiVzoru(), definicia = definicia11()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}
