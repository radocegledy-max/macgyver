'use client'

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import type { KonfiguratorModulu as DataKonfiguratora } from '@/lib/data/konfigurator'
import type { Modul, VysledokModulu } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu, VysledokGenerovania } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModulu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { idPodlaKluca, suhrny, type Suhrny, type ZakladPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { ChybaZosuladenia, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import type { MoznostiVykonania } from '@/lib/store'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'

/** Dáta dynamického konfigurátora zo servera (stránka modulu, `nacitajKonfiguratorModulu`). */
export type DataDynamicka = {
  konfigurator: DataKonfiguratora
  /** definície podľa id revízie (zosúladenie všetkých modulov s voľbami pri zmene miestností) */
  definicie: Record<string, DefiniciaKonfiguratora>
  /** Admin – „Nastavenia konfigurátora“, „Uložiť do Správy“ */
  admin: boolean
  /** verzia zákazky (vstup „Uložiť do Správy“) */
  verziaId: string
}

/** Slot „Uložiť do Správy“ (komponent a akciu dodá balík Správy – B3; agent celku ho zapojí). */
export type SlotUlozenia = (vstup: VstupUlozeniaDoSpravy) => ReactNode

type Oznam = { text: string; spat: number; fokus: string | null }

export type MoznostiZmeny = {
  /** rovnaká značka do 900 ms = jeden krok Vrátiť (písanie do poľa, ťahanie farby) */
  znacka?: string
  /** oznam s Vrátiť v spodnej lište po vratnom čine */
  oznam?: string
  /** selektor prvku, na ktorý ide focus po Vrátiť z oznamu */
  fokus?: string
}

export type HodnotaDynamicka = {
  kod: string
  data: DataDynamicka
  definicia: DefiniciaKonfiguratora
  /** voľby modulu (bez uložených volieb prázdne s pripnutou revíziou) */
  konfig: KonfigModulu
  modul: Modul
  vm: VysledokModulu
  /** generovanie nad aktuálnymi voľbami (výsledky výskytov – rozpis, cena, súčasti, krátky popis) */
  gen: VysledokGenerovania
  /** id položky podľa `konfigKluc` */
  ids: ReadonlyMap<string, string>
  suhrny: Suhrny
  z: ZakladPohladu
  upravy: boolean
  interne: boolean
  /** kontext akcií (definícia, miestnosti, nové id) */
  akcia: KontextAkcie
  /** nové voľby → zosúladená dávka (jedno Vrátiť); vráti, či sa uložila */
  zmen: (konfig: KonfigModulu, moznosti?: MoznostiZmeny) => boolean
  /** iné operácie (pôvodné položky, miestnosti) s oznamom */
  vykonajSOznamom: (operacie: readonly Operacia[], moznosti?: MoznostiZmeny & Pick<MoznostiVykonania, 'znacka'>) => boolean
  /** oznam pre spodnú lištu (s Vrátiť), kým sa nič ďalšie nezmenilo */
  oznam: Hlasenie | null
  /** rozbalený výskyt (jeden naraz, ako ukážka) */
  otvoreny: string | null
  otvor: (vyskyt: string | null) => void
  /** otvorený formulár „+ vlastný …“ */
  vlastnaForma: { vyskyt: string; parameter: string } | null
  nastavVlastnuFormu: (f: { vyskyt: string; parameter: string } | null) => void
  ulozitDoSpravy: SlotUlozenia | undefined
}

const Kontext = createContext<HodnotaDynamicka | null>(null)

export function useDynamicky(): HodnotaDynamicka {
  const h = use(Kontext)
  if (!h) throw new Error('Dynamický konfigurátor: komponent musí byť vnútri <DynamickyProvider>.')
  return h
}

const uuid = () => globalThis.crypto.randomUUID()

/**
 * Stav obrazovky dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6): voľby modulu z obchodu, generovanie
 * a sumy z enginu, `zmen` = `operacieKonfiguratora` → `vykonaj` (jedno kliknutie = jedna dávka = jedno Vrátiť zmenu),
 * oznam s Vrátiť, rozbalený výskyt a formulár vlastnej voľby. Musí byť vnútri `KonfiguratorProvider`.
 */
export function DynamickyProvider({ data, ulozitDoSpravy, children }: { data: DataDynamicka; ulozitDoSpravy?: SlotUlozenia; children: ReactNode }) {
  const obchod = useObchod()
  const { kod, upravy, interne, korenRef } = useKonfigurator()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)) as Modul
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  const vypocet = useRozpocet((s) => s.rozpocet.vypocetMiestnosti)
  const vm = useVysledok((v) => v.moduly[kod]) as VysledokModulu
  const spat = useRozpocet((s) => s.historia.spat)
  const { definicia, definiciaId, cenyDefinicie } = data.konfigurator
  const ulozenyKonfig = modul.konfig
  const konfig = useMemo(() => konfigModulu({ konfig: ulozenyKonfig }, definiciaId), [ulozenyKonfig, definiciaId])
  const gen = useMemo(() => generujModul({ definicia, konfig, miestnosti, vypocet }), [definicia, konfig, miestnosti, vypocet])
  const ids = useMemo(() => idPodlaKluca(modul.polozky), [modul.polozky])
  const sumy = useMemo(() => suhrny(definicia, gen, ids, vm), [definicia, gen, ids, vm])
  const z = useMemo<ZakladPohladu>(() => ({ definicia, konfig, miestnosti, vypocet, prirazka: modul.prirazka, cenyDefinicie }), [definicia, konfig, miestnosti, vypocet, modul.prirazka, cenyDefinicie])
  const akcia = useMemo<KontextAkcie>(() => ({ definicia, miestnosti, vypocet, noveId: uuid }), [definicia, miestnosti, vypocet])
  const definicie = useMemo(() => ({ ...data.definicie, [definiciaId]: definicia }), [data.definicie, definiciaId, definicia])

  const [oznamStav, setOznam] = useState<Oznam | null>(null)
  const [otvoreny, otvor] = useState<string | null>(null)
  const [vlastnaForma, nastavVlastnuFormu] = useState<{ vyskyt: string; parameter: string } | null>(null)

  const poCine = useCallback(
    (moznosti: MoznostiZmeny | undefined) => {
      if (moznosti?.oznam) {
        const o = { text: moznosti.oznam, spat: obchod.stav().historia.spat, fokus: moznosti.fokus ?? null }
        setOznam(o)
        oznamCitacke(korenRef.current, moznosti.oznam)
      } else setOznam(null)
    },
    [obchod, korenRef],
  )

  const zmen = useCallback(
    (novy: KonfigModulu, moznosti?: MoznostiZmeny) => {
      let operacie: Operacia[]
      try {
        operacie = operacieKonfiguratora(obchod.stav().rozpocet, definicie, { modul: kod, konfig: novy }, uuid, { ceny: cenyDefinicie })
      } catch (e) {
        if (e instanceof ChybaZosuladenia) return false
        throw e
      }
      const v = obchod.vykonaj(operacie, moznosti?.znacka ? { znacka: moznosti.znacka } : undefined)
      if (!v.ok) return false
      poCine(moznosti)
      return true
    },
    [obchod, definicie, kod, cenyDefinicie, poCine],
  )

  const vykonajSOznamom = useCallback(
    (operacie: readonly Operacia[], moznosti?: MoznostiZmeny) => {
      if (operacie.length === 0) return false
      const v = obchod.vykonaj(operacie, moznosti?.znacka ? { znacka: moznosti.znacka } : undefined)
      if (!v.ok) return false
      poCine(moznosti)
      return true
    },
    [obchod, poCine],
  )

  // oznam platí, kým sa história nepohla (Vrátiť zmenu, Ctrl Z alebo ďalšia zmena ho skryjú)
  const oznam = useMemo<Hlasenie | null>(() => {
    if (!oznamStav || oznamStav.spat !== spat) return null
    return {
      druh: 'ok',
      text: oznamStav.text,
      akcia: {
        text: 'Vrátiť',
        onClick: () => {
          const fokus = oznamStav.fokus
          obchod.spat()
          setOznam(null)
          requestAnimationFrame(() => {
            const ciel = fokus ? document.querySelector<HTMLElement>(fokus) : null
            ;(ciel ?? document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]'))?.focus({ preventScroll: Boolean(ciel) })
          })
        },
      },
    }
  }, [oznamStav, spat, obchod])

  const hodnota = useMemo<HodnotaDynamicka>(
    () => ({
      kod,
      data,
      definicia,
      konfig,
      modul,
      vm,
      gen,
      ids,
      suhrny: sumy,
      z,
      upravy,
      interne,
      akcia,
      zmen,
      vykonajSOznamom,
      oznam,
      otvoreny,
      otvor,
      vlastnaForma,
      nastavVlastnuFormu,
      ulozitDoSpravy: data.admin ? ulozitDoSpravy : undefined,
    }),
    [kod, data, definicia, konfig, modul, vm, gen, ids, sumy, z, upravy, interne, akcia, zmen, vykonajSOznamom, oznam, otvoreny, vlastnaForma, ulozitDoSpravy],
  )
  return <Kontext value={hodnota}>{children}</Kontext>
}
