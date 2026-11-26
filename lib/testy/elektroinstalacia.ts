/**
 * Testovacie dáta konfigurátora 04 Elektroinštalácia (iba pre testy): definícia 04 s pevnými id položiek cenníka,
 * sekciami a MJ zo vzoru, snímka cien (nákup a predaj cenníka vzoru – 8 položiek s vlastnou cenou, 5 nových položiek
 * s cenou „príklad“ pri 38 %), miestnosti šablóny po seede 04 (Chodba so značkou `chodba`) a staršej zákazky.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaElektroinstalacia, NOVE_POLOZKY_04, PRIRAZKA_PRIKLADU_04, SEKCIE_04, ZNACKA_CHODBA } from '@/lib/data/jadro/definicie/elektroinstalacia'
import { miestnostiVzoru } from './konfigurator'

export const DEFINICIA_04_ID = '44444444-4444-4444-8444-444444444444'

/** Prirážka modulu 04 vo vzore (Excel: predaj = nákup × 1,1; sekcia Zásuvky a vypínače × 1,38). */
export const PRIRAZKA_04 = '0.1'

const { material: M, rozvadzac: R, zasuvky: Z, prace: P, svietidla: S } = SEKCIE_04

/**
 * Položky cenníka 04 vo vzore (hárok Elektroinštalácia, overené v testovacej DB): nákup, predaj (`predaj_mj`), sekcia
 * a MJ; TV krytka bez ceny.
 */
