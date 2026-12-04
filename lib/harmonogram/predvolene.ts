/**
 * Predvolený číselník profesií (presné farby z reálneho harmonogramu + ostatné profesie MacGyvera)
 * a predvolená šablóna stavebných etáp s logickými nadväznosťami (FS/SS + lag) a väzbou na moduly 01–18.
 */
import type { HarmonogramZakazky, ProfesiaHarmonogramu, SablonaEtapyHarmonogramu, SablonaHarmonogramu } from './typy'

/** Predvolený číselník profesií – zhodný so snímkou harmonogramu + všetky profesie MacGyver konfigurátorov. */
export const PREDVOLENE_PROFESIE: readonly ProfesiaHarmonogramu[] = [
  { kod: 'milnik', nazov: 'MÍĽNIK', farbaPozadia: '#111111', farbaTextu: '#FFFFFF', poradie: 1 },
  { kod: 'stavbari', nazov: 'STAVBÁRI', farbaPozadia: '#A8ADB8', farbaTextu: '#111111', poradie: 2 },
  { kod: 'elektrikari', nazov: 'ELEKTRIKÁRI', farbaPozadia: '#F41D1D', farbaTextu: '#111111', poradie: 3 },
  { kod: 'tapetari', nazov: 'TAPETÁRI', farbaPozadia: '#8FD94A', farbaTextu: '#111111', poradie: 4 },
  { kod: 'stolari', nazov: 'STOLÁRI', farbaPozadia: '#C29B1E', farbaTextu: '#111111', poradie: 5 },
  { kod: 'vodari', nazov: 'VODÁRI', farbaPozadia: '#4B9CE2', farbaTextu: '#111111', poradie: 6 },
  { kod: 'oknari', nazov: 'OKNÁRI', farbaPozadia: '#38B2AC', farbaTextu: '#111111', poradie: 7 },
  { kod: 'podlahari', nazov: 'PODLAHÁRI', farbaPozadia: '#D8A46F', farbaTextu: '#111111', poradie: 8 },
  { kod: 'dverari', nazov: 'DVERÁRI', farbaPozadia: '#A78BFA', farbaTextu: '#111111', poradie: 9 },
  { kod: 'klima', nazov: 'KLIMATIZÁCIA', farbaPozadia: '#67C6F0', farbaTextu: '#111111', poradie: 10 },
  { kod: 'mobiliar', nazov: 'MOBILIÁR', farbaPozadia: '#F48FB1', farbaTextu: '#111111', poradie: 11 },
]

/**
 * Predvolená šablóna stavebných etáp s nadväznosťami a automatickým mapovaním na konfigurátory 01–18.
 * Pri generovaní harmonogramu z rozpočtu sa preskočené etapy tranzitívne prepoja, takže nadväznosti nikdy neostanú odpojené.
 */
