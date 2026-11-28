/**
 * Testovacie dáta konfigurátora 17 Klimatizácie (iba pre testy): definícia 17 s pevnými id položiek cenníka, sekciami
 * a MJ zo vzoru, snímka cien tak, ako ju dá cenník po naplnení (všetky ceny = nákup × 1,1 – riadky `inherit`; 5 nových
 * súprav a 6 prác s cenou „príklad“), miestnosti vzoru so značkou `spalna` pri Spálni (šablóna po naplnení 17 – K3)
 * a pomocníci na voľby.
 */
import type { Miestnost } from '@/lib/kalkulacia'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaKlimatizacie, NOVE_POLOZKY_17, POLOZKY_17, PRIKLADY_17, SEKCIE_17, ZNACKA_SPALNA } from '@/lib/data/jadro/definicie/klimatizacie'
import type { OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { miestnostiVzoru } from './konfigurator'

export const DEFINICIA_17_ID = '17171717-1717-4717-8717-171717171717'

/** Prirážka modulu 17 (overené v kópii ostrej – §4.3). */
export const PRIRAZKA_17 = '0.1'

const { material: M, prace: P } = SEKCIE_17
const P17 = POLOZKY_17

/** Položky cenníka `klimatizacie` (cenník 06 – 18): nákup (null = bez ceny vo firme), MJ, sekcia. */
export const CENNIK_17: Readonly<Record<string, { nakup: string | null; mj: string; sekcia: string }>> = {
  [P17.cerpadlo]: { nakup: '49.7', mj: 'ks', sekcia: M },
  [P17.hadicka6]: { nakup: '0.56', mj: 'm', sekcia: M },
  [P17.hadica16]: { nakup: '0.98', mj: 'm', sekcia: M },
  [P17.hadica20]: { nakup: '1.15', mj: 'm', sekcia: M },
  [P17.skatula]: { nakup: '8', mj: 'ks', sekcia: M },
  [P17.zlab]: { nakup: '15.63', mj: 'ks', sekcia: M },
  [P17.prechod]: { nakup: '4.33', mj: 'ks', sekcia: M },
  [P17.kryt]: { nakup: '2.5', mj: 'ks', sekcia: M },
  [P17.uholL]: { nakup: '4.25', mj: 'ks', sekcia: M },
  [P17.uholP]: { nakup: '4.5', mj: 'ks', sekcia: M },
  [P17.koleno]: { nakup: '4', mj: 'ks', sekcia: M },
  [P17.kut]: { nakup: '2.5', mj: 'ks', sekcia: M },
  [P17.roh]: { nakup: '2.85', mj: 'ks', sekcia: M },
  [P17.spojka]: { nakup: '1.3', mj: 'ks', sekcia: M },
  [P17.rura14]: { nakup: '2.9', mj: 'm', sekcia: M },
  [P17.rura38]: { nakup: '4.1', mj: 'm', sekcia: M },
  [P17.rura12]: { nakup: '5.46', mj: 'm', sekcia: M },
  [P17.strop]: { nakup: '39.5', mj: 'ks', sekcia: M },
  [P17.silentbloky]: { nakup: '5', mj: 'bal', sekcia: M },
  [P17.stena35]: { nakup: '17.5', mj: 'ks', sekcia: M },
  [P17.stena50]: { nakup: '19', mj: 'ks', sekcia: M },
  [P17.hmozdinka]: { nakup: '5', mj: 'ks', sekcia: M },
  [P17.strecha35]: { nakup: '35', mj: 'ks', sekcia: M },
  [P17.strecha50]: { nakup: '36.5', mj: 'ks', sekcia: M },
  [P17.zem35]: { nakup: '27.5', mj: 'bal', sekcia: M },
  [P17.zem50]: { nakup: '31', mj: 'bal', sekcia: M },
  [P17.montazVnut]: { nakup: null, mj: 'ks', sekcia: P },
  [P17.montazVonk]: { nakup: null, mj: 'ks', sekcia: P },
  [P17.kladenie]: { nakup: null, mj: 'm', sekcia: P },
  [P17.montazKond]: { nakup: null, mj: 'ks', sekcia: P },
  [P17.montazZlabov]: { nakup: null, mj: 'm', sekcia: P },
  [P17.vykruzenie]: { nakup: '8.8', mj: 'ks', sekcia: P },
  [P17.prieraz]: { nakup: '8.8', mj: 'ks', sekcia: P },
  [P17.tlakova]: { nakup: null, mj: 'ks', sekcia: P },
  [P17.cestovne]: { nakup: '7', mj: 'ks', sekcia: P },
  [P17.sut]: { nakup: '60', mj: 'ks', sekcia: P },
  ...Object.fromEntries(NOVE_POLOZKY_17.map((p) => [p.nazov, { nakup: null, mj: p.mj, sekcia: p.sekcia }])),
}

const NAZVY = Object.keys(CENNIK_17)

/** Id položky cenníka 17 podľa názvu (testy). */
export function idKatalogu17(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov.trim())
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 17 nie je.`)
  return `00000000-0000-4000-8017-${String(i + 1).padStart(12, '0')}`
}

/** Odkazy na cenník testu (17 pevné id, sekcie a MJ); `chybajuce` = názvy, ktoré cenník „nemá“. */
export function odkazy17(chybajuce: readonly string[] = []): OdkazyNaplnenia {
  return {
    kat: (nazov, modul) => (chybajuce.includes(nazov) || (modul !== undefined && modul !== 'klimatizacie') ? null : idKatalogu17(nazov)),
    sekcia: (nazov) => CENNIK_17[nazov]?.sekcia ?? null,
    mj: (nazov) => CENNIK_17[nazov]?.mj ?? null,
    definicie: {},
  }
}

/** Definícia 17 s pevnými id, sekciami a MJ vzoru (všetky položky existujú). */
export function definicia17(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaKlimatizacie(odkazy17()), ...zmena }
}

/** Nákup / MJ položky po naplnení (firmy, príklad prác, príklad nových súprav). */
export function nakup17(nazov: string): string | null {
  return CENNIK_17[nazov]?.nakup ?? PRIKLADY_17[nazov]?.nakup ?? NOVE_POLOZKY_17.find((p) => p.nazov === nazov)?.cena.nakup ?? null
}

/** Snímka cien všetkých položiek 17 (ako `cenyKatalogovDb` po naplnení): nákup, „príklad“ pri nových a prácach, názov. */
export function snimka17(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const nazov of NAZVY) {
    const priklad = CENNIK_17[nazov]!.nakup === null
    out[idKatalogu17(nazov)] = { nakupMj: nakup17(nazov), cennikovaCena: null, rabat: null, platnostOd: priklad ? '2026-11-28' : '2026-01-01', priklad, nazov }
  }
  return out
}

/** Prázdne voľby modulu 17 (so snímkou cien 17). */
export function prazdnyKonfig17(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_17_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka17(), ...zmena }
}

/** Voľby 17 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig17(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig17({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** 7 miestností vzoru (m1 – m7) so značkou `spalna` pri Spálni (šablóna po naplnení 17). */
export function miestnosti17(): Miestnost[] {
  return miestnostiVzoru().map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, ZNACKA_SPALNA] } : m))
}

/** Vstup generátora 17 (miestnosti vzoru so `spalna`, predvolené konštanty). */
export function vstup17(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnosti17(), definicia = definicia17()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}