export const CENNIK_04: Readonly<Record<string, { nakup: string | null; predaj: string | null; sekcia: string; mj: string }>> = {
  'CYKY 3Cx2,5': { nakup: '1.4', predaj: '1.54', sekcia: M, mj: 'm' },
  'CYKY 3Cx1,5': { nakup: '0.85', predaj: '0.935', sekcia: M, mj: 'm' },
  'CYKY 3x1,5 O': { nakup: '0.85', predaj: '0.935', sekcia: M, mj: 'm' },
  'CYKY 5x2,5': { nakup: '2.6', predaj: '2.86', sekcia: M, mj: 'm' },
  'CY 6': { nakup: '1', predaj: '1.1', sekcia: M, mj: 'm' },
  'CYKY 5x2,5 prípojka': { nakup: '5.1', predaj: '5.61', sekcia: M, mj: 'm' },
  'FTP dátový kábel': { nakup: '0.75', predaj: '0.825', sekcia: M, mj: 'm' },
  'lišta ochranná 30x30 pre prípojku': { nakup: '1.2', predaj: '1.32', sekcia: M, mj: 'm' },
  'krabičky univerzálne': { nakup: '0.3', predaj: '0.33', sekcia: M, mj: 'ks' },
  'nehorľavá montážna pena': { nakup: '16.7', predaj: '18.37', sekcia: M, mj: 'ks' },
  'sádra inštalatérska': { nakup: '0.98', predaj: '1.078', sekcia: M, mj: 'ks' },
  'podružný materiál': { nakup: '10', predaj: '11', sekcia: M, mj: 'set' },
  B10: { nakup: '3.4', predaj: '3.74', sekcia: R, mj: 'ks' },
  B16: { nakup: '3.4', predaj: '3.74', sekcia: R, mj: 'ks' },
  'B16/3': { nakup: '13.5', predaj: '14.85', sekcia: R, mj: 'ks' },
  'RCD 40/1': { nakup: '34', predaj: '37.4', sekcia: R, mj: 'ks' },
  '24 modulová ovrchová skriňa': { nakup: '24.8', predaj: '27.28', sekcia: R, mj: 'ks' },
  'hrebeň prepojovací 1F': { nakup: '14', predaj: '30.8', sekcia: R, mj: 'ks' },
  '"N" zbernice': { nakup: '2', predaj: '2.2', sekcia: R, mj: 'ks' },
  'Kryt zásuvky s clonkami': { nakup: '0.8777', predaj: '1.2112', sekcia: Z, mj: 'ks' },
  'Prístroj zásuvky s clonkami': { nakup: '1.4479', predaj: '1.9981', sekcia: Z, mj: 'ks' },
  'Kryt spínača': { nakup: '1.0289', predaj: '1.4199', sekcia: Z, mj: 'ks' },
  'Prístroj spínača': { nakup: '2.8166', predaj: '3.8869', sekcia: Z, mj: 'ks' },
  Rámček: { nakup: '7.9783', predaj: '11.0101', sekcia: Z, mj: 'ks' },
  'TV krytka': { nakup: null, predaj: null, sekcia: Z, mj: 'ks' },
  'Ethernetové pripojenie': { nakup: '2.6302', predaj: '3.6297', sekcia: Z, mj: 'ks' },
  'Kryt 2xRJ': { nakup: '13.217', predaj: '18.2395', sekcia: Z, mj: 'ks' },
  'Drážkovanie do panelu - železobetón': { nakup: '268', predaj: '294.8', sekcia: P, mj: 'm' },
  'Demontáž pvodných svietidiel, zásuviek a vypínačov': { nakup: '48', predaj: '52.8', sekcia: P, mj: 'set' },
  'vykruženie otvoru pre inštalačnú krabicu do sadrokartónu': { nakup: '2.8', predaj: '3.08', sekcia: P, mj: 'ks' },
  'vykruženie otvoru pre inštalačnú krabicu do betónu': { nakup: '8.8', predaj: '9.68', sekcia: P, mj: 'ks' },
  'prieraz stien-betón': { nakup: '8.8', predaj: '9.68', sekcia: P, mj: 'ks' },
  'pokládka kabeláže do drážky a jeho uchytenie': { nakup: '379', predaj: '416.9', sekcia: P, mj: 'ks' },
  'osadenie krabičiek do muriva': { nakup: '2.6', predaj: '2.86', sekcia: P, mj: 'ks' },
  'osadenie a výroba rozvádzača': { nakup: '234', predaj: '257.4', sekcia: P, mj: 'ks' },
  'úprava chodbového RE rozvádzača pre trojfáz. prívod': { nakup: '76', predaj: '83.6', sekcia: P, mj: 'ks' },
  'montáž novej prípojky pre trojfázový prívod+prieraz muriva, osadenie ochrannej lišty': { nakup: '118', predaj: '129.8', sekcia: P, mj: 'ks' },
  'montáž zásuviek': { nakup: '4.9', predaj: '5.39', sekcia: P, mj: 'ks' },
  'montáž vypínačov 1 a 5': { nakup: '4.9', predaj: '5.39', sekcia: P, mj: 'ks' },
  'montáž vypínačov 6': { nakup: '5.3', predaj: '5.83', sekcia: P, mj: 'ks' },
  'montáž vypínačov 6+6': { nakup: '5.3', predaj: '5.83', sekcia: P, mj: 'ks' },
  'montáž a zapojenie RJ45 dátových zásuviek': { nakup: '13.2', predaj: '14.52', sekcia: P, mj: 'ks' },
  'osadenie plastovej skrinky pre dátové rozvody': { nakup: '18', predaj: '19.8', sekcia: P, mj: 'ks' },
  'cestovné náklady': { nakup: '7', predaj: '7.7', sekcia: P, mj: 'ks' },
  'likvidácia stavebnej sute': { nakup: '60', predaj: '66', sekcia: P, mj: 'ks' },
  'montáž a zapojenie stropného svietidla': { nakup: '16.5', predaj: '18.15', sekcia: S, mj: 'ks' },
  'montáž a zapojenie závesného, stropného svietidla': { nakup: '16.5', predaj: '18.15', sekcia: S, mj: 'ks' },
  'montáž a zapojenie nástenného, prisadeného svietidla': { nakup: '13.2', predaj: '14.52', sekcia: S, mj: 'ks' },
  'montáž a zapojenie stropného, prisadeného svietidla': { nakup: '13.2', predaj: '14.52', sekcia: S, mj: 'ks' },
  'montáž a zapojenie Led pásu obklad a SDK podhľad': { nakup: '22', predaj: '24.2', sekcia: S, mj: 'ks' },
  'zapojenie indukčnej varnej dosky 400V': { nakup: '17.6', predaj: '19.36', sekcia: S, mj: 'ks' },
  'montáž a zapojenie ventilátora': { nakup: '15.4', predaj: '16.94', sekcia: S, mj: 'ks' },
}

const NAZVY = [...Object.keys(CENNIK_04), ...NOVE_POLOZKY_04.map((p) => p.nazov)]

