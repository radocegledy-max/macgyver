/**
 * Testovacie dáta konfigurátorov výrobkov 06, 08, 13, 15, 16 (docs/KONFIGURATOR-VYROBKY.md §11.1 – iba pre testy):
 * cenník firmy (nákup a predaj z cenníka modulu – `K17/cennik-06-18.txt`), prirážky modulov, nové položky s cenou
 * „príklad“, definície s pevnými id položiek, snímka cien tak, ako ju dá `cenyKatalogovDb` po naplnení (vlastné
 * prirážky 6 položiek, cenníková cena sedačky, „príklad“, názov a údaje položky), miestnosti vzoru (`MIESTNOSTI_VZORU_01`
 * + značka `chodba` šablóny Chodba, k15) a pomocníci na voľby.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, HodnotaParametra, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { NAPLNENIE_CALUNENIE } from '@/lib/data/jadro/naplnenie/calunenie'
import { NAPLNENIE_KAMENARSTVO } from '@/lib/data/jadro/naplnenie/kamenarstvo'
import { NAPLNENIE_KOVOVYROBA } from '@/lib/data/jadro/naplnenie/kovovyroba'
import { NAPLNENIE_MOBILIAR } from '@/lib/data/jadro/naplnenie/mobiliar'
import type { NaplnenieModulu, OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { NAPLNENIE_VSTAVANY_NABYTOK } from '@/lib/data/jadro/naplnenie/vstavany-nabytok'
import { modulPodlaKodu } from '@/lib/moduly'
import { miestnostiVzoru } from './konfigurator'

export type KodVyrobku = 'kamenarstvo' | 'kovovyroba' | 'vstavany-nabytok' | 'calunenie' | 'mobiliar'
export const KODY_VYROBKOV: readonly KodVyrobku[] = ['kamenarstvo', 'kovovyroba', 'vstavany-nabytok', 'calunenie', 'mobiliar']

/** Riadky registra naplnení piatich modulov. */
export const NAPLNENIA_VYROBKOV: Readonly<Record<KodVyrobku, NaplnenieModulu>> = {
  kamenarstvo: NAPLNENIE_KAMENARSTVO,
  kovovyroba: NAPLNENIE_KOVOVYROBA,
  'vstavany-nabytok': NAPLNENIE_VSTAVANY_NABYTOK,
  calunenie: NAPLNENIE_CALUNENIE,
  mobiliar: NAPLNENIE_MOBILIAR,
}

/** Prirážky modulov vo vzore (nastavenie modulu – Excel: predaj = nákup × (1 + prirážka)). */
export const PRIRAZKY_VYROBKOV: Readonly<Record<KodVyrobku, string>> = { kamenarstvo: '0.1', kovovyroba: '0.1', 'vstavany-nabytok': '0.2', calunenie: '0.2', mobiliar: '0' }

/** Položka cenníka firmy: nákup a predaj / MJ, MJ cenníka, sekcia, údaje; sedačka s cenníkovou cenou a rabatom. */
export type PolozkaTestu = { nakup: string; predaj: string; mj: string; sekcia: string; udaje?: Record<string, string>; cennikova?: string; rabat?: string }

const S13 = 'Stolárske výrobky_výroba, dodanie, montáž'
const KOR = (popis: string) => ({ popis })

