'use client'

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cennikModulu, zostavyKonfiguratora } from '@/lib/sprava/akcie'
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

/** Najkratší odstup dvoch obnovení (cenník, zostavy) – návrat na kartu pošle `visibilitychange` aj `focus` naraz. */
const ODSTUP_OBNOVENIA_MS = 1000

/** Cenník bez odpovede servera (`ok`) – rovnaký tvar ako zo stránky modulu. */
function cennikZOdpovede(o: CennikModulu): CennikModulu {
  return { modulKod: o.modulKod, prirazka: o.prirazka, datum: o.datum, sekcie: o.sekcie, dodavatelia: o.dodavatelia, pocetPoloziek: o.pocetPoloziek, staraCena: o.staraCena }
}

/**
 * Hodnota zo servera, ktorá sa obnoví pri návrate na kartu prehliadača (viditeľnosť / focus okna, najviac raz za
 * sekundu): `nacitaj` ju vypýta znova a obnovená sa použije, iba ak sa naozaj zmenila (porovnanie JSON – žiadne
 * prekreslenie bez zmeny) a patrí k hodnote zo servera, z ktorej vznikla (nové dáta stránky ju nahradia). `nastav`
 * zapíše hodnotu z odpovede zápisu (napr. „Uložiť výber ako zostavu“) – platí, kým nepríde nová zo servera.
 */
function useObnovaPriNavrate<T>(zoServera: T | null, nacitaj: (z: T) => Promise<T | null>): [T | null, (h: T) => void] {
  const [obnovena, setObnovena] = useState<{ zdroj: T | null; hodnota: T } | null>(null)
  const nacitajRef = useRef(nacitaj)
  useLayoutEffect(() => {
    nacitajRef.current = nacitaj
  })
  useEffect(() => {
    if (zoServera === null) return
    let platne = true
    let posledne = Date.now()
    const naNavrat = () => {
      if (document.visibilityState !== 'visible' || Date.now() - posledne < ODSTUP_OBNOVENIA_MS) return
      posledne = Date.now()
      nacitajRef
        .current(zoServera)
        .then((nova) => {
          if (!platne || nova === null) return
          setObnovena((s) => {
            const doteraz = s && s.zdroj === zoServera ? s.hodnota : zoServera
            return JSON.stringify(doteraz) === JSON.stringify(nova) ? s : { zdroj: zoServera, hodnota: nova }
          })
        })
        .catch(() => {
          // bez siete ostáva doterajšia hodnota – ďalší návrat to skúsi znova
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
  const nastav = useCallback((hodnota: T) => setObnovena({ zdroj: zoServera, hodnota }), [zoServera])
  return [obnovena && obnovena.zdroj === zoServera ? obnovena.hodnota : zoServera, nastav]
}

/**
 * Cenník modulu s obnovou pri návrate na kartu: Admin mohol medzitým v inej karte zmeniť cenu alebo položku v Správe
 * a otvorený konfigurátor by inak ponúkal starú cenu až do obnovenia stránky. Rozpracovaný vstup ostáva – karty sú
 * podľa id položky. Ceny položiek, ktoré už v zákazke sú, sa nemenia (cena v zákazke je snímka, KONCEPT-2 §3.2).
 */
async function nacitajCennik(z: CennikModulu): Promise<CennikModulu | null> {
  const o = await cennikModulu(z.modulKod)
  return o.ok ? cennikZOdpovede(o) : null
}

/** Zostavy a bežné výmery konfigurátora (obnovujú sa spolu – bežné výmery berú aj kódy zo zostáv). */
type ZostavyVyberu = { zostavy: readonly Zostava[]; bezneVymery: readonly BeznaVymera[] }

const ZIADNE_ZOSTAVY: readonly Zostava[] = []
const ZIADNE_VYMERY: readonly BeznaVymera[] = []

export function DataVyberuProvider({ data, children }: { data: DataVyberu | undefined; children: ReactNode }) {
  const zoServera = data ?? PRAZDNE
  const [bezPrava, setBezPrava] = useState(false)
  const [cennik] = useObnovaPriNavrate(zoServera.cennik, nacitajCennik)
  // zostavy zo servera (aj s bežnými výmerami) s obnovou pri návrate na kartu – admin ich mohol v Správe upraviť,
  // pridať alebo zmazať; po „Uložiť výber ako zostavu“ zoznam z odpovede. Bez cenníka (Čitateľ, chyba) bez obnovy.
  const modulKod = zoServera.cennik?.modulKod ?? null
  const zostavyZoServera = useMemo<ZostavyVyberu | null>(
    () => (zoServera.zostavy && modulKod ? { zostavy: zoServera.zostavy, bezneVymery: zoServera.bezneVymery ?? ZIADNE_VYMERY } : null),
    [zoServera.zostavy, zoServera.bezneVymery, modulKod],
  )
  const nacitajZostavy = useCallback(async (): Promise<ZostavyVyberu | null> => {
    if (!modulKod) return null
    const o = await zostavyKonfiguratora(modulKod, { ibaAktivne: true })
    return o.ok ? { zostavy: o.zostavy, bezneVymery: o.bezneVymery } : null
  }, [modulKod])
  const [zostavyVyberu, nastavZostavyVyberu] = useObnovaPriNavrate(zostavyZoServera, nacitajZostavy)
  const zostavy = zostavyVyberu?.zostavy ?? ZIADNE_ZOSTAVY
  const bezneVymery = zostavyVyberu?.bezneVymery ?? zoServera.bezneVymery ?? ZIADNE_VYMERY
  const d = useMemo<DataVyberu>(() => (cennik === zoServera.cennik ? zoServera : { ...zoServera, cennik }), [zoServera, cennik])
  const cennikPodlaId = useMemo(
    () => new Map((d.cennik?.sekcie ?? []).flatMap((s) => s.polozky.map((p) => [p.id, p] as const))),
    [d.cennik],
  )
  const hodnota = useMemo<HodnotaVyberu>(
    () => ({
      ...d,
      zostavy,
      bezneVymery,
      nastavZostavy: (z) => nastavZostavyVyberu({ zostavy: z, bezneVymery }),
      cennikPodlaId,
      bezPravaCennika: bezPrava,
      nastavBezPravaCennika: () => setBezPrava(true),
    }),
    [d, zostavy, bezneVymery, nastavZostavyVyberu, cennikPodlaId, bezPrava],
  )
  return <Kontext value={hodnota}>{children}</Kontext>
}

/** Dáta výberu z cenníka; mimo poskytovateľa prázdne (bez cenníka). */
export function useDataVyberu(): HodnotaVyberu {
  const h = use(Kontext)
  return h ?? { ...PRAZDNE, zostavy: ZIADNE_ZOSTAVY, bezneVymery: ZIADNE_VYMERY, nastavZostavy: () => {}, cennikPodlaId: new Map(), bezPravaCennika: true, nastavBezPravaCennika: () => {} }
}
