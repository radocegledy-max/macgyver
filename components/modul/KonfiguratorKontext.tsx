'use client'

import { useSearchParams } from 'next/navigation'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { flushSync } from 'react-dom'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { jeObmedzenyPohyb } from '@/lib/anim/pohyb'
import { klucSekcie } from '@/lib/cennik'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { polozkySUpozornenim, predvoleneOtvoreneSekcie, type PoleUpozornenia } from '@/lib/konfigurator/modul'
import { dalsiaBezCeny as dalsiaZoZoznamu } from '@/lib/konfigurator/riadok'
import { adresaSkladania, indexKrokuSekcie, krokySkladania, krokZAdresy, pohladZAdresy, type Pohlad } from '@/lib/konfigurator/skladanie'
import { poziadajModul, prevezmiCakajucu, registrujModul, vratCakajucu, type ZiadostKonfiguratora } from '@/lib/konfigurator/skoky'
import type { KrokVyberu } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu, TRASY, type ModulKatalog } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { novaPolozka, pridajPolozku as operaciePridania, upravPolozku, zapisBunku } from '@/lib/operacie'
import type { PolozkaPalety } from '@/lib/paleta'
import type { MoznostiVykonania } from '@/lib/store'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useInterneUdaje } from '@/lib/interne-udaje'
import { useKlavesyHistorie } from './useKlavesyHistorie'
import { useDataVyberu } from './vyber/DataVyberu'

export type { Pohlad }

/** Tlačidlo, ktoré otvára detail položky (⋯ v Tabuľke, ceruzka „Upraviť“ v riadku skladania) – sem sa vráti focus po Esc. */
export const ATRIBUT_TLACIDLA_DETAILU = 'data-detail-tlacidlo'

/** kam po skoku na položku: pole riadku, `predmet` = názov novej položky, `vymery` = otvorený výber „z výmery“, null = nikam */
type Fokus = PoleUpozornenia | 'predmet' | 'vymery' | null

/** Ako sa zmena kroku alebo pohľadu zapíše do adresy: nový záznam histórie (Späť prehliadača) alebo nahradenie. */
type ZapisAdresy = 'push' | 'replace'

