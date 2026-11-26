/**
 * Testovacie dáta konfigurátora 02 Stavba – materiál (iba pre testy): definícia 02 s pevnými id položiek cenníka,
 * snímka cien (príklady z ukážky pri prirážke 10 %, YTONG 50 a 100 z cenníka firmy), zdroj 01 a rozpočet s oboma
 * modulmi.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { CENY_PRIKLADU_02, definiciaStavbaMaterial, NOVE_POLOZKY_02 } from '@/lib/data/jadro/definicie/stavba-material'
import { nakupPrikladu } from '@/lib/data/jadro/definicie/stavba-praca'
import { DEFINICIA_01_ID, definicia01, miestnostiVzoru, prazdnyKonfig, rozpocet01 } from './konfigurator'

export const DEFINICIA_02_ID = '22222222-2222-4222-8222-222222222222'

/** Ceny firmy (nákup) a položky bez ceny v cenníku 02 vzoru. */
const CENNIK_FIRMY: Readonly<Record<string, string | null>> = {
  'YTONG 50': '1.846',
  'YTONG 100': '2.5',
  'Vodoinštalačný materiál': null,
  'Kurenársky materiál': null,
  'Zrkadlo Float s opracovaním': null,
}

const NAZVY = [...Object.keys(CENNIK_FIRMY), ...Object.keys(CENY_PRIKLADU_02), ...NOVE_POLOZKY_02.map((p) => p.nazov)]

/** Id položky cenníka 02 podľa názvu (testy). */
export function idKatalogu02(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 02 nie je.`)
  return `00000000-0000-4000-8002-${String(i + 1).padStart(12, '0')}`
}

/** Definícia 02 s pevnými id (všetky položky existujú). */
export function definicia02(): DefiniciaKonfiguratora {
  return definiciaStavbaMaterial({ kat: idKatalogu02, nova: (p) => idKatalogu02(p.nazov) })
}

/** Prirážka modulu 02 vo vzore (príklady sú predaj pri nej). */
export const PRIRAZKA_02 = '0.1'

/** Snímka cien všetkých položiek cenníka 02 (s názvom – riadky materiálu ho berú do predmetu). */
export function snimka02(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, nakup] of Object.entries(CENNIK_FIRMY)) {
    out[idKatalogu02(nazov)] = { nakupMj: nakup, cennikovaCena: null, rabat: null, platnostOd: nakup === null ? null : '2026-01-01', priklad: false, nazov }
  }
  const priklady = [...Object.entries(CENY_PRIKLADU_02), ...NOVE_POLOZKY_02.map((p) => [p.nazov, p.prikladPredaj] as const)]
  for (const [nazov, predaj] of priklady) {
    out[idKatalogu02(nazov)] = { nakupMj: nakupPrikladu(predaj, PRIRAZKA_02, 1), cennikovaCena: null, rabat: null, platnostOd: '2026-11-25', priklad: true, nazov }
  }
  return out
}

/** Prázdne voľby modulu 02 (so snímkou cien 02). */
export function prazdnyKonfig02(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_02_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka02(), ...zmena }
}

export function vyskyt(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby s dlaždicami (každá zapnutá s danými výskytmi). */
export function sDlazdicami(zaklad: KonfigModulu, dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return { ...zaklad, dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])), ...x }
}

/** Voľby 01 (snímka cien 01) a 02 s dlaždicami. */
export const konfig01 = (dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}) => sDlazdicami(prazdnyKonfig(), dlazdice, x)
export const konfig02 = (dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}) => sDlazdicami(prazdnyKonfig02(), dlazdice, x)

/** Definície 01 a 02 podľa id revízie (zosúladenie, strážca). */
export function definicie0102(): Record<Uuid, DefiniciaKonfiguratora> {
  return { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_02_ID]: definicia02() }
}

/** Stav zdroja 01 pre generátor 02. */
export function zdroj01(konfig: KonfigModulu | null, zapnuty = true): Record<string, ZdrojPrac> {
  return { 'stavba-praca': { zapnuty, definicia: konfig === null ? null : definicia01(), konfig } }
}

/** Vstup generátora 02 so zdrojom 01, miestnosťami ukážky a predvolenými konštantami. */
export function vstup02(konfig: KonfigModulu, k01: KonfigModulu | null, miestnosti: Miestnost[] = miestnostiVzoru(), zapnuty01 = true): VstupGenerovania {
  return { definicia: definicia02(), konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: zdroj01(k01, zapnuty01) }
}

/** Rozpočet s modulmi stavba-praca (01) a stavba-material (02) bez položiek, 7 miestností ukážky. */
export function rozpocet0102(k01: KonfigModulu | null = null, k02: KonfigModulu | null = null): Rozpocet {
  const r = rozpocet01(k01)
  const m01 = r.moduly[0] as Rozpocet['moduly'][number]
  return {
    ...r,
    moduly: [m01, { ...m01, kod: 'stavba-material', poradie: 2, nazov: 'Stavba – materiál', prirazka: PRIRAZKA_02, konfig: k02 }],
  }
}
