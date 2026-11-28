/**
 * Testovacie dáta konfigurátora 18 Režijné náklady (iba pre testy): cenník firmy (21 položiek po 17,50 / 35,00 € za
 * hod, profesia v údajoch – prirážka modulu 1,0, všetky `inherit`), definícia 18 s pevnými id, prázdne voľby a rozpočet
 * s modulmi, ktorých položky sú riadky skutočného generátora 01, 03, 04, 05 nad miestnosťami vzoru (zákazky C a D
 * zlatej sady §2.4) alebo ručné položky (Pôvodné položky, Okná) – vstup `obsahZakazky`.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import type { GenerovanyRiadok, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { polozkaZRiadku } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { CINNOSTI_18, definiciaRezia, SEKCIA_18 } from '@/lib/data/jadro/definicie/rezia'
import { modulPodlaKodu } from '@/lib/moduly'
import { cennikModulu, type PolozkaTestu } from './cennik-modulu'
import { miestnostiVzoru } from './konfigurator'

export const DEFINICIA_18_ID = '18181818-1818-4818-8818-181818181818'

/** Predvolená prirážka konfigurátora 18 (vzor: predaj = nákup × 2). */
export const PRIRAZKA_18 = '1'

/** Profesia položiek cenníka (cenník firmy – 3 bez profesie). */
const PROFESIA: Readonly<Record<string, string>> = {
  demElektro: 'elektrikári',
  demVoda: 'vodári',
  buranie: 'stavbári',
  vyvodyVoda: 'vodári',
  vyvodyElektro: 'elektrikári',
  murovanie: 'stavbári',
  povrchy: 'stavbári',
  nivelizacia: 'podlahári',
  dlazba: 'stavbári',
  podlaha: 'podlahári',
  okna: 'oknári',
  bezpDvere: 'montážnici dverí',
  puzdro: 'stavbári',
  zameranie: 'stolári',
  montazNabytku: 'stolári',
  spotrebice: 'elektrikári',
  finalizacia: 'stavbári',
  finalElektro: 'elektrikári',
}

export const CENNIK_18 = cennikModulu({
  skupina: '8018',
  prirazka: PRIRAZKA_18,
  sekcia: SEKCIA_18,
  cennik: Object.fromEntries(
    CINNOSTI_18.flatMap((k) => k.cinnosti).map((c): [string, PolozkaTestu] => [c.polozka, { nakup: '17.5', predaj: '35', mj: 'hod', ...(PROFESIA[c.id] ? { udaje: { profesia: PROFESIA[c.id]! } } : {}) }]),
  ),
  nove: [],
})

/** Definícia 18 s pevnými id (všetky položky existujú). */
export const definicia18 = () => definiciaRezia(CENNIK_18.odkazy())

/** Prázdne voľby modulu 18 (so snímkou cien). */
export function prazdnyKonfig18(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_18_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: CENNIK_18.snimka(), ...zmena }
}

/** Ručná položka modulu (Pôvodné položky): predmet, sekcia, množstvo (null = bez množstva), započítaná. */
export type RucnaPolozka = { predmet: string; sekcia: string; mnozstvo?: string | null; zapocitana?: boolean }

/**
 * Modul rozpočtu s položkami: riadky generátora (`polozkaZRiadku`, sekcie podľa názvu) alebo ručné položky.
 * `zapnuty` = modul zapnutý v kroku 1.
 */
export function modulSPolozkami(kod: string, riadky: readonly GenerovanyRiadok[], rucne: readonly RucnaPolozka[] = [], zapnuty = true): Rozpocet['moduly'][number] {
  const sekcie = [...new Set([...riadky.map((r) => r.sekcia), ...rucne.map((p) => p.sekcia)])].map((nazov, i) => ({ id: `${kod}-s${i + 1}`, nazov, poradie: i + 1 }))
  const idSekcie = (nazov: string) => sekcie.find((s) => s.nazov === nazov)!.id
  const generovane = riadky.map((r, i) => polozkaZRiadku(r, { id: `${kod}-g${i + 1}`, sekciaId: idSekcie(r.sekcia), poradie: i + 1 }))
  const vzor = generovane[0] ?? polozkaZRiadku({ konfigKluc: 'x:hl', sekcia: '', krok: 'x', dlazdica: 'x', vyskyt: 'x', sucast: null, predmet: '', mj: 'ks', mnozstvo: '1', rezim: 'inherit', nakupMj: '1', pevnaCena: null, cennikovaCena: null, rabat: null, katalogPolozkaId: null, vzorka: null }, { id: 'x', sekciaId: 'x', poradie: 0 })
  const rucnePolozky = rucne.map((p, i) => ({
    ...vzor,
    id: `${kod}-r${i + 1}`,
    sekciaId: idSekcie(p.sekcia),
    poradie: generovane.length + i + 1,
    predmet: p.predmet,
    mnozstvo: p.mnozstvo === undefined ? '1' : p.mnozstvo,
    zapocitana: p.zapocitana ?? true,
    konfigKluc: null,
  }))
  const m = modulPodlaKodu(kod)
  return {
    kod,
    poradie: m?.cislo ?? 99,
    nazov: m?.nazov ?? kod,
    skupina: m?.skupina ?? 'stavba',
    zapnuty,
    prirazka: '0',
    sekcie,
    polozky: [...generovane, ...rucnePolozky],
    poznamky: [],
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: [],
    konfig: null,
  }
}

/** Rozpočet s miestnosťami vzoru a modulmi (bez výmer). */
export function rozpocetZModulov(moduly: Rozpocet['moduly']): Rozpocet {
  return { sadzbaDph: '0.23', prenesenieDanovejPovinnosti: false, vymery: [], miestnosti: miestnostiVzoru(), vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, moduly }
}
