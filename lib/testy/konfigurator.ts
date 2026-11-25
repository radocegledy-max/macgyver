/**
 * Testovacie dáta dynamického konfigurátora (iba pre testy): definícia 01 s pevnými id položiek cenníka, snímka cien
 * podľa cenníka vzoru (nákup), 7 miestností ukážky a pomocníci na voľby.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import {
  definiciaStavbaPraca,
  MIESTNOSTI_VZORU_01,
  nakupPrikladu,
  NOVE_POLOZKY_01,
  ZNACKY_MIESTNOSTI,
} from '@/lib/data/jadro/definicie/stavba-praca'

/** Nákup / MJ položiek cenníka 01 vo vzore (cenník po seede); null = položka bez ceny. */
export const NAKUP_01: Readonly<Record<string, string | null>> = {
  'Prenájom a odvoz kontajnera na odpad': '160',
  'Presun stavebných hmôt (1t)': '150',
  'Montáž vešiaka pre uteráky': '10',
  'Montáž garniže': '20',
  'Montáž stavebného púzdra': '80',
  'Osadenie zárubne 150 mm a vybetónovanie': '66',
  'Osadenie a nastavenie bezpečnostných dverí': '44.7',
  'Montáž príslušenstva prahu a vysprávka špaliet': '66.8',
  'Osadenie interiérových dverí': null,
  'Montáž kovania': null,
  'Skrátenie/úprava dverí': null,
  'Doprava odvoz odpadu': '62.5',
  'Montáž soklových profilov': '3',
  'Montáž prechodových profilov': '12',
  'Pokládka plávajúcej podlahy': '6.95',
  'Pokládka dlažby 60 x 60cm': '35',
  'Špárovanie dlažby s rozmerom 60 x 60 cm': '3',
  'Hrubé čistenie': '150',
  Zakrývanie: '80',
  'Vynáška materiálu': '220',
  'Demontáž časti nenosných murovaných stien do hr. 100cm': '50',
  'Demontáž parapetných dosiek': '50',
  'Demontáž pôvodných vchodových dverí a zárubne (výsek zárubne a príprava staveb. otvoru)': '56',
  'Odstránenie starej omietky vo všetkých miestnostiach': '4',
  'Odstránenie časti kovovej konštrukcie pôvodnej stúpačky': '20',
  'Odstránenie oceľovej zárubne': '30',
  'Penetrovanie maliarske, steny': '1.4973',
  'Maľovanie jednofarebne steny, DULUX K 5.07.77 zelená': '3.485',
  'Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela': '3.034',
  'Penetrovanie maliarske, stropy': '2',
  'Murovanie do hrúbky 50 mm': '15',
  'Murovanie do hrúbky 100 mm': '15.5',
  'Úprava dverného otvoru': '35',
  'Montáž sádrokartónových stien': '22.98',
  'Montáž sádrokartónových stropov': '30',
  'Úprava okenných špaliet a parapetov': '60',
  'Vyspravenie drážkovania rozvodov': '120',
  'Penetrovanie stien murárske práce': '0.8',
  'Montáž podomietkovej sieťky steny': '8.5',
  'Stierkovanie stien - sadrová omietka': '10',
  'Montáž rozvodov - vzduchotechnika': null,
  'Nivelizácia do hr. 3 mm': '6.493',
  'Montáž obkladu s rozmerom 120 x 60 cm': '40',
  'Špárovanie obkladu s rozmerom 120 x 60 cm': '4',
  'Montáž obkladu s rozmerom 30 x 30cm podložené na sieťke (5 x 15) cm': '65',
  'Špárovanie obkladu s rozmerom 30 x 30 (5 x 15) cm': '15',
  'Osadenie ukončovacách líšt L rofil do dverného prechodu': '10',
  'Jolly hrana': '30',
  Silikónovanie: '4',
  'Vykružovanie otvorov': '4',
  'Osadenie poličiek pod obklad sprch kút 1 ks': '20',
}

/** Pevné id položky cenníka podľa poradia názvu (testy). */
function idPolozky(i: number): Uuid {
  return `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
}

const NAZVY = [...Object.keys(NAKUP_01), ...NOVE_POLOZKY_01.map((p) => p.nazov)]

/** Id položky cenníka 01 podľa názvu (testy). */
export function idKatalogu01(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 01 nie je.`)
  return idPolozky(i)
}

/** Definícia 01 s pevnými id (všetky položky existujú). */
export function definicia01(): DefiniciaKonfiguratora {
  return definiciaStavbaPraca({ kat: idKatalogu01, nova: (p) => idKatalogu01(p.nazov) })
}

export const DEFINICIA_01_ID = '11111111-1111-4111-8111-111111111111'

/** Snímka cien všetkých položiek cenníka 01 (nákup; nové položky ako príklad). */
export function snimka01(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, nakup] of Object.entries(NAKUP_01)) {
    out[idKatalogu01(nazov)] = { nakupMj: nakup, cennikovaCena: null, rabat: null, platnostOd: nakup === null ? null : '2026-01-01', priklad: false }
  }
  for (const p of NOVE_POLOZKY_01) {
    out[idKatalogu01(p.nazov)] = { nakupMj: nakupPrikladu(p.prikladPredaj), cennikovaCena: null, rabat: null, platnostOd: '2026-11-14', priklad: true }
  }
  return out
}

/** 7 miestností ukážky (kódy m1 – m7, výška predvolená, značky podľa názvu). */
export function miestnostiVzoru(): Miestnost[] {
  return MIESTNOSTI_VZORU_01.map((m, i) => ({
    kod: `m${i + 1}`,
    nazov: m.nazov,
    poradie: i + 1,
    dlzka: m.dlzka,
    sirka: m.sirka,
    vyska: null,
    dvere: m.dvere,
    okna: m.okna,
    znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])],
  }))
}

/** Prázdne voľby modulu (so snímkou cien 01). */
export function prazdnyKonfig(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_01_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka01(), ...zmena }
}

/** Generátor id výskytov v01, v02 … (deterministický). */
export function idVyskytov(predpona = 'v'): () => string {
  let n = 0
  return () => `${predpona}${String(++n).padStart(2, '0')}`
}

/** Vstup generátora s miestnosťami ukážky a predvolenými konštantami. */
export function vstup01(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiVzoru()) {
  return { definicia: definicia01(), konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/** Rozpočet s modulom stavba-praca bez položiek a 7 miestnosťami ukážky (bez sekcií). */
export function rozpocet01(konfig: KonfigModulu | null = null): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti: miestnostiVzoru(),
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod: 'stavba-praca',
        poradie: 1,
        nazov: 'Stavba – práca',
        skupina: 'stavba',
        zapnuty: true,
        prirazka: '0.2',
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