/** Cenník firmy piatich modulov (položky s cenou; 6 položiek Blanco 13 bez ceny definícia nepoužije). */
export const CENNIK_VYROBKOV: Readonly<Record<KodVyrobku, Readonly<Record<string, PolozkaTestu>>>> = {
  kamenarstvo: {
    'TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID': { nakup: '220', predaj: '242', mj: 'ks', sekcia: 'Kamenárstvo', udaje: { popis: 'podľa výkresu 10_13, 08_SKRINKA POD UMÝVADLOM', rozmer: '4mm, podľa výkresu 10_13' } },
  },
  kovovyroba: {
    HÁČIKY: { nakup: '6.6', predaj: '7.59', mj: 'ks', sekcia: 'Kovovýroba', udaje: { typ: 'PÁSOVINA HR. 2', popis: 'ČIERNA PRÁŠKOVÁ FARBA', rozmer: 'podľa výkresu' } },
    Zrkadlo: { nakup: '93.2', predaj: '102.52', mj: 'ks', sekcia: 'Kovovýroba', udaje: { rozmer: 'podľa výkresu' } },
    'RÁM PRE ZRKADLO': { nakup: '353.31', predaj: '388.641', mj: 'ks', sekcia: 'Kovovýroba', udaje: { typ: 'PÁSOVINA HR. 2', popis: 'KOMAXIT PRÁŠKOVÁ FARBA RAL 1035', rozmer: 'podľa výkresu' } },
  },
  'vstavany-nabytok': {
    '01_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM': { nakup: '1596.73', predaj: '1916.076', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONT KRONOSPAN 0564 PE ALMOND OPLAŠTENIE KRONOSPAN 0564 PE ALMOND') },
    '02_KUCHYNSKÁ LINKA': { nakup: '3999.54', predaj: '4799.448', mj: 'ks', sekcia: S13, udaje: KOR('ZÁSTENA EGGER F041 ST15 SONORA BIELA HORNÉ SKRINKY EGGER H3156 DUB CORBRIDGE SEDY DOLNÉ SKRINKY, VEŽIAK KRONOSPAN 5981 CASHMERE PRACOVNÁ DOSKA EGGER F041 ST15 SONORA BIELA') },
    '04_ TV SKRINKA': { nakup: '1089.37', predaj: '1307.244', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONTY EGGER H1714 ST19 ORECH LINCOLN HRANOVACIA PÁSKA KRONOSPAN K515 SU SPICE RED') },
    '06_ŠATNÍKOVÁ SKRIŇA': { nakup: '2704.13', predaj: '3244.956', mj: 'set', sekcia: S13, udaje: KOR('KORPUS, FRONT KRONOSPAN 5981 CASHMERE') },
    '16_ ZÁSTENA ZA POSTEĽOU': { nakup: '655.5', predaj: '786.6', mj: 'ks', sekcia: S13, udaje: KOR('ZÁSTENA EGGER H3156 DUB CORBRIDGE SEDY PERO/VIDITEĽNÁ ŠPARA KRONOSPAN K515 SU SPICE RED') },
    '07_ TOALETNÝ STOLÍK': { nakup: '815.89', predaj: '979.068', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONT, PODKLADOVÁ DOSKA POD ZRKADLO KRONOSPAN 5981 CASHMERE HRANOVACIA PÁSKA KRONOSPAN K515 SU SPICE RED') },
    '09_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM': { nakup: '1287', predaj: '1544.4', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONTY EGGER U750 TAUPE ŠEDA OPLAŠTENIE EGGER U750 TAUPE ŠEDA') },
    '11_KUCHYNSKÁ LINKA': { nakup: '3150.95', predaj: '3781.14', mj: 'ks', sekcia: S13, udaje: KOR('ZÁSTENA EGGER F637 ST16 CHROMIX BÍLÝ HORNÉ SKRINKY KRONOSPAN 5981 CASHMERE DOLNÉ SKRINKY KRONOSPAN K097 DUSK BLUE PRACOVNÁ DOSKA EGGER F637 ST16 CHROMIX BÍLÝ') },
    '14_TV SKRINKA': { nakup: '1401.04', predaj: '1681.248', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONTY EGGER H1387 DUB DENVER GRAFITOVÝ') },
    '17_ZÁSTENA TV STENY': { nakup: '435.6', predaj: '522.72', mj: 'ks', sekcia: S13, udaje: KOR('EGGER H3090 ST22 SHOREWOOD') },
    '18_ZÁSTENA S NOČNÝM STOLÍKOM': { nakup: '750.89', predaj: '901.068', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONTY NOČNÉHO STOLÍKA, ZÁSTENA EGGER H1399 ST10 LANÝŽOVĚHNĚDÝ PERO/VIDITEĽNÁ ŠPARA KRONOSPAN K097 DUSK BLUE HRANOVACIA PÁSKA KRONOSPAN K097 DUSK BLUE') },
    '15_ŠATNÍKOVÁ SKRIŇA': { nakup: '633.04', predaj: '759.648', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONT KRONOSPAN 5981 CASHMERE') },
    '19_KOMODA': { nakup: '1077.03', predaj: '1292.436', mj: 'ks', sekcia: S13, udaje: KOR('KORPUS, FRONT KRONOSPAN 5981 CASHMERE OPLAŠTENIE EGGER W980 ST2 PLATINOVÁ BIELA') },
    'Montáž, vynáška a doprava': { nakup: '2350', predaj: '2350', mj: 'set', sekcia: S13 },
  },
  calunenie: {
    'ČALÚNENÉ PANELY - POSTEĽ': { nakup: '350', predaj: '420', mj: 'set', sekcia: 'Čalúnenie', udaje: { popis: 'látka III. cenová kategória', rozmer: 'podľa výkresu' } },
    'Doprava BB-BS-BB (2x100km)': { nakup: '0.4', predaj: '0.4', mj: 'km', sekcia: 'Čalúnenie' },
  },
  mobiliar: {
    'Jedálenský stôl - podnož – Schickeria / Invitation Ø60cm': { nakup: '149.2', predaj: '149.2', mj: 'ks', sekcia: 'Mobiliár' },
    'Stolička jedálenská – Melody Chair 361-Dote': { nakup: '226.5', predaj: '333', mj: 'ks', sekcia: 'Mobiliár' },
    'Sedačka dvojboký modul + otoman – Sira': { nakup: '1820.7', predaj: '2142', mj: 'ks', sekcia: 'Mobiliár', cennikova: '2142', rabat: '0.15' },
    'Koberec – FOCUS 3382 krémový': { nakup: '74.08', predaj: '74.08', mj: 'ks', sekcia: 'Mobiliár' },
    'Konferenčný stolík – Claris': { nakup: '233.33', predaj: '233.33', mj: 'ks', sekcia: 'Mobiliár' },
    'Držiak na TV nástenný sklopný – AlzaErgo': { nakup: '24.08', predaj: '24.08', mj: 'ks', sekcia: 'Mobiliár' },
    'Koľajnice – Kovová koľajnica Giada 2 exkluziv': { nakup: '62.9', predaj: '75.48', mj: 'bm', sekcia: 'Mobiliár' },
    'Tapety – Marbug EARTH 99112': { nakup: '78.2', predaj: '92', mj: 'rol', sekcia: 'Mobiliár', udaje: { popis: 'vlisové tapety', rozmer: 'podľa výkresu', vyrobca: 'marburg', kodProduktu: '99112' } },
    'Doprava koberec': { nakup: '5', predaj: '5', mj: 'ks', sekcia: 'Mobiliár' },
    'Doprava a montáž nábytok': { nakup: '418.5', predaj: '418.5', mj: 'set', sekcia: 'Mobiliár' },
  },
}

/** Názvy položiek modulu: cenník firmy, potom nové položky (poradie určuje pevné id). */
function nazvy(kod: KodVyrobku): string[] {
  return [...Object.keys(CENNIK_VYROBKOV[kod]), ...(NAPLNENIA_VYROBKOV[kod].novePolozky ?? []).map((p) => p.nazov)]
}

/** Pevné id položky cenníka modulu podľa názvu (testy). */
export function idKatalogu(kod: KodVyrobku, nazov: string): Uuid {
  const i = nazvy(kod).indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku ${kod} nie je.`)
  const n = String(modulPodlaKodu(kod)!.cislo).padStart(2, '0')
  return `00000000-0000-4000-80${n}-${String(i + 1).padStart(12, '0')}`
}

/** Pevné id definície modulu (`DEFINICIA_…_ID`). */
export function idDefinicie(kod: KodVyrobku): Uuid {
  const n = String(modulPodlaKodu(kod)!.cislo).padStart(2, '0')
  return `000000${n}-0000-4000-8000-0000000000${n}`
}

/**
 * Odkazy naplnenia s pevnými id: `chybajuce` = názvy, ktoré cenník „nemá“ (kat vráti null); sekcia a MJ z cenníka
 * firmy a nových položiek; `definicie` = aktívne definície ostatných (prázdne).
 */
export function odkazyVyrobkov(kod: KodVyrobku, chybajuce: readonly string[] = []): OdkazyNaplnenia {
  const nove = NAPLNENIA_VYROBKOV[kod].novePolozky ?? []
  const pol = (nazov: string) => CENNIK_VYROBKOV[kod][nazov.trim()] ?? nove.find((p) => p.nazov === nazov.trim())
  return {
    kat: (nazov, modul = kod) => (modul !== kod || chybajuce.includes(nazov.trim()) || !pol(nazov) ? null : idKatalogu(kod, nazov.trim())),
    sekcia: (nazov) => (chybajuce.includes(nazov.trim()) ? null : (pol(nazov)?.sekcia ?? null)),
    mj: (nazov) => (chybajuce.includes(nazov.trim()) ? null : (pol(nazov)?.mj ?? null)),
    definicie: {},
  }
}

/** Definícia modulu s pevnými id (všetky položky existujú) – tak, ako ju zloží naplnenie. */
export function definiciaVyrobkov(kod: KodVyrobku, zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...NAPLNENIA_VYROBKOV[kod].definicia(odkazyVyrobkov(kod)), ...zmena }
}

/**
 * Vlastná prirážka položky firmy po naplnení: predaj ≠ round4(nákup × (1 + prirážka modulu)) a bez cenníkovej ceny →
 * najkratšia prirážka, ktorá dá predaj (HÁČIKY 0,15 · Montáž 13 0 · Doprava 15 0 · stoličky 0,4701986755 · koľajnice 0,2
 * · tapety 0,1764705882); inak null.
 */
export function vlastnaPrirazkaVyrobku(kod: KodVyrobku, nazov: string): string | null {
  const p = CENNIK_VYROBKOV[kod][nazov]
  if (!p || p.cennikova !== undefined || r4(d(p.nakup).times(d(PRIRAZKY_VYROBKOV[kod]).plus(1))).eq(d(p.predaj))) return null
  return najkratsiaPrirazka(p.nakup, p.predaj)
}

/** Snímka cien všetkých položiek modulu tak, ako ju dá `cenyKatalogovDb` po naplnení. */
export function snimkaVyrobkov(kod: KodVyrobku): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, p] of Object.entries(CENNIK_VYROBKOV[kod])) {
    const cennikovaCena = p.cennikova ?? null
    const predaj = predajPriVlastnejPrirazke({ nakupMj: p.nakup, cennikovaCena }, vlastnaPrirazkaVyrobku(kod, nazov))
    out[idKatalogu(kod, nazov)] = {
      nakupMj: p.nakup,
      cennikovaCena,
      rabat: p.rabat ?? null,
      platnostOd: '2026-01-01',
      priklad: false,
      ...(predaj !== null ? { predaj } : {}),
      nazov,
      ...(p.udaje ? { udaje: { ...p.udaje } } : {}),
    }
  }
  for (const p of NAPLNENIA_VYROBKOV[kod].novePolozky ?? []) {
    out[idKatalogu(kod, p.nazov)] = { nakupMj: p.cena.nakup, cennikovaCena: null, rabat: null, platnostOd: '2026-11-28', priklad: true, nazov: p.nazov, ...(p.udaje ? { udaje: { ...p.udaje } } : {}) }
  }
  return out
}

/** Prázdne voľby modulu (so snímkou cien). */
export function prazdnyKonfigVyrobkov(kod: KodVyrobku, zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: idDefinicie(kod), dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimkaVyrobkov(kod), ...zmena }
}

/** Voľby so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfigVyrobkov(kod: KodVyrobku, dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfigVyrobkov(kod, { dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** Výskyt veci s kusmi po miestnostiach (`{ m2: 1 }`), „Inde“ a parametrami (`{ ako: 'k02' }`). */
export function vecV(id: string, kusy: Record<string, number>, parametre: Record<string, HodnotaParametra> = {}, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** Výskyt dlaždice s hlavným riadkom (vypínač, ručné množstvo) alebo z miestností (tapety). */
export function vyskytV(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/**
 * 7 miestností vzoru (m1 Obývačka … m7 Chodba) – Chodba so značkou `chodba` (šablóna Chodba ju má od k15); `bezChodby`
 * = ako vzorová zákazka a staršie zákazky (Chodba bez značky).
 */
export function miestnostiVyrobkov(bezChodby = false): Miestnost[] {
  return miestnostiVzoru().map((m) => (m.nazov === 'Chodba' && !bezChodby ? { ...m, znacky: ['chodba'] } : m))
}

/** Vstup generátora (miestnosti vzoru s Chodbou, predvolené konštanty). */
export function vstupVyrobkov(kod: KodVyrobku, konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiVyrobkov(), definicia = definiciaVyrobkov(kod)): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/** Rozpočet s jedným modulom výrobkov (prirážka modulu) a miestnosťami vzoru. */
export function rozpocetVyrobkov(kod: KodVyrobku, konfig: KonfigModulu | null = null, miestnosti: Miestnost[] = miestnostiVyrobkov()): Rozpocet {
  const m = modulPodlaKodu(kod)!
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
        prirazka: PRIRAZKY_VYROBKOV[kod],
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
