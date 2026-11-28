/**
 * Testovacie dáta konfigurátora 07 Okná (iba pre testy): definícia 07 s pevnými id položiek cenníka, snímka cien tak,
 * ako ju dá cenník po naplnení (okno firmy 3-dielne s vlastnou prirážkou – riadok `own`, set montáže firmy pri prirážke
 * modulu 0, 4 nové položky „príklad“ s vlastnou prirážkou 0,14 a montáž za okno bez nej), údaje položiek, miestnosti
 * vzoru v troch variantoch značiek a stav konfigurátora 01 pre odporúčanie a zhodu počtov.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { modulPodlaKodu, type ModulKatalog } from '@/lib/moduly'
import { definiciaOkna, NOVE_POLOZKY_07, POLOZKY_07, SEKCIA_07 } from '@/lib/data/jadro/definicie/okna'
import type { OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { DEFINICIA_01_ID, definicia01, idKatalogu01, miestnostiVzoru, prazdnyKonfig } from './konfigurator'

export const DEFINICIA_07_ID = '77777777-7777-4777-8777-777777777777'

/** Prirážka modulu 07 (overené v kópii ostrej – §5.3). */
export const PRIRAZKA_07 = '0'

type PolozkaTestu = { nakup: string; predaj: string; mj: string; udaje: Record<string, string>; nova: boolean }

/** Položky cenníka `okna`: 2 položky firmy (cenník 06 – 18) a 5 nových s cenou „príklad“ (§5.2). */
export const CENNIK_07: Readonly<Record<string, PolozkaTestu>> = {
  [POLOZKY_07.troj]: { nakup: '789.09', predaj: '900.84', mj: 'ks', udaje: { popis: 'Okno INCON Design-rovné krídlo Farba: biela-biela', vyrobca: 'INCON' }, nova: false },
  [POLOZKY_07.montazSet]: { nakup: '277.01', predaj: '277.01', mj: 'set', udaje: { popis: 'Montáž exter. parapetov\nMontáž okien do stavebného otvoru', vyrobca: 'INCON' }, nova: false },
  ...Object.fromEntries(
    NOVE_POLOZKY_07.map((p) => [p.nazov, { nakup: p.cena.nakup, predaj: p.cena.predaj, mj: p.mj, udaje: { ...(p.udaje ?? {}) }, nova: true }]),
  ),
}

const NAZVY = Object.keys(CENNIK_07)

/** Id položky cenníka 07 podľa názvu (testy). */
export function idKatalogu07(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov.trim())
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 07 nie je.`)
  return `00000000-0000-4000-8007-${String(i + 1).padStart(12, '0')}`
}

/** Odkazy na cenník testu: 07 pevné id, 01 cez `idKatalogu01`; `chybajuce` = názvy, ktoré cenník „nemá“. */
export function odkazy07(chybajuce: readonly string[] = []): OdkazyNaplnenia {
  return {
    kat: (nazov, modul) => {
      if (chybajuce.includes(nazov)) return null
      if (modul === 'stavba-praca') return idKatalogu01(nazov)
      return modul === undefined || modul === 'okna' ? idKatalogu07(nazov) : null
    },
    sekcia: (nazov) => (CENNIK_07[nazov] ? SEKCIA_07 : null),
    mj: (nazov) => CENNIK_07[nazov]?.mj ?? null,
    definicie: {},
  }
}

/** Definícia 07 s pevnými id (všetky položky existujú). */
export function definicia07(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaOkna(odkazy07()), ...zmena }
}

/** Vlastná prirážka položky po naplnení 07 (predaj ≠ nákup × 1 → najkratšia prirážka): 3-dielne 0,1416188267, nové okná a parapet 0,14. */
export function vlastnaPrirazka07(nazov: string): string | null {
  const p = CENNIK_07[nazov]
  if (!p || r4(d(p.nakup).times(d(PRIRAZKA_07).plus(1))).eq(d(p.predaj))) return null
  return najkratsiaPrirazka(p.nakup, p.predaj)
}

/** Snímka cien všetkých položiek 07 (ako `cenyKatalogovDb` po naplnení): nákup, predaj pri vlastnej prirážke, názov, údaje. */
export function snimka07(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, p] of Object.entries(CENNIK_07)) {
    const predaj = predajPriVlastnejPrirazke({ nakupMj: p.nakup, cennikovaCena: null }, vlastnaPrirazka07(nazov))
    out[idKatalogu07(nazov)] = {
      nakupMj: p.nakup,
      cennikovaCena: null,
      rabat: null,
      platnostOd: p.nova ? '2026-11-28' : '2026-01-01',
      priklad: p.nova,
      ...(predaj !== null ? { predaj } : {}),
      nazov,
      udaje: { ...p.udaje },
    }
  }
  return out
}

/** Prázdne voľby modulu 07 (so snímkou cien 07). */
export function prazdnyKonfig07(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_07_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka07(), ...zmena }
}

/** Výskyt veci s kusmi po miestnostiach (`{ m1: 1 }`, „Inde“). */
export function vec07(id: string, kusy: Record<string, number>, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** Výskyt súpravy (vypínač) bez miestností. */
export function supravaVyskyt(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby 07 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig07(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig07({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** 7 miestností vzoru (m1 – m7; okná: Obývačka, Kuchyňa, Spálňa, Detská izba po 1). */
export function miestnosti07(): Miestnost[] {
  return miestnostiVzoru()
}

/** Miestnosti novej zákazky zo šablóny (Chodba so značkou `chodba`). */
export function miestnostiSablony(): Miestnost[] {
  return miestnostiVzoru().map((m) => (m.nazov === 'Chodba' ? { ...m, znacky: ['chodba'] } : m))
}

/** Miestnosti staršej zákazky (vzor v ostrej prevádzke): bez značiek `wc` a `chodba`. */
export function miestnostiStarsie(): Miestnost[] {
  return miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc' && z !== 'chodba') }))
}

/** Vstup generátora 07 (miestnosti vzoru, predvolené konštanty). */
export function vstup07(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnosti07(), definicia = definicia07()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/**
 * Stav konfigurátora 01 (`ine`) so zapnutými dlaždicami na kusy (`parapety`, `spalety`, `intDvere` …) – odporúčania
 * „z iného konfigurátora“ 07 a 11; `zapnuty` = modul 01 zapnutý.
 */
export function ine01Kusy(dlazdice: Record<string, string>, zapnuty = true): Record<string, ZdrojPrac> {
  const vyskyty = Object.fromEntries(
    Object.entries(dlazdice).map(([id, kusy]) => [id, { zapnuta: true, vyskyty: [{ id: `k-${id}`, parametre: {}, miestnosti: [], vlastne: null, kusy, rozmer: null, sucasti: {} }] }]),
  )
  return { 'stavba-praca': { zapnuty, definicia: definicia01(), konfig: prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: vyskyty }) } }
}

/** Rozpočet s modulom `kod` (07, 11, 17 – číslo, názov a skupina z katalógu modulov, prirážka `prirazka`) a miestnosťami vzoru. */
export function rozpocetModulu(kod: string, prirazka: string, konfig: KonfigModulu | null, miestnosti: Miestnost[] = miestnosti07()): Rozpocet {
  const m = modulPodlaKodu(kod) as ModulKatalog
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti,
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod,
        poradie: m.cislo,
        nazov: m.nazov,
        skupina: m.skupina,
        zapnuty: true,
        prirazka,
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