/** Id položky cenníka 04 podľa názvu (testy). */
export function idKatalogu04(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 04 nie je.`)
  return `00000000-0000-4000-8004-${String(i + 1).padStart(12, '0')}`
}

/** Definícia 04 s pevnými id, sekciami a MJ vzoru (všetky položky existujú). */
export function definicia04(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return {
    ...definiciaElektroinstalacia({
      kat: idKatalogu04,
      nova: (p) => idKatalogu04(p.nazov),
      sekcia: (n) => CENNIK_04[n]?.sekcia ?? null,
      mj: (n) => CENNIK_04[n]?.mj ?? null,
    }),
    ...zmena,
  }
}

/**
 * Vlastná prirážka položky po seede 04 (`katalog_polozka.vlastna_prirazka`): položky vzoru, ktorých predaj ≠ nákup ×
 * 1,1, dostanú najkratšiu prirážku, ktorá dá ich predaj (7 × 0,38 a hrebeň 1,2); nové položky 0,38; ostatné null.
 */
export function vlastnaPrirazka04(nazov: string): string | null {
  if (NOVE_POLOZKY_04.some((p) => p.nazov === nazov)) return PRIRAZKA_PRIKLADU_04
  const p = CENNIK_04[nazov]
  if (!p?.nakup || !p.predaj || r4(d(p.nakup).times(d(PRIRAZKA_04).plus(1))).eq(d(p.predaj))) return null
  return najkratsiaPrirazka(p.nakup, p.predaj)
}

/**
 * Snímka cien všetkých položiek cenníka 04 tak, ako ju dá `cenyKatalogovDb` po seede: nákup, predaj položiek
 * s vlastnou prirážkou (`vlastnaPrirazka04`), názov; nové položky s cenou „príklad“ (nákup a predaj × 1,38).
 */
export function snimka04(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  const pridaj = (nazov: string, nakup: string | null, priklad: boolean) => {
    const predaj = predajPriVlastnejPrirazke({ nakupMj: nakup, cennikovaCena: null }, vlastnaPrirazka04(nazov))
    out[idKatalogu04(nazov)] = {
      nakupMj: nakup,
      cennikovaCena: null,
      rabat: null,
      platnostOd: nakup === null ? null : priklad ? '2026-11-26' : '2026-01-01',
      priklad,
      ...(predaj !== null ? { predaj } : {}),
      nazov,
    }
  }
  for (const [nazov, p] of Object.entries(CENNIK_04)) pridaj(nazov, p.nakup, false)
  for (const p of NOVE_POLOZKY_04) pridaj(p.nazov, p.prikladNakup, true)
  return out
}

/** Prázdne voľby modulu 04 (so snímkou cien 04). */
export function prazdnyKonfig04(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_04_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka04(), ...zmena }
}

/** Výskyt veci s kusmi po miestnostiach (`{ m1: 6 }`, „Inde“). */
export function vec04(id: string, kusy: Record<string, number>, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** Výskyt dlaždice bez miestností (vypínač, kusy, ručne). */
export function vypinac04(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby 04 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig04(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig04({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/**
 * 7 miestností šablóny po seede 04 (m1 – m7: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC, Chodba) – Chodba má
 * `chodba` (seed 04 ju pridá šablóne), WC `wc` (nová zákazka zo šablóny; zlatá sada §3.6).
 */
export function miestnostiSablony04(): Miestnost[] {
  return miestnostiVzoru().map((m) => (m.nazov === 'Chodba' && !m.znacky.includes(ZNACKA_CHODBA) ? { ...m, znacky: [...m.znacky, ZNACKA_CHODBA] } : m))
}

/** Miestnosti staršej zákazky (vzor v ostrej prevádzke): Chodba bez `chodba`, WC bez `wc` (§10.1 bod 5). */
export function miestnostiStarsie04(): Miestnost[] {
  return miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'chodba' && z !== 'wc') }))
}

/** Vstup generátora 04 (miestnosti šablóny, predvolené konštanty). */
export function vstup04(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiSablony04(), definicia = definicia04()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/** Rozpočet s modulom elektroinstalacia (prirážka 10 %) a miestnosťami šablóny. */
export function rozpocet04(konfig: KonfigModulu | null = null, miestnosti: Miestnost[] = miestnostiSablony04()): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti,
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod: 'elektroinstalacia',
        poradie: 4,
        nazov: 'Elektroinštalácia',
        skupina: 'stavba',
        zapnuty: true,
        prirazka: PRIRAZKA_04,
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