export type HodnotaKonfiguratora = {
  /** kód modulu (`stavba-praca`, `dvere` …) */
  kod: string
  /** číslo, názov a skupina modulu z katalógu (lib/moduly) */
  katalog: ModulKatalog
  /** úpravy sú povolené (nie iba na čítanie ani uzamknutá verzia) */
  upravy: boolean
  /** pohľad: Skladanie krok za krokom (predvolené) alebo Tabuľka – v adrese `?pohlad=tabulka` */
  pohlad: Pohlad
  /** kroky skladania = sekcie (aspoň jeden; `krokySkladania`) */
  kroky: readonly KrokVyberu[]
  /** index otvoreného kroku (od 0) – v adrese `?krok=<index + 1>` */
  index: number
  /** otvorený krok */
  aktivny: KrokVyberu
  /**
   * Prejde na krok alebo pohľad tohto konfigurátora bez načítania stránky (adresa sa zapíše ako nový záznam histórie,
   * `nahradit` = nahradí ho). Nový krok sa ukáže od začiatku a focus ide na nadpis obrazovky; `bezFokusu` = focus
   * ostane, kde je (záložka sekcie, na ktorú sa kliklo).
   */
  prejdi: (ciel: { index?: number; pohlad?: Pohlad }, moznosti?: { nahradit?: boolean; bezFokusu?: boolean }) => void
  /** id zostavy s otvoreným panelom (aj po návrate z Výmer zákazky); null = zatvorený */
  zostava: string | null
  nastavZostavu: (id: string | null) => void
  /** dialóg prirážky konfigurátora (interné údaje) – otvára ho aj asistent pri „prirážka pod minimom“ */
  prirazka: boolean
  nastavPrirazku: (otvorena: boolean) => void
  /** interné údaje (nákup, prirážka, zisk) – voľba prehliadača, predvolene vypnuté */
  interne: boolean
  nastavInterne: (zapnute: boolean) => void
  /** otvorené sekcie Tabuľky (id) */
  otvorene: ReadonlySet<string>
  /** prepne sekciu Tabuľky (vracia, či je otvorená) */
  prepniSekciu: (sekciaId: string) => boolean
  /** id položky s otvorenými Podrobnosťami (dialóg v skladaní / detail riadku v Tabuľke) */
  detail: string | null
  prepniDetail: (id: string) => boolean
  /** výmera zvýraznená čipom v Tabuľke – riadky naviazané na ňu (aj cez odvodenú) sú zvýraznené */
  aktivnaVymera: string | null
  nastavAktivnuVymeru: (kod: string | null) => void
  /** položky pridané v tejto relácii – Podrobnosti im ukážu pole Položka a MJ */
  nove: ReadonlySet<string>
  /** zápis bunky (`zapisBunku`, kľúče `q:`, `c:`, `s:`, `om:`, `fp:`, `lp:`, `rb:`, `vy:`, `do:`, `nt:`, `v:`, `mk:m`, `pl:`, `note:`, `pr:`, `mj:`) */
  zapis: (kluc: string, text: string, moznosti?: MoznostiVykonania) => void
  /** dávka operácií (jedno Vrátiť zmenu) */
  vykonaj: (operacie: readonly Operacia[], moznosti?: MoznostiVykonania) => void
  /** nová prázdna položka na konci sekcie (akcia palety, „Pridať položku“ v Tabuľke) */
  pridajPolozku: (sekciaId: string) => void
  /**
   * Skok na položku: otvorí jej krok (v Tabuľke sekciu), odroluje a zvýrazní riadok; `fokus` = aj focus do
   * Nákup / MJ (otvorí Podrobnosti); `nova` = položka pridaná inak (návrh asistenta) – Podrobnosti ukážu pole Položka
   */
  skocNaPolozku: (id: string, moznosti?: { fokus?: boolean; nova?: boolean }) => void
  /** ďalšia položka bez ceny – focus do Nákup / MJ */
  dalsiaBezCeny: (moznosti?: { odZaciatku?: boolean }) => void
  /** ďalšia položka s upozornením – bez ceny alebo bez množstva (kontrola na obrazovke Ponuka) */
  dalsiaSUpozornenim: (moznosti?: { odZaciatku?: boolean }) => void
  /** ďalšia položka bez množstva – focus do Množstva */
  dalsiaBezMnozstva: () => void
  /** koreň obsahu konfigurátora (riadky, dialógy) */
  korenRef: RefObject<HTMLDivElement | null>
  /**
   * Obsluha žiadostí zvonka, ktorú si nastaví obrazovka dynamického konfigurátora (`SkladanieDynamicke`): dostane
   * žiadosť prvá a vráti true, ak ju vybavila (výskyt, bez ceny, pôvodná položka v tabuľke) – inak ide obvyklou cestou.
   */
  obsluhaZiadostiRef: RefObject<((ziadost: ZiadostKonfiguratora) => boolean) | null>
}

const KontextKonfiguratora = createContext<HodnotaKonfiguratora | null>(null)

export function useKonfigurator(): HodnotaKonfiguratora {
  const h = use(KontextKonfiguratora)
  if (!h) throw new Error('Konfigurátor: komponent musí byť vnútri <KonfiguratorProvider>.')
  return h
}

/** Viditeľné pole s kľúčom `data-k` (pole množstva, bunka mriežky alebo pole Podrobností). */
function viditelnePole(koren: Element, kluc: string): HTMLElement | null {
  const polia = koren.querySelectorAll<HTMLElement>(`[data-k="${CSS.escape(kluc)}"]`)
  return [...polia].find((el) => el.offsetParent !== null) ?? null
}

/** Nadpis otvoreného kroku / tabuľky (focus po zmene kroku). */
export const SEL_NADPISU = '[data-rz="nadpis-kroku"]'

/**
 * Stav konfigurátora modulu `kod` (krok 3 Skladanie, Koncept 3 §4.4 – rovnaký pre všetkých 18 modulov): kroky
 * (sekcie) a otvorený krok v adrese (`?krok=<n>`; Späť / Vpred prehliadača fungujú, neplatný krok = prvý, `posledny`
 * = posledný – adresa sa potom opraví na číslo), pohľad Tabuľka (`?pohlad=tabulka`), interné údaje, Podrobnosti
 * položky, panel zostavy, skoky na položku zvonka (paleta, Ponuka, Výmery, asistent – `lib/konfigurator/skoky`)
 * a klávesy Vrátiť zmenu / Znova (Ctrl Z, Ctrl Shift Z – iba keď sa neupravuje pole).
 *
 * Zmena kroku nenačítava stránku: index je stav komponentu, do adresy sa zapíše cez `history.pushState` (Next.js
 * ju zosúladí s `useSearchParams`); zmena adresy zvonka (Späť prehliadača) sa prevezme. Stav patrí jednému modulu:
 * iný modul = nový obal (`key={kod}`). Musí byť vnútri `DataVyberuProvider` (kroky sú zo sekcií cenníka).
 */