export const PREDVOLENE_ETAPY_SABLONY: readonly SablonaEtapyHarmonogramu[] = [
  {
    id: 'prevzatie',
    profesiaKod: 'milnik',
    nazov: 'PREVZATIE STAVBY',
    trvanieDni: 1,
    nadvaznosti: [],
    vyrobnaLehotaTyzdn: 0,
    moduly: [],
  },
  {
    id: 'buranie',
    profesiaKod: 'stavbari',
    nazov: 'búracie práce',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'prevzatie', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['stavba-praca'],
    klucoveSlova: ['buran', 'demont', 'otluk', 'odstran'],
  },
  {
    id: 'elektro-rozvody',
    profesiaKod: 'elektrikari',
    nazov: 'montáž rozvodov',
    trvanieDni: 2,
    nadvaznosti: [
      { predchodcaId: 'prevzatie', typ: 'SS', posunDni: 0 },
      { predchodcaId: 'buranie', typ: 'FS', posunDni: 0 },
    ],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['elektroinstalacia'],
  },
  {
    id: 'voda-rozvody',
    profesiaKod: 'vodari',
    nazov: 'rozvody vody a odpadu',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'buranie', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['zdravotechnika'],
  },
  {
    id: 'klima-predpriprava',
    profesiaKod: 'klima',
    nazov: 'predpríprava klimatizácie',
    trvanieDni: 1,
    nadvaznosti: [{ predchodcaId: 'elektro-rozvody', typ: 'SS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['klimatizacie'],
  },
  {
    id: 'okna-montaz',
    profesiaKod: 'oknari',
    nazov: 'osadenie okien',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'buranie', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 6,
    moduly: ['okna'],
  },
  {
    id: 'stavba-povrchy',
    profesiaKod: 'stavbari',
    nazov: 'úprava povrchov stien',
    trvanieDni: 3,
    nadvaznosti: [
      { predchodcaId: 'prevzatie', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'voda-rozvody', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'okna-montaz', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'klima-predpriprava', typ: 'FS', posunDni: 0 },
    ],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['stavba-praca'],
  },
  {
    id: 'sanita-obklad',
    profesiaKod: 'stavbari',
    nazov: 'obklady, dlažba a sanita',
    trvanieDni: 4,
    nadvaznosti: [{ predchodcaId: 'stavba-povrchy', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 4,
    moduly: ['baterie-sanita-obklad-dlazba-radiatory'],
  },
  {
    id: 'podlaha-pokladka',
    profesiaKod: 'stavbari',
    nazov: 'pokládka podlahy',
    trvanieDni: 1,
    nadvaznosti: [
      { predchodcaId: 'elektro-rozvody', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'sanita-obklad', typ: 'FS', posunDni: 0 },
    ],
    vyrobnaLehotaTyzdn: 3,
    moduly: ['podlaha'],
  },
  {
    id: 'stavba-malovanie',
    profesiaKod: 'stavbari',
    nazov: 'maľovanie',
    trvanieDni: 2,
    nadvaznosti: [
      { predchodcaId: 'podlaha-pokladka', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'stavba-povrchy', typ: 'FS', posunDni: -1 },
    ],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['stavba-praca'],
  },
  {
    id: 'elektro-kompletaz-stavba',
    profesiaKod: 'elektrikari',
    nazov: 'kompletáž_stavba',
    trvanieDni: 1,
    nadvaznosti: [{ predchodcaId: 'stavba-povrchy', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['elektroinstalacia', 'svietidla'],
  },
  {
    id: 'tapetovanie',
    profesiaKod: 'tapetari',
    nazov: 'tapetovanie',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'stavba-malovanie', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 3,
    moduly: ['stavba-praca'],
    klucoveSlova: ['tapet'],
  },
  {
    id: 'dvere-montaz',
    profesiaKod: 'dverari',
    nazov: 'montáž dverí a zárubní',
    trvanieDni: 2,
    nadvaznosti: [
      { predchodcaId: 'podlaha-pokladka', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'stavba-malovanie', typ: 'FS', posunDni: 0 },
    ],
    vyrobnaLehotaTyzdn: 6,
    moduly: ['dvere'],
  },
  {
    id: 'nabytok-montaz',
    profesiaKod: 'stolari',
    nazov: 'montáž nábytku',
    trvanieDni: 5,
    nadvaznosti: [
      { predchodcaId: 'tapetovanie', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'dvere-montaz', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'stavba-malovanie', typ: 'FS', posunDni: 0 },
      { predchodcaId: 'podlaha-pokladka', typ: 'FS', posunDni: 0 },
    ],
    vyrobnaLehotaTyzdn: 10,
    moduly: ['vstavany-nabytok', 'drez-bateria-a-vybavenie-kuchyne', 'kamenarstvo', 'kovovyroba'],
  },
  {
    id: 'klima-osadenie',
    profesiaKod: 'klima',
    nazov: 'osadenie klimatizácie',
    trvanieDni: 1,
    nadvaznosti: [{ predchodcaId: 'stavba-malovanie', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 3,
    moduly: ['klimatizacie'],
  },
  {
    id: 'elektro-kompletaz-nabytok',
    profesiaKod: 'elektrikari',
    nazov: 'kompletáž_nábytok',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'nabytok-montaz', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['elektroinstalacia', 'elektrospotrebice', 'svietidla'],
  },
  {
    id: 'podlaha-listovanie',
    profesiaKod: 'stavbari',
    nazov: 'lištovanie podlahy',
    trvanieDni: 2,
    nadvaznosti: [{ predchodcaId: 'nabytok-montaz', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 0,
    moduly: ['podlaha'],
  },
  {
    id: 'mobiliar-dodanie',
    profesiaKod: 'mobiliar',
    nazov: 'dodanie mobiliáru a čalúnenia',
    trvanieDni: 1,
    nadvaznosti: [{ predchodcaId: 'nabytok-montaz', typ: 'FS', posunDni: 0 }],
    vyrobnaLehotaTyzdn: 6,
    moduly: ['mobiliar', 'calunenie'],
  },
  {
    id: 'odovzdanie',
    profesiaKod: 'milnik',
    nazov: 'ODOVZDANIE DIELA',
    trvanieDni: 1,
    nadvaznosti: [],
    vyrobnaLehotaTyzdn: 0,
    moduly: [],
    cakaNaVsetky: true,
  },
]

export const PREDVOLENA_SABLONA_HARMONOGRAMU: SablonaHarmonogramu = {
  profesie: [...PREDVOLENE_PROFESIE],
  etapy: [...PREDVOLENE_ETAPY_SABLONY],
}

/**
 * Presná referenčná šablóna podľa Cecovej snímky (Rekonštrukcia interiéru detskej izby, 15 pracovných dní:
 * Po 22. 2. 2027 → Pi 12. 3. 2027, 2 paralelné pruhy profesií). Použiteľná jedným klikom ako štartovacia šablóna
 * aj v testoch na 100 % overenie zhodnosti výpočtu.
 */
export function vzorovyHarmonogramInterier(datumZaciatku = '2027-02-22'): HarmonogramZakazky {
  return {
    datumZaciatku,
    preskakovatSviatky: true,
    poznamka: 'Termíny platia, ak je priestor zameraný najneskôr v 50. kalendárnom týždni 2026',
    tyzdenZameraniaAuto: true,
    etapy: [
      {
        id: 'prevzatie',
        profesiaKod: 'milnik',
        nazov: 'PREVZATIE STAVBY',
        trvanieDni: 1,
        nadvaznosti: [],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
      },
      {
        id: 'elektro-rozvody',
        profesiaKod: 'elektrikari',
        nazov: 'montáž rozvodov',
        trvanieDni: 2,
        nadvaznosti: [{ predchodcaId: 'prevzatie', typ: 'SS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'elektroinstalacia',
      },
      {
        id: 'stavba-povrchy',
        profesiaKod: 'stavbari',
        nazov: 'úprava povrchov stien',
        trvanieDni: 3,
        nadvaznosti: [{ predchodcaId: 'prevzatie', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'stavba-praca',
      },
      {
        id: 'podlaha-pokladka',
        profesiaKod: 'stavbari',
        nazov: 'pokládka podlahy',
        trvanieDni: 1,
        nadvaznosti: [{ predchodcaId: 'elektro-rozvody', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'podlaha',
      },
      {
        id: 'stavba-malovanie',
        profesiaKod: 'stavbari',
        nazov: 'maľovanie',
        trvanieDni: 2,
        nadvaznosti: [{ predchodcaId: 'podlaha-pokladka', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'stavba-praca',
      },
      {
        id: 'elektro-kompletaz-stavba',
        profesiaKod: 'elektrikari',
        nazov: 'kompletáž_stavba',
        trvanieDni: 1,
        nadvaznosti: [{ predchodcaId: 'stavba-povrchy', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'elektroinstalacia',
      },
      {
        id: 'tapetovanie',
        profesiaKod: 'tapetari',
        nazov: 'tapetovanie',
        trvanieDni: 2,
        nadvaznosti: [{ predchodcaId: 'stavba-malovanie', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'stavba-praca',
      },
      {
        id: 'nabytok-montaz',
        profesiaKod: 'stolari',
        nazov: 'montáž nábytku',
        trvanieDni: 5,
        nadvaznosti: [{ predchodcaId: 'tapetovanie', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 11,
        modulKod: 'vstavany-nabytok',
      },
      {
        id: 'elektro-kompletaz-nabytok',
        profesiaKod: 'elektrikari',
        nazov: 'kompletáž_nábytok',
        trvanieDni: 2,
        nadvaznosti: [{ predchodcaId: 'nabytok-montaz', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'elektroinstalacia',
      },
      {
        id: 'podlaha-listovanie',
        profesiaKod: 'stavbari',
        nazov: 'lištovanie podlahy',
        trvanieDni: 2,
        nadvaznosti: [{ predchodcaId: 'nabytok-montaz', typ: 'FS', posunDni: 0 }],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
        modulKod: 'podlaha',
      },
      {
        id: 'odovzdanie',
        profesiaKod: 'milnik',
        nazov: 'ODOVZDANIE DIELA',
        trvanieDni: 1,
        nadvaznosti: [
          { predchodcaId: 'elektro-kompletaz-nabytok', typ: 'FS', posunDni: 0 },
          { predchodcaId: 'podlaha-listovanie', typ: 'FS', posunDni: 0 },
        ],
        pevnyStart: null,
        vyrobnaLehotaTyzdn: 0,
      },
    ],
  }
}

/** Nájde profesiu podľa kódu s bezpečným neutrálnym fallbackom. */
export function profesiaPodlaKodu(
  kod: string,
  profesie: readonly ProfesiaHarmonogramu[] = PREDVOLENE_PROFESIE,
): ProfesiaHarmonogramu {
  return (
    profesie.find((p) => p.kod === kod) ??
    PREDVOLENE_PROFESIE.find((p) => p.kod === kod) ?? {
      kod,
      nazov: kod.toUpperCase(),
      farbaPozadia: '#A8ADB8',
      farbaTextu: '#111111',
      poradie: 99,
    }
  )
}
