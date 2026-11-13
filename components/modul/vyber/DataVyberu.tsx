'use client'

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cennikModulu } from '@/lib/sprava/akcie'
import type { BeznaVymera, CennikModulu, PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'

/** Dáta pohľadu Konfigurátor zo servera (stránka modulu) – cenník modulu, merné jednotky a čo smie používateľ. */
export type DataVyberu = {
  /** cenník modulu (`cennikModulu`); null = bez prístupu (Čitateľ) alebo chyba – vidno iba vybrané položky */
  cennik: CennikModulu | null
  /** značky merných jednotiek z číselníka (vlastná položka); prázdne = voľný text */
  merneJednotky: readonly string[]
  /**
   * aktívne miestnosti zo Správy → Číselníky („1.01 Chodba“) – návrhy v poli Miestnosť položky (pole ostáva voľné,
   * deaktivovaná miestnosť sa neponúka, ale položky, ktoré ju majú, ju majú ďalej); vynechané = bez návrhov
   */
  miestnosti?: readonly string[]
  /** id verzie rozpočtu („Uložiť do cenníka“) */
  verziaId: string
  /** ponúknuť „Uložiť do cenníka“ (Admin, Rozpočtár) – pri odpovedi `pristup` sa akcia skryje */
  ulozitDoCennika: boolean
  /** odkaz „Doplniť cenník“ do Správy (Admin) */
  spravaCennika: boolean
  /** aktívne zostavy konfigurátora (`zostavyKonfiguratora`); null / vynechané = bez prístupu (Čitateľ) alebo chyba */
  zostavy?: Zostava[] | null
  /** bežné výmery firmy – názov a MJ výmery, ktorú zákazka nemá (panel zostavy) */
  bezneVymery?: BeznaVymera[]
  /** ponúknuť „Uložiť výber ako zostavu“ (Admin, Rozpočtár) */
  ulozitZostavu?: boolean
}

export type HodnotaVyberu = Omit<DataVyberu, 'zostavy' | 'bezneVymery'> & {
  /** aktívne zostavy konfigurátora (po „Uložiť výber ako zostavu“ aj nová); prázdne = žiadne alebo bez prístupu */
  zostavy: readonly Zostava[]
  bezneVymery: readonly BeznaVymera[]
  /** zostavy po zápise (odpoveď servera) */
  nastavZostavy: (z: readonly Zostava[]) => void
  /** všetky položky cenníka modulu podľa id */
  cennikPodlaId: ReadonlyMap<string, PolozkaKonfiguratora>
  /** server zápis do cenníka odmietol (`pristup`) – akcia sa už neponúka */
  bezPravaCennika: boolean
  nastavBezPravaCennika: () => void
}

const Kontext = createContext<HodnotaVyberu | null>(null)

const PRAZDNE: DataVyberu = { cennik: null, merneJednotky: [], verziaId: '', ulozitDoCennika: false, spravaCennika: false }

/** Najkratší odstup dvoch obnovení cenníka – návrat na kartu pošle `visibilitychange` aj `focus` naraz. */
const ODSTUP_OBNOVENIA_MS = 1000

/** Cenník bez odpovede servera (`ok`) – rovnaký tvar ako zo stránky modulu. */
function cennikZOdpovede(o: CennikModulu): CennikModulu {
  return { modulKod: o.modulKod, prirazka: o.prirazka, datum: o.datum, sekcie: o.sekcie, dodavatelia: o.dodavatelia, pocetPoloziek: o.pocetPoloziek, staraCena: o.staraCena }
}

/**
 * Cenník modulu, ktorý sa obnoví pri návrate na kartu prehliadača (viditeľnosť / focus okna): Admin mohol medzitým
 * v inej karte zmeniť cenu alebo položku v Správe a otvorený konfigurátor by inak ponúkal starú cenu až do obnovenia
 * stránky. Obnovený cenník sa použije, iba ak sa naozaj zmenil (žiadne prekreslenie bez zmeny) a patrí k cenníku zo
 * servera, z ktorého vznikol (nové dáta stránky ho nahradia). Rozpracovaný vstup ostáva – karty sú podľa id položky.
 * Ceny položiek, ktoré už v zákazke sú, sa nemenia (cena v zákazke je snímka, KONCEPT-2 §3.2).
 */
function useCennikSObnovenim(zoServera: CennikModulu | null): CennikModulu | null {
  const [obnoveny, setObnoveny] = useState<{ zdroj: CennikModulu; cennik: CennikModulu } | null>(null)
  useEffect(() => {
    if (!zoServera) return
    let platne = true
    let posledne = Date.now()
    const naNavrat = () => {
      if (document.visibilityState !== 'visible' || Date.now() - posledne < ODSTUP_OBNOVENIA_MS) return
      posledne = Date.now()
      cennikModulu(zoServera.modulKod)
        .then((o) => {
          if (!platne || !o.ok) return
          const novy = cennikZOdpovede(o)
          setObnoveny((s) => {
            const doteraz = s && s.zdroj === zoServera ? s.cennik : zoServera
            return JSON.stringify(doteraz) === JSON.stringify(novy) ? s : { zdroj: zoServera, cennik: novy }
          })
        })
        .catch(() => {
          // bez siete ostáva doterajší cenník – ďalší návrat to skúsi znova
        })
    }
    document.addEventListener('visibilitychange', naNavrat)
    window.addEventListener('focus', naNavrat)
    return () => {
      platne = false
      document.removeEventListener('visibilitychange', naNavrat)
      window.removeEventListener('focus', naNavrat)
    }
  }, [zoServera])
  return obnoveny && obnoveny.zdroj === zoServera ? obnoveny.cennik : zoServera
}

const ZIADNE_ZOSTAVY: readonly Zostava[] = []
const ZIADNE_VYMERY: readonly BeznaVymera[] = []

export function DataVyberuProvider({ data, children }: { data: DataVyberu | undefined; children: ReactNode }) {
  const zoServera = data ?? PRAZDNE
  const [bezPrava, setBezPrava] = useState(false)
  // zostavy zo servera; po „Uložiť výber ako zostavu“ zoznam z odpovede (kým nepríde nový zo servera)
  const [ulozene, setUlozene] = useState<{ zdroj: Zostava[] | null | undefined; zostavy: readonly Zostava[] } | null>(null)
  const zostavy = ulozene && ulozene.zdroj === zoServera.zostavy ? ulozene.zostavy : (zoServera.zostavy ?? ZIADNE_ZOSTAVY)
  const cennik = useCennikSObnovenim(zoServera.cennik)
  const d = useMemo<DataVyberu>(() => (cennik === zoServera.cennik ? zoServera : { ...zoServera, cennik }), [zoServera, cennik])
  const cennikPodlaId = useMemo(
    () => new Map((d.cennik?.sekcie ?? []).flatMap((s) => s.polozky.map((p) => [p.id, p] as const))),
    [d.cennik],
  )
  const zdrojZostav = zoServera.zostavy
  const hodnota = useMemo<HodnotaVyberu>(
    () => ({
      ...d,
      zostavy,
      bezneVymery: d.bezneVymery ?? ZIADNE_VYMERY,
      nastavZostavy: (z) => setUlozene({ zdroj: zdrojZostav, zostavy: z }),
      cennikPodlaId,
      bezPravaCennika: bezPrava,
      nastavBezPravaCennika: () => setBezPrava(true),
    }),
    [d, zostavy, zdrojZostav, cennikPodlaId, bezPrava],
  )
  return <Kontext value={hodnota}>{children}</Kontext>
}

/** Dáta výberu z cenníka; mimo poskytovateľa prázdne (bez cenníka). */
export function useDataVyberu(): HodnotaVyberu {
  const h = use(Kontext)
  return h ?? { ...PRAZDNE, zostavy: ZIADNE_ZOSTAVY, bezneVymery: ZIADNE_VYMERY, nastavZostavy: () => {}, cennikPodlaId: new Map(), bezPravaCennika: true, nastavBezPravaCennika: () => {} }
}