export function KonfiguratorProvider({ kod, kroky: krokyZvonka, children }: { kod: string; kroky?: readonly KrokVyberu[]; children: ReactNode }) {
  const obchod = useObchod()
  const katalog = modulPodlaKodu(kod)
  if (!katalog) throw new Error(`Neznámy modul ${kod}.`)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const data = useDataVyberu()
  const sekcie = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.sekcie)
  // dynamický konfigurátor má kroky z definície (`kroky` zvonka), ostatné sekcie cenníka a zákazky
  const kroky = useMemo(
    () => (krokyZvonka && krokyZvonka.length > 0 ? krokyZvonka : krokySkladania(data.cennik?.sekcie ?? null, sekcie ?? [], katalog.nazov)),
    [krokyZvonka, data.cennik, sekcie, katalog.nazov],
  )

  // krok a pohľad z adresy; zmena adresy zvonka (Späť / Vpred prehliadača, odkaz) sa prevezme do stavu
  const parametre = useSearchParams()
  const krokVAdrese = parametre.get('krok')
  const pohladVAdrese = pohladZAdresy(parametre.get('pohlad'))
  const [videnaAdresa, setVidenaAdresa] = useState({ krok: krokVAdrese, pohlad: pohladVAdrese })
  // otvorený krok a pohľad; `zapis` = ako sa ich zmena zapíše do adresy (null = nahradiť, ak sa líši)
  const [stav, setStav] = useState<{ index: number; pohlad: Pohlad; zapis: ZapisAdresy | null }>(() => ({
    index: krokZAdresy(krokVAdrese, kroky.length),
    pohlad: pohladVAdrese,
    zapis: null,
  }))
  // počítadlo prevzatí adresy zvonka (Späť / Vpred prehliadača) – nový krok sa ukáže od začiatku
  const [prevzatia, setPrevzatia] = useState(0)
  if (videnaAdresa.krok !== krokVAdrese || videnaAdresa.pohlad !== pohladVAdrese) {
    // Tabuľka krok v adrese nemá – „Späť na skladanie“ sa vráti na krok, z ktorého prišla
    const novyIndex = pohladVAdrese === 'skladanie' ? krokZAdresy(krokVAdrese, kroky.length) : stav.index
    setVidenaAdresa({ krok: krokVAdrese, pohlad: pohladVAdrese })
    if (novyIndex !== stav.index || pohladVAdrese !== stav.pohlad) {
      setPrevzatia((n) => n + 1)
      setStav({ index: novyIndex, pohlad: pohladVAdrese, zapis: null })
    }
  }
  const pohlad = stav.pohlad
  // kroky sa môžu zmeniť (odstránená sekcia, obnovený cenník) – index ostane v rozsahu
  const index = Math.min(Math.max(stav.index, 0), kroky.length - 1)
  const aktivny = kroky[index] as KrokVyberu

  const [zostava, nastavZostavu] = useState<string | null>(null)
  const [prirazka, nastavPrirazku] = useState(false)
  const [interne, nastavInterne] = useInterneUdaje()
  // otvorené sekcie Tabuľky: s upozornením, inak prvá (R51)
  const [otvorene, setOtvorene] = useState<ReadonlySet<string>>(() => {
    const vm = obchod.stav().vysledok.moduly[kod]
    return vm ? predvoleneOtvoreneSekcie(vm) : new Set()
  })
  const [detail, setDetail] = useState<string | null>(null)
  const [aktivnaVymera, nastavAktivnuVymeru] = useState<string | null>(null)
  const [nove, setNove] = useState<ReadonlySet<string>>(() => new Set())
  const indexBezCeny = useRef(0)
  const indexUpozornenia = useRef(0)
  const indexBezMnozstva = useRef(0)
  const casovace = useRef(new Set<ReturnType<typeof setTimeout>>())
  const korenRef = useRef<HTMLDivElement>(null)
  const obsluhaZiadostiRef = useRef<((ziadost: ZiadostKonfiguratora) => boolean) | null>(null)

  // ---------------------------------------------------------------------------------------------- adresa
  // adresa podľa stavu: Skladanie `?krok=<n>` (prvý krok bez parametra), Tabuľka `?pohlad=tabulka`; krok mimo
  // rozsahu (zmenené kroky) a neplatná adresa sa nahradia
  const zapisKroku = index === stav.index ? stav.zapis : null
  useEffect(() => {
    const ciel = pohlad === 'tabulka' ? adresaSkladania(kod, { pohlad: 'tabulka' }) : adresaSkladania(kod, { krok: index })
    // iba na stránke tohto konfigurátora (pri prechode na iný modul adresa už patrí jemu)
    if (window.location.pathname !== TRASY.modul(kod) || `${window.location.pathname}${window.location.search}` === ciel) return
    if (zapisKroku === 'push') window.history.pushState(null, '', ciel)
    else window.history.replaceState(window.history.state, '', ciel)
  }, [kod, pohlad, index, zapisKroku])

  // Späť / Vpred prehliadača: iný krok sa ukáže od začiatku
  useEffect(() => {
    if (prevzatia > 0) window.scrollTo({ top: 0, behavior: 'auto' })
  }, [prevzatia])

  const prejdi = useCallback(
    (ciel: { index?: number; pohlad?: Pohlad }, { nahradit = false, bezFokusu = false }: { nahradit?: boolean; bezFokusu?: boolean } = {}) => {
      flushSync(() => {
        setStav((s) => {
          const i = ciel.index ?? s.index
          const p = ciel.pohlad ?? s.pohlad
          return i === s.index && p === s.pohlad ? s : { index: i, pohlad: p, zapis: nahradit ? 'replace' : 'push' }
        })
        setDetail(null)
      })
      // nový krok od začiatku, focus na nadpis obrazovky (čítačka ho prečíta aj s názvom sekcie)
      window.scrollTo({ top: 0, behavior: 'auto' })
      if (!bezFokusu) document.querySelector<HTMLElement>(SEL_NADPISU)?.focus({ preventScroll: true })
    },
    [],
  )

  // ---------------------------------------------------------------------------------------------- zmeny dát
  useEffect(() => {
    const zoznam = casovace.current
    return () => {
      for (const t of zoznam) clearTimeout(t)
      zoznam.clear()
    }
  }, [])

  const neskor = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      casovace.current.delete(t)
      fn()
    }, ms)
    casovace.current.add(t)
  }, [])

  const vykonaj = useCallback(
    (operacie: readonly Operacia[], moznosti?: MoznostiVykonania) => {
      if (operacie.length > 0) obchod.vykonaj(operacie, moznosti)
    },
    [obchod],
  )

  const zapis = useCallback(
    (kluc: string, text: string, moznosti?: MoznostiVykonania) => {
      const r = obchod.stav().rozpocet
      const i = kluc.indexOf(':')
      const typ = kluc.slice(0, i)
      const id = kluc.slice(i + 1)
      // názov a MJ novej položky
      if (typ === 'pr') return vykonaj(upravPolozku(r, kod, id, { predmet: text.trim().slice(0, 500) }), moznosti)
      if (typ === 'mj') return vykonaj(upravPolozku(r, kod, id, { mj: text.trim().replace('m²', 'm2').slice(0, 20) }), moznosti)
      vykonaj(zapisBunku(r, kod, kluc, text), moznosti)
    },
    [obchod, kod, vykonaj],
  )

  // ---------------------------------------------------------------------------------------------- skoky
  /**
   * Zvýraznenie riadku po skoku: obrys 2 px akcentom vo vnútri riadku (box tabuľky ho neoreže) na 1 100 ms (bez
   * „pulznutia“ – Vzhľad B §2).
   */
  const blikni = useCallback(
    (prvok: HTMLElement) => {
      prvok.style.outline = '2px solid var(--color-accent)'
      prvok.style.outlineOffset = '-2px'
      neskor(() => {
        prvok.style.outline = ''
        prvok.style.outlineOffset = ''
      }, 1100)
    },
    [neskor],
  )

  const skoc = useCallback(
    (id: string, fokus: Fokus, { nahradit = false }: { nahradit?: boolean } = {}) => {
      const modul = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
      const polozka = modul?.polozky.find((p) => p.id === id)
      if (!polozka) return
      const krokPolozky = indexKrokuSekcie(kroky, polozka.sekciaId)
      flushSync(() => {
        // sekcia položky je otvorená aj v Tabuľke (aj keď sa do nej príde až neskôr); v Skladaní sa otvorí jej krok
        setOtvorene((o) => (o.has(polozka.sekciaId) ? o : new Set([...o, polozka.sekciaId])))
        if (pohlad === 'skladanie' && krokPolozky >= 0 && krokPolozky !== index) setStav((st) => ({ ...st, index: krokPolozky, zapis: nahradit ? 'replace' : 'push' }))
        setDetail((d) => (d === id ? d : null))
      })
      const koren = korenRef.current
      const riadok = koren?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)
      if (!koren || !riadok) return
      // zvýrazní sa celý riadok položky (v skladaní `rowgroup` tabuľky položiek, v Tabuľke riadok mriežky)
      const ciel = riadok
      try {
        ciel.scrollIntoView({ block: 'center', behavior: jeObmedzenyPohyb() ? 'auto' : 'smooth' })
      } catch {
        ciel.scrollIntoView()
      }
      blikni(ciel)
      if (fokus === null) return
      if (fokus === 'vymery') {
        // návrat z Výmer zákazky: výber „z výmery“ pod riadkom otvorený, focus na prvej výmere (inak na štítku)
        const tlacidlo = riadok.querySelector<HTMLElement>('[data-rz="z-vymery"]')
        if (tlacidlo && tlacidlo.getAttribute('aria-expanded') !== 'true') flushSync(() => tlacidlo.click())
        ;(riadok.querySelector<HTMLElement>('[data-rz="vymery-polozky"] button') ?? tlacidlo)?.focus({ preventScroll: true })
        return
      }
      const kluc = fokus === 'nakup' ? `c:${id}` : fokus === 'mnozstvo' ? `q:${id}` : `pr:${id}`
      let pole = viditelnePole(koren, kluc)
      // Nákup / MJ a názov sú v Podrobnostiach (v skladaní dialóg, v Tabuľke pod 1 024 px detail riadku)
      if (!pole && fokus !== 'mnozstvo') {
        flushSync(() => setDetail(id))
        pole = viditelnePole(koren, kluc)
      }
      pole?.focus({ preventScroll: true })
    },
    [obchod, kod, kroky, pohlad, index, blikni],
  )

  const skocNaPolozku = useCallback(
    (id: string, { fokus = false, nova = false }: { fokus?: boolean; nova?: boolean } = {}) => {
      if (nova) flushSync(() => setNove((n) => (n.has(id) ? n : new Set([...n, id]))))
      skoc(id, fokus ? 'nakup' : null)
    },
    [skoc],
  )

  const dalsiaBezCeny = useCallback(
    ({ odZaciatku = false }: { odZaciatku?: boolean } = {}) => {
      const vm = obchod.stav().vysledok.moduly[kod]
      const ids = vm ? vm.poradiePoloziek.filter((id) => vm.polozky[id]?.bezCeny) : []
      const dalsia = dalsiaZoZoznamu(ids, odZaciatku ? 0 : indexBezCeny.current)
      if (!dalsia) return
      indexBezCeny.current = dalsia.dalsiIndex
      skoc(dalsia.id, 'nakup')
    },
    [obchod, kod, skoc],
  )

  const dalsiaSUpozornenim = useCallback(
    ({ odZaciatku = false }: { odZaciatku?: boolean } = {}) => {
      const vm = obchod.stav().vysledok.moduly[kod]
      const zoznam = vm ? polozkySUpozornenim(vm) : []
      const dalsia = dalsiaZoZoznamu(
        zoznam.map((x) => x.id),
        odZaciatku ? 0 : indexUpozornenia.current,
      )
      if (!dalsia) return
      indexUpozornenia.current = dalsia.dalsiIndex
      skoc(dalsia.id, zoznam.find((x) => x.id === dalsia.id)?.pole ?? 'nakup')
    },
    [obchod, kod, skoc],
  )

  const dalsiaBezMnozstva = useCallback(() => {
    const vm = obchod.stav().vysledok.moduly[kod]
    const ids = vm ? vm.poradiePoloziek.filter((id) => vm.polozky[id]?.bezMnozstva) : []
    const dalsia = dalsiaZoZoznamu(ids, indexBezMnozstva.current)
    if (!dalsia) return
    indexBezMnozstva.current = dalsia.dalsiIndex
    skoc(dalsia.id, 'mnozstvo')
  }, [obchod, kod, skoc])

  const pridajPolozku = useCallback(
    (sekciaId: string) => {
      const id = globalThis.crypto.randomUUID()
      const v = obchod.vykonaj(operaciePridania(kod, sekciaId, novaPolozka(id)))
      if (!v.ok) return
      flushSync(() => setNove((n) => new Set([...n, id])))
      skoc(id, 'predmet')
    },
    [obchod, kod, skoc],
  )

  const prepniSekciu = useCallback(
    (sekciaId: string) => {
      const otvorit = !otvorene.has(sekciaId)
      setOtvorene((o) => {
        const n = new Set(o)
        if (otvorit) n.add(sekciaId)
        else n.delete(sekciaId)
        return n
      })
      return otvorit
    },
    [otvorene],
  )

  const prepniDetail = useCallback(
    (id: string) => {
      const otvorit = detail !== id
      setDetail(otvorit ? id : null)
      return otvorit
    },
    [detail],
  )

  // Esc zavrie detail riadku v Tabuľke (v skladaní sú Podrobnosti dialóg s vlastným Esc); ak bol focus v detaile,
  // vráti sa na ⋯ riadku – inak by zanikol s detailom a ostal na <body>
  useEsc(detail !== null && pohlad === 'tabulka', PRIORITA_ESC.detail, () => {
    const riadok = detail === null ? null : korenRef.current?.querySelector(`[data-row="${CSS.escape(detail)}"]`)
    const vDetaile = riadok?.querySelector('[data-detail]')?.contains(document.activeElement) ?? false
    flushSync(() => setDetail(null))
    if (vDetaile) riadok?.querySelector<HTMLElement>(`[${ATRIBUT_TLACIDLA_DETAILU}]`)?.focus()
  })

  // Ctrl/Cmd + Z = Vrátiť zmenu, Ctrl/Cmd + Shift + Z = Znova (R24) – iba keď sa neupravuje pole
  useKlavesyHistorie()

  // žiadosti zvonka (paleta, Ponuka, Výmery, asistent); čakajúca sa vykoná chvíľu po otvorení konfigurátora
  // `poOtvoreni` = žiadosť čakala na otvorenie konfigurátora (prišla z inej obrazovky) – krok nahradí adresu, aby Späť
  // prehliadača viedlo tam, odkiaľ prišla
  const spracuj = useEffectEvent((z: ZiadostKonfiguratora, poOtvoreni = false) => {
    if (obsluhaZiadostiRef.current?.(z)) return
    if (z.druh === 'vyskyt' && pohlad === 'tabulka') {
      // „Upraviť v konfigurátore“ z tabuľky: späť na skladanie, potom žiadosť vybaví obrazovka dynamického konfigurátora
      flushSync(() => setStav((st) => ({ ...st, pohlad: 'skladanie', zapis: poOtvoreni ? 'replace' : 'push' })))
      obsluhaZiadostiRef.current?.(z)
      return
    }
    if (z.druh === 'polozka') skoc(z.id, z.fokus ? 'nakup' : z.vymery ? 'vymery' : null, { nahradit: poOtvoreni })
    else if (z.druh === 'zostava') {
      // návrat z Výmer zákazky: panel zostavy znova otvorený v Skladaní, na prvom kroku s položkou zostavy
      const zostava = data.zostavy.find((x) => x.id === z.id)
      const kluce = new Set(zostava?.polozky.flatMap((p) => { const c = data.cennikPodlaId.get(p.katalogPolozkaId); return c ? [klucSekcie(c.sekcia)] : [] }))
      const krokZostavy = kroky.findIndex((k) => k.klucCennika !== null && kluce.has(k.klucCennika))
      setStav((st) => {
        const i = krokZostavy >= 0 ? krokZostavy : st.index
        return i === st.index && st.pohlad === 'skladanie' ? st : { index: i, pohlad: 'skladanie', zapis: poOtvoreni ? 'replace' : 'push' }
      })
      nastavZostavu(z.id)
    } else if (z.druh === 'pridat') pridajPolozku(z.sekciaId)
    else if (z.druh === 'upozornenie') dalsiaSUpozornenim({ odZaciatku: z.odZaciatku })
    else if (z.druh === 'bezCeny') dalsiaBezCeny({ odZaciatku: z.odZaciatku })
    // `vyskyt` (dynamický konfigurátor) obsluhuje jeho obrazovka (`obsluhaZiadostiRef`) – tabuľkové skladanie ho ignoruje
  })
  useEffect(() => {
    const odhlas = registrujModul(kod, (z) => spracuj(z))
    const cakajuca = prevezmiCakajucu(kod)
    if (!cakajuca) return odhlas
    let vykonana = false
    const t = setTimeout(
      () => {
        vykonana = true
        spracuj(cakajuca, true)
      },
      jeObmedzenyPohyb() ? 30 : 120,
    )
    return () => {
      clearTimeout(t)
      odhlas()
      // odpojenie pred vykonaním (StrictMode, rýchle zatvorenie): žiadosť znova čaká na ďalšie otvorenie
      if (!vykonana) vratCakajucu(kod, cakajuca)
    }
  }, [kod])

  // akcie konfigurátora v palete Ctrl K (idú cez žiadosti – vykonajú sa až po výbere, nie počas vykreslenia)
  const pocetBezCeny = useVysledok((v) => v.moduly[kod]?.bezCeny ?? 0)
  const akcie = useMemo<PolozkaPalety[]>(() => {
    const druh = `Akcia · ${katalog.nazov}`
    const skupina = katalog.skupina
    const out: PolozkaPalety[] = []
    if (pocetBezCeny > 0) {
      const ziadost = { druh: 'bezCeny', odZaciatku: false } as const
      out.push({ id: 'akcia-bez-ceny', tag: '!', nazov: 'Ďalšia položka bez ceny', druh, skupina, odZnakov: 1, ciel: { akcia: () => poziadajModul(kod, ziadost) } })
    }
    out.push(
      pohlad === 'tabulka'
        ? { id: 'akcia-pohlad-skladanie', tag: '⇄', nazov: 'Späť na skladanie', druh, skupina, odZnakov: 1, ciel: { akcia: () => prejdi({ pohlad: 'skladanie' }) } }
        : { id: 'akcia-pohlad-tabulka', tag: '⇄', nazov: 'Upraviť v tabuľke', druh, skupina, odZnakov: 1, ciel: { akcia: () => prejdi({ pohlad: 'tabulka' }) } },
    )
    if (upravy) {
      for (const s of [...(sekcie ?? [])].sort((a, b) => a.poradie - b.poradie)) {
        out.push({
          id: `akcia-pridat-${s.id}`,
          tag: '+',
          nazov: `Pridať položku – ${s.nazov}`,
          druh,
          skupina,
          odZnakov: 1,
          ciel: { akcia: () => poziadajModul(kod, { druh: 'pridat', sekciaId: s.id }) },
        })
      }
    }
    return out
  }, [kod, katalog, pocetBezCeny, pohlad, upravy, sekcie, prejdi])
  usePolozkyPalety(akcie)

  const hodnota = useMemo<HodnotaKonfiguratora>(
    () => ({
      kod,
      katalog,
      upravy,
      pohlad,
      kroky,
      index,
      aktivny,
      prejdi,
      zostava,
      nastavZostavu,
      prirazka,
      nastavPrirazku,
      interne,
      nastavInterne,
      otvorene,
      prepniSekciu,
      detail,
      prepniDetail,
      aktivnaVymera,
      nastavAktivnuVymeru,
      nove,
      zapis,
      vykonaj,
      pridajPolozku,
      skocNaPolozku,
      dalsiaBezCeny,
      dalsiaSUpozornenim,
      dalsiaBezMnozstva,
      korenRef,
      obsluhaZiadostiRef,
    }),
    [
      kod,
      katalog,
      upravy,
      pohlad,
      kroky,
      index,
      aktivny,
      prejdi,
      zostava,
      prirazka,
      interne,
      nastavInterne,
      otvorene,
      prepniSekciu,
      detail,
      prepniDetail,
      aktivnaVymera,
      nove,
      zapis,
      vykonaj,
      pridajPolozku,
      skocNaPolozku,
      dalsiaBezCeny,
      dalsiaSUpozornenim,
      dalsiaBezMnozstva,
    ],
  )
  return <KontextKonfiguratora value={hodnota}>{children}</KontextKonfiguratora>
}
