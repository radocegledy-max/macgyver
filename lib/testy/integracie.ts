/**
 * Testovacie dáta integrácií dynamického konfigurátora (tabuľka, skoky, paleta, Ponuka, AI – iba pre testy): modul 01
 * s voľbami rýchleho štartu „Kompletná rekonštrukcia“ (30 generovaných riadkov, 2 bez ceny), vlastnou prácou v kroku
 * Záver a jednou ručnou (pôvodnou) položkou bez ceny, a klasický modul Podlaha s jednou položkou.
 */
import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import type { KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, novaPolozka, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, prazdnyKonfig, rozpocet01 } from './konfigurator'

/** Id vlastnej práce v kroku Záver. */
export const VLASTNA_PRACA = 'x-11111111-2222-4333-8444-555555555555'
/** Id ručnej (pôvodnej) položky v module 01 – bez ceny, v sekcii prvého generovaného riadku. */
export const POVODNA = '00000000-0000-4000-8000-00000000aaaa'
/** Id položky klasického modulu Podlaha. */
export const KLASICKA = '00000000-0000-4000-8000-00000000bbbb'

function pouzi(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

/** Klasický modul 05 Podlaha (bez definície) s jednou položkou. */
function podlaha(): Modul {
  const polozka: Polozka = { ...novaPolozka(KLASICKA, { predmet: 'Laminátová podlaha', mj: 'm2', mnozstvo: '20', nakupMj: '12' }), sekciaId: 's-podlaha', poradie: 1 }
  return {
    kod: 'podlaha',
    poradie: 5,
    nazov: 'Podlaha',
    skupina: 'stavba',
    zapnuty: true,
    prirazka: '0.2',
    sekcie: [{ id: 's-podlaha', nazov: 'Podlahy', poradie: 1 }],
    polozky: [polozka],
    poznamky: [],
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: [],
    konfig: null,
  }
}

export type ZakazkaSVolbami = {
  rozpocet: Rozpocet
  konfiguratory: KonfiguratoryZakazky
  /** id položky modulu 01 podľa `konfigKluc` výskytu dlaždice: `riadok('dlazba')` = hlavný riadok prvého výskytu */
  riadok: (dlazdica: string, sucast?: string) => Polozka
}

/** Rozpočet so 7 miestnosťami ukážky, modul 01 s Kompletnou rekonštrukciou + vlastná práca + pôvodná položka, Podlaha. */
export function zakazkaSVolbami(): ZakazkaSVolbami {
  const definicia = definicia01()
  const definicie = { [DEFINICIA_01_ID]: definicia }
  const r0: Rozpocet = { ...rozpocet01(), moduly: [...rozpocet01().moduly, podlaha()] }
  let n = 0
  const noveId = () => `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`
  const start = definicia.rychleStarty.find((s) => s.id === 'kompletna')!
  const kompletna = konfigZRychlehoStartu(definicia, start, prazdnyKonfig(), r0.miestnosti, r0.vypocetMiestnosti, noveId)
  const konfig = {
    ...kompletna,
    vlastneDlazdice: [{ id: VLASTNA_PRACA, krok: 'zaver', nazov: 'Montáž sušiaka', mj: 'ks', katalog: null, mnozstvo: 'kusy' as const }],
    dlazdice: {
      ...kompletna.dlazdice,
      [VLASTNA_PRACA]: { zapnuta: true, vyskyty: [{ id: 'vl-1', parametre: {}, miestnosti: [], vlastne: null, kusy: '2', rozmer: null, sucasti: {} }] },
    },
  }
  let r = pouzi(r0, operacieKonfiguratora(r0, definicie, { modul: 'stavba-praca', konfig }, noveId))
  const prva = r.moduly[0]!.sekcie.find((s) => s.nazov === 'Práce búracie')!
  r = pouzi(r, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: prva.id, polozka: novaPolozka(POVODNA, { predmet: 'Pôvodná položka zo vzoru', mj: 'ks', mnozstvo: '1' }) }])
  const stavba = r.moduly[0]!
  const riadok = (dlazdica: string, sucast = 'hl') => {
    const vyskyt = stavba.konfig!.dlazdice[dlazdica]!.vyskyty[0]!.id
    return stavba.polozky.find((p) => p.konfigKluc === `${vyskyt}:${sucast}`)!
  }
  return { rozpocet: r, konfiguratory: { definicie, aktivne: { 'stavba-praca': DEFINICIA_01_ID } }, riadok }
}
