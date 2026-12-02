/**
 * Čisté výpočty pre Dashboard (KPI súčty, stavy a posledné zákazky bez Reactu a DB).
 * Sumy sa rátajú presne cez `decimal.js` (`d()`), nikdy nie plávajúcou desatinnou čiarkou.
 */
import { d } from '@/lib/kalkulacia/desatinne'
import type { Cislo } from '@/lib/kalkulacia/typy'
import { poctyEvidencie, zoradZakazky } from '@/lib/pohlady/evidencia'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'

export type ZhrnutieDashboardu = {
  /** Zákazky v aktívnom riešení (všetky okrem ukončených). */
  pocetAktivnych: number
  pocetRozpracovanych: number
  pocetOdoslanych: number
  pocetSchvalenychARealizacie: number
  pocetUkoncenych: number
  /** Súčet predajných cien bez DPH všetkých aktívnych zákaziek (okrem ukončených). */
  objemAktivnychBezDph: Cislo
  /** Súčet predajných cien bez DPH odoslaných, schválených a v realizácii. */
  objemOdoslanychBezDph: Cislo
  /** Najnovšie upravené zákazky pre prehľad na dashboarde. */
  posledne: KartaZakazky[]
}

/**
 * Spočíta KPI prehľad dashboardu zo zoznamu nearchivovaných kariet zákaziek.
 * Vráti presné sumy v 2 desatinných miestach a najviac `limitPoslednych` najnovších zákaziek.
 */
export function zhrnutieDashboardu(karty: readonly KartaZakazky[], limitPoslednych = 6): ZhrnutieDashboardu {
  const pocty = poctyEvidencie(karty)
  let objemAktivnych = d('0')
  let objemOdoslanych = d('0')

  for (const k of karty) {
    if (k.bezDph === null) continue
    const suma = d(k.bezDph)
    if (k.stav !== 'ukoncene') objemAktivnych = objemAktivnych.plus(suma)
    if (k.stav === 'odoslane' || k.stav === 'schvalene' || k.stav === 'realizacia') {
      objemOdoslanych = objemOdoslanych.plus(suma)
    }
  }

  return {
    pocetAktivnych: pocty.vsetky,
    pocetRozpracovanych: pocty.rozpracovane,
    pocetOdoslanych: pocty.odoslane,
    pocetSchvalenychARealizacie: pocty.schvalene + pocty.realizacia,
    pocetUkoncenych: pocty.ukoncene,
    objemAktivnychBezDph: objemAktivnych.toFixed(2),
    objemOdoslanychBezDph: objemOdoslanych.toFixed(2),
    posledne: zoradZakazky(karty, 'zmena').slice(0, limitPoslednych),
  }
}
