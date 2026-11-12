'use client'

import { useCallback, useMemo } from 'react'
import { flushSync } from 'react-dom'
import type { PolozkaCennikaZaklad } from '@/lib/cennik'
import { fq, mjL, NB, parseNum, type Cislo, type Polozka } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import {
  jeOdobratie,
  krokMnozstva,
  operacieMnozstva,
  pridanieVlastnej,
  pridanieZCennika,
  type CielPridania,
} from '@/lib/konfigurator/vyber'
import type { NovaPolozka } from '@/lib/operacie'
import { nastavVazbuPolozky, odstranPolozku, zapisBunku } from '@/lib/operacie'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'

/** Selektory prvkov pohľadu Konfigurátor (focus po akcii). */
export const SEL_VYBERU = {
  riadok: (id: string) => `[data-row="${CSS.escape(id)}"]`,
  mnozstvo: (id: string) => `[data-row="${CSS.escape(id)}"] [data-k="q:${CSS.escape(id)}"]`,
  pridat: (katalogId: string) => `[data-karta="${CSS.escape(katalogId)}"] [data-rz="pridat"]`,
  nadpis: '[data-rz="vyber-nadpis"]',
}

export type AkcieVyberu = {
  /** „Pridať“ / „Pridať ďalšiu“ z cenníka (aj zo zoznamu vlastnej položky); vráti id novej položky zákazky */
  pridajZCennika: (ciel: CielPridania, p: PolozkaCennikaZaklad, za?: string) => string | null
  /** „Pridať ako novú položku“ */
  pridajVlastnu: (ciel: CielPridania, nova: NovaPolozka) => string | null
  /** − / + steppera (z textu v poli) */
  krok: (p: Polozka, smer: 1 | -1, text: string, mnozstvo: Cislo | null) => void
  /** prepísané množstvo; 0 = odobrať */
  zapisMnozstvo: (p: Polozka, text: string) => void
  /** „Odobrať“ */
  odober: (p: Polozka) => void
  /** „z výmery“ (kód výmery) a zrušenie väzby (null) */
  naviaz: (p: Polozka, vymera: string | null) => void
  /** focus po odobratí: „Pridať“ karty cenníka, inak nadpis výberu */
  fokusPoOdobrati: (p: Pick<Polozka, 'katalogPolozkaId'>) => void
}

/**
 * Akcie pohľadu Konfigurátor nad obchodom: každá je jedna dávka operácií (jedno Späť, AuditLog a kontrola verzie
 * pri ukladaní), po nej sa focus presunie na prvok, ktorý zmysel dáva (prvok akcie zmizol), a čítačka dostane krátke
 * oznámenie (`oznamCitacke`).
 */
export function useAkcieVyberu(): AkcieVyberu {
  const obchod = useObchod()
  const { kod, vykonaj, korenRef, detail, prepniDetail } = useKonfigurator()

  const oznam = useCallback((text: string) => oznamCitacke(korenRef.current, text), [korenRef])
  const fokus = useCallback(
    (selektor: string) => {
      const el = korenRef.current?.querySelector<HTMLElement>(selektor)
      el?.focus({ preventScroll: false })
      return el !== null && el !== undefined
    },
    [korenRef],
  )

  const fokusPoOdobrati = useCallback(
    (p: Pick<Polozka, 'katalogPolozkaId'>) => {
      if (p.katalogPolozkaId && fokus(SEL_VYBERU.pridat(p.katalogPolozkaId))) return
      fokus(SEL_VYBERU.nadpis)
    },
    [fokus],
  )

  const pridaj = useCallback(
    (vysledok: ReturnType<typeof pridanieZCennika>, nazov: string) => {
      if (!vysledok) return null
      let ok = false
      flushSync(() => {
        ok = obchod.vykonaj(vysledok.operacie).ok
      })
      if (!ok) return null
      if (!fokus(SEL_VYBERU.mnozstvo(vysledok.polozkaId))) fokus(`${SEL_VYBERU.riadok(vysledok.polozkaId)} button`)
      oznam(`Pridané: ${nazov}.`)
      return vysledok.polozkaId
    },
    [obchod, fokus, oznam],
  )

  const odober = useCallback(
    (p: Polozka) => {
      const ops = odstranPolozku(obchod.stav().rozpocet, kod, p.id)
      if (ops.length === 0) return
      flushSync(() => {
        if (detail === p.id) prepniDetail(p.id)
        vykonaj(ops)
      })
      fokusPoOdobrati(p)
      oznam(`Odobraté: ${p.predmet || 'Nová položka'}.`)
    },
    [obchod, kod, detail, prepniDetail, vykonaj, fokusPoOdobrati, oznam],
  )

  return useMemo<AkcieVyberu>(
    () => ({
      pridajZCennika: (ciel, p, za) => {
        const ids = { polozka: globalThis.crypto.randomUUID(), sekcia: globalThis.crypto.randomUUID() }
        return pridaj(pridanieZCennika(obchod.stav().rozpocet, kod, ciel, p, ids, za), p.nazov)
      },
      pridajVlastnu: (ciel, nova) =>
        pridaj(pridanieVlastnej(obchod.stav().rozpocet, kod, ciel, nova, globalThis.crypto.randomUUID()), nova.predmet),
      krok: (p, smer, text, mnozstvo) => {
        // rozpísaný text v poli má prednosť pred množstvom z enginu (jedna dávka, jedno Späť)
        const zPola = text === fq(mnozstvo, p.mj) ? null : parseNum(text)
        const zaklad = zPola !== null && !d(zPola).isNeg() ? zPola : mnozstvo
        const q = krokMnozstva(zaklad, smer)
        if (q === 'bezZmeny') return
        if (q === null) {
          odober(p)
          return
        }
        vykonaj(zapisBunku(obchod.stav().rozpocet, kod, `q:${p.id}`, q))
        oznam(`Množstvo ${fq(q, p.mj)}${NB}${mjL(p.mj)}.`)
      },
      zapisMnozstvo: (p, text) => {
        if (jeOdobratie(text)) {
          odober(p)
          return
        }
        vykonaj(operacieMnozstva(obchod.stav().rozpocet, kod, p.id, text))
      },
      odober,
      naviaz: (p, vymera) => {
        const ops = nastavVazbuPolozky(obchod.stav().rozpocet, kod, p.id, vymera)
        if (ops.length === 0) return
        flushSync(() => vykonaj(ops))
        oznam(vymera === null ? 'Väzba na výmeru je zrušená.' : 'Množstvo je z výmery.')
      },
      fokusPoOdobrati,
    }),
    [obchod, kod, pridaj, odober, vykonaj, oznam, fokusPoOdobrati],
  )
}
