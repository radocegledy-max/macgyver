/**
 * Tvorba malých testovacích objektov (iba pre testy).
 */
import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'

export function novaPolozka(zmena: Partial<Polozka> = {}): Polozka {
  return {
    id: 'p1',
    sekciaId: 's1',
    poradie: 1,
    predmet: 'Položka',
    mj: 'ks',
    vykres: '',
    dodavatel: '',
    poznamka: '',
    internaPoznamka: '',
    mnozstvo: '2',
    vazba: null,
    vazbaPrerusena: false,
    nakupMj: '10',
    rezim: 'inherit',
    vlastnaPrirazka: null,
    pevnaCena: null,
    cennikovaCena: null,
    rabat: null,
    zapocitana: true,
    udaje: {},
    katalogPolozkaId: null,
    konfigKluc: null,
    ...zmena,
  }
}

export function novyModul(zmena: Partial<Modul> = {}): Modul {
  return {
    kod: 'm1',
    poradie: 1,
    nazov: 'Modul',
    skupina: 'stavba',
    zapnuty: true,
    prirazka: '0.2',
    sekcie: [
      { id: 's1', nazov: 'Prvá', poradie: 1 },
      { id: 's2', nazov: 'Druhá', poradie: 2 },
    ],
    polozky: [],
    poznamky: [],
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: [{ podiel: '1', udalost: 'po podpise ZoD' }],
    konfig: null,
    ...zmena,
  }
}

export function novyRozpocet(zmena: Partial<Rozpocet> = {}): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti: [],
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [],
    ...zmena,
  }
}
