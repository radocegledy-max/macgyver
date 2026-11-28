/**
 * Definícia konfigurátora 15 Čalúnenie (docs/KONFIGURATOR-VYROBKY.md §6) – čalúnená posteľ a panely (typ firmy),
 * nástenné panely (odhad za m²) a lavica (odhad za bm), k tomu doprava čalúnnika v kilometroch (cena firmy). Látka je
 * text do „Materiál / popis“ v ponuke, nie príplatok (rozpor R5 – príplatok by násobil iba hlavný riadok, vec ho nemá).
 *
 * Na položky cenníka sa odkazuje názvom (`k.kat('…')`); čisté dáta bez DB.
 */
import type { DefiniciaKonfiguratora, RychlyStart } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { ako, dlzka, IZBY_SPALNE, JE_KUS, krok, kus, polozkova, popis, sekciaModulu, TEXTY_VYROBKOV, vec, vKus, vOdhad, vs, zDlzky } from './vyrobky'

export const KOD_MODULU_15 = 'calunenie'

/** Sekcia položiek firmy (Excel hárok Čalúnenie). */
export const SEKCIA_15 = 'Čalúnenie'

export const POLOZKY_15 = { panely: 'ČALÚNENÉ PANELY - POSTEĽ', doprava: 'Doprava BB-BS-BB (2x100km)' } as const

export const PRIKLADY_15 = { panel: 'Čalúnený nástenný panel na mieru', lavica: 'Čalúnená lavica na mieru' } as const

/** 2 nové položky s cenou „príklad“ (§9.1) pri prirážke modulu 20 %. */
export const NOVE_POLOZKY_15: readonly NovaPolozkaModulu[] = [
  { nazov: PRIKLADY_15.panel, mj: 'm2', sekcia: SEKCIA_15, cena: { druh: 'priklad', nakup: '120', predaj: '144' }, udaje: { popis: 'látka podľa výberu' } },
  { nazov: PRIKLADY_15.lavica, mj: 'bm', sekcia: SEKCIA_15, cena: { druh: 'priklad', nakup: '220', predaj: '264' }, udaje: { popis: 'látka podľa výberu, molitan, drevená kostra' } },
]

/** Doprava čalúnnika: 2 × 100 km (cenník a Excel – §9.3). */
export const KM_DOPRAVY_15 = '200'

/** Definícia 15 s odkazmi na cenník podľa `k`. */
export function definiciaCalunenie(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const P = POLOZKY_15
  const X = PRIKLADY_15
  const sekcia = sekciaModulu(k, [P.panely, P.doprava], SEKCIA_15)
  const kat = (nazov: string) => k.kat(nazov)
  const latka = () => popis('Látka', 'napr. III. cenová kategória, Aquaclean')

  const postel = vec({
    id: 'postel',
    nazov: 'Čalúnená posteľ a panely',
    ikona: 'postel',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalšiu posteľ s iným nastavením',
    parametre: [ako([vKus('panely', P.panely)], 'panely', 'napr. Posteľ podľa výkresu'), latka()],
    sucasti: [kus('Čalúnená posteľ', sekcia, { panely: kat(P.panely) }, null)],
    frazy: ['postel', 'celo postele'],
  })
  const panel = vec({
    id: 'panel',
    nazov: 'Čalúnené nástenné panely',
    ikona: 'zastena',
    miesto: [IZBY_SPALNE],
    opakovanie: 'ďalšie panely s iným nastavením',
    parametre: [
      ako([vOdhad('Odhad podľa plochy')], 'odhad', 'napr. Panely podľa výkresu'),
      dlzka('Plocha panelov', '2', 'šírka × výška panelov', { id: 'plocha', jednotka: 'm²' }),
      latka(),
    ],
    sucasti: [kus('Nástenné panely', sekcia, {}, JE_KUS), zDlzky('panel', 'Čalúnený panel', sekcia, kat(X.panel), { mj: 'm²' }, 'plocha')],
    frazy: ['calunene panely', 'obklad steny latkou'],
  })
  const lavica = vec({
    id: 'lavica',
    nazov: 'Čalúnená lavica',
    ikona: 'sedacka',
    miesto: [{ znacka: 'kuchyna' }, { znacka: 'chodba' }],
    opakovanie: 'ďalšiu lavicu',
    parametre: [ako([vOdhad()], 'odhad', 'napr. Lavica podľa výkresu'), dlzka('Dĺžka lavice', '1.5', 'jedálenská alebo chodbová lavica'), latka()],
    sucasti: [kus('Čalúnená lavica', sekcia, {}, JE_KUS), zDlzky('lavica', 'Čalúnená lavica', sekcia, kat(X.lavica))],
  })
  const doprava = polozkova('doprava', 'Doprava', 'auto', P.doprava, kat(P.doprava), 'km', { druh: 'rucne', predvolene: KM_DOPRAVY_15 })

  return {
    format: 1,
    modulKod: KOD_MODULU_15,
    texty: { ...TEXTY_VYROBKOV },
    kroky: [
      krok({ id: 'calunenie', nazov: 'Čalúnenie', otazka: 'Čo sa bude čalúniť?', sekcia, dlazdice: [postel, panel, lavica], vlastnaPraca: true }),
      krok({
        id: 'doprava',
        nazov: 'Doprava',
        otazka: 'Koľko kilometrov bude doprava?',
        sekcia,
        dlazdice: [doprava],
        odporucania: [{ podmienka: { vsetky: [{ krok: 'calunenie' }, { nie: { dlazdica: 'doprava' } }] }, text: 'K čalúneniu sa ráta doprava čalúnnika (2 × 100 km).', dlazdica: 'doprava' }],
      }),
    ],
    rychleStarty: RYCHLE_STARTY_15,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§9.5) – posteľ / panely do prvej izby na spanie (predvolené miesto), k tomu doprava
// ---------------------------------------------------------------------------------------------------------------

export const RYCHLE_STARTY_15: RychlyStart[] = [
  { id: 'postel', nazov: 'Čalúnená posteľ do spálne s dopravou', ikona: 'postel', vyskyty: [vs('postel'), vs('doprava')] },
  { id: 'panely', nazov: 'Čalúnené panely za posteľ s dopravou', ikona: 'zastena', vyskyty: [vs('panel'), vs('doprava')] },
]
