'use client'

import { animate, utils } from 'animejs'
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
import { useAnime } from '@/lib/anim/useAnime'
import { jeObmedzenyPohyb } from '@/lib/anim/pohyb'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { polozkySUpozornenim, predvoleneOtvoreneSekcie, type PoleUpozornenia } from '@/lib/konfigurator/modul'
import { dalsiaBezCeny as dalsiaZoZoznamu } from '@/lib/konfigurator/riadok'
import { poziadajModul, prevezmiCakajucu, registrujModul, vratCakajucu, type ZiadostKonfiguratora } from '@/lib/konfigurator/skoky'
import { adresaPohladu, type Pohlad, type VybranyKrok } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu, type ModulKatalog } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { novaPolozka, pridajPolozku as operaciePridania, upravPolozku, zapisBunku } from '@/lib/operacie'
import type { PolozkaPalety } from '@/lib/paleta'
import type { MoznostiVykonania } from '@/lib/store'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useKlavesyHistorie } from './useKlavesyHistorie'

export type Zobrazenie = 'interne' | 'klient'
export type { Pohlad }

/** Tlačidlo, ktoré otvára a zatvára detail položky (⋯ v Tabuľke, „Podrobnosti“ v Konfigurátore) – sem sa vráti focus po Esc. */
export const ATRIBUT_TLACIDLA_DETAILU = 'data-detail-tlacidlo'

/** Kam dať focus po skoku na riadok: Množstvo, Nákup / MJ („Doplniť cenu“) alebo názov novej položky. */
/** kam po skoku na položku: pole riadku, `vymery` = otvorený výber „z výmery“ (prvá výmera), null = nikam */
type Fokus = PoleUpozornenia | 'predmet' | 'vymery' | null

export type HodnotaKonfiguratora = {
  /** kód modulu (`stavba-praca`, `dvere` …) */
  kod: string
  /** číslo, názov a skupina modulu z katalógu (lib/moduly) */
  katalog: ModulKatalog
  /** úpravy sú povolené (nie iba na čítanie ani uzamknutá verzia) */
  upravy: boolean
  /** pohľad modulu: Konfigurátor (predvolený, výber z cenníka), Tabuľka (mriežka), Pre klienta (náhľad) – aj v adrese `?pohlad=` */
  pohlad: Pohlad
  /** prepne pohľad a zapíše ho do adresy (bez načítania stránky); Pre klienta zatvorí detail */
  nastavPohlad: (p: Pohlad) => void
  /** Interné (Konfigurátor aj Tabuľka) / Pre klienta – pre asistenta a staršie časti */
  zobrazenie: Zobrazenie
  /** Interné / Pre klienta; Pre klienta zatvorí detail (Main:1845). Interné z Pre klienta = Konfigurátor, inak sa pohľad nemení. */
  nastavZobrazenie: (z: Zobrazenie) => void
  /** krok (sekcia) otvorený v Konfigurátore; null = prvý */
  krok: VybranyKrok | null
  nastavKrok: (k: VybranyKrok | null) => void
  /** hľadanie v cenníku modulu (Konfigurátor) – skok na položku ho vymaže, aby bola položka vidieť */
  dotaz: string
  nastavDotaz: (d: string) => void
  /** id zostavy s otvoreným panelom v Konfigurátore (aj po návrate z Výmer zákazky); null = zatvorený */
  zostava: string | null
  nastavZostavu: (id: string | null) => void
  /** otvorené sekcie (id) */
  otvorene: ReadonlySet<string>
  /** prepne sekciu; pri otvorení klikom sa rozbalí animáciou (vracia, či je otvorená) */
  prepniSekciu: (sekciaId: string) => boolean
  /** id položky s otvoreným detailom */
  detail: string | null
  prepniDetail: (id: string) => boolean
  /** výmera zvýraznená čipom (hover / focus) – riadky naviazané na ňu (aj cez odvodenú) sú zvýraznené */
  aktivnaVymera: string | null
  nastavAktivnuVymeru: (kod: string | null) => void
  /** položky pridané v tejto relácii – detail im ukáže pole Položka a MJ */
  nove: ReadonlySet<string>
  /** zápis bunky (`zapisBunku`, kľúče `q:`, `c:`, `s:`, `om:`, `fp:`, `lp:`, `rb:`, `vy:`, `do:`, `nt:`, `v:`, `mk:m`, `pl:`, `note:`, `pr:`, `mj:`) */
  zapis: (kluc: string, text: string, moznosti?: MoznostiVykonania) => void
  /** dávka operácií (jedno Späť) */
  vykonaj: (operacie: readonly Operacia[], moznosti?: MoznostiVykonania) => void
  /** „Pridať položku“ na konci sekcie (R23) */
  pridajPolozku: (sekciaId: string) => void
  /**
   * skok na riadok (`jumpTo` / `fillPrice`); `nova` = položka pridaná inak než „Pridať položku“ v sekcii (prijatý návrh
   * asistenta) – detail jej ukáže pole Položka a MJ
   */
  skocNaPolozku: (id: string, moznosti?: { fokus?: boolean; nova?: boolean }) => void
  /** ďalšia položka bez ceny (`nextMiss`) – focus do Nákup / MJ */
  dalsiaBezCeny: (moznosti?: { odZaciatku?: boolean }) => void
  /**
   * ďalšia položka s upozornením – bez ceny alebo bez množstva (štítok stavu v hlavičke, kontrola na obrazovke Ponuka, R52);
   * focus do Množstva, ak chýba, inak do Nákup / MJ
   */
  dalsiaSUpozornenim: (moznosti?: { odZaciatku?: boolean }) => void
  /** ďalšia položka bez množstva – focus do Množstva */
  dalsiaBezMnozstva: () => void
  /** rozbalenie sekcie / detailu (opacity 0 → 1, y −8 → 0, 220 ms) */
  animujRozbalenie: (prvok: Element) => void
  /** koreň obsahu konfigurátora (mriežka, riadky) */
  korenRef: RefObject<HTMLDivElement | null>
}

const KontextKonfiguratora = createContext<HodnotaKonfiguratora | null>(null)

export function useKonfigurator(): HodnotaKonfiguratora {
  const h = use(KontextKonfiguratora)
  if (!h) throw new Error('Konfigurátor: komponent musí byť vnútri <KonfiguratorProvider>.')
  return h
}

/** Viditeľné pole s kľúčom `data-k` (bunka mriežky alebo pole detailu). */
function viditelnePole(koren: Element, kluc: string): HTMLElement | null {
  const polia = koren.querySelectorAll<HTMLElement>(`[data-k="${CSS.escape(kluc)}"]`)
  return [...polia].find((el) => el.offsetParent !== null) ?? null
}

/**
 * Stav konfigurátora modulu `kod` (R49 – rovnaký pre všetkých 18 modulov) pre obsah pod hlavičkou aj pre prvky mimo
 * neho (hlavička modulu, plávajúci asistent): zobrazenie Interné / Pre klienta, otvorené sekcie a detail, čip výmery,
 * skoky na riadok a klávesové skratky (Ctrl/Cmd + Z Späť, Ctrl/Cmd + Shift + Z Znova – iba keď sa neupravuje pole;
 * Esc zavrie detail).
 *
 * Obal patrí okolo celého prekrytia (`Prekrytie`), aby stav videla aj hlavička a slot `plavajuce`. Stav patrí jednému
 * modulu: iný modul = nový obal (`key={kod}` v `KonfiguratorModulu`), nič z neho nepretečie.
 */
export function KonfiguratorProvider({ kod, pohlad: pociatocnyPohlad = 'konfigurator', children }: { kod: string; pohlad?: Pohlad; children: ReactNode }) {
  const obchod = useObchod()
  const katalog = modulPodlaKodu(kod)
  if (!katalog) throw new Error(`Neznámy modul ${kod}.`)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')

  const [pohlad, setPohlad] = useState<Pohlad>(pociatocnyPohlad)
  const zobrazenie: Zobrazenie = pohlad === 'klient' ? 'klient' : 'interne'
  // posledný interný pohľad (Konfigurátor / Tabuľka) – skok alebo „Interné“ z Pre klienta sa vráti doň
  const [poslednyInterny, setPoslednyInterny] = useState<Exclude<Pohlad, 'klient'>>(pociatocnyPohlad === 'tabulka' ? 'tabulka' : 'konfigurator')
  const [krok, nastavKrok] = useState<VybranyKrok | null>(null)
  const [dotaz, nastavDotaz] = useState('')
  const [zostava, nastavZostavu] = useState<string | null>(null)
  // adresa so `?pohlad=` (odkaz, Späť v prehliadači na inú stránku) – iný pohľad v adrese (Link na ten istý modul) prepne
  const [predoslyPociatocny, setPredoslyPociatocny] = useState(pociatocnyPohlad)
  if (predoslyPociatocny !== pociatocnyPohlad) {
    setPredoslyPociatocny(pociatocnyPohlad)
    setPohlad(pociatocnyPohlad)
  }
  // predvolene otvorené sekcie s upozornením (Handoff:188), inak prvá sekcia (R51)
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

  // koreň obsahu a jeho animácie (rozbalenie, zvýraznenie riadku); nábeh `[data-rise]` pri otvorení robí rám
  // (zdieľaný prechod z dlaždice, lib/anim/useSharedTransition)
  const { ref: korenRef, spusti } = useAnime<HTMLDivElement>(() => {}, [])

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
      // názov a MJ novej položky (dizajn ich v detaile nemá – R23)
      if (typ === 'pr') return vykonaj(upravPolozku(r, kod, id, { predmet: text.trim().slice(0, 500) }), moznosti)
      if (typ === 'mj') return vykonaj(upravPolozku(r, kod, id, { mj: text.trim().replace('m²', 'm2').slice(0, 20) }), moznosti)
      vykonaj(zapisBunku(r, kod, kluc, text), moznosti)
    },
    [obchod, kod, vykonaj],
  )

  const animujRozbalenie = useCallback(
    (prvok: Element) => {
      spusti(() => {
        animate(prvok, {
          opacity: [0, 1],
          y: [-8, 0],
          duration: 220,
          ease: 'outCubic',
          onComplete: (a) => utils.cleanInlineStyles(a),
        })
      })
    },
    [spusti],
  )

  /** Zvýraznenie riadku (Main:1652–1658): obrys 3 px farbou skupiny na 1 100 ms a mierne „pulznutie“. */
  const blikni = useCallback(
    (riadok: HTMLElement) => {
      riadok.style.outline = '3px solid var(--g)'
      riadok.style.outlineOffset = '-3px'
      neskor(() => {
        riadok.style.outline = ''
        riadok.style.outlineOffset = ''
      }, 1100)
      spusti(() => {
        animate(riadok, { scale: [1, 1.012, 1], duration: 300, ease: 'outCubic', onComplete: (a) => utils.cleanInlineStyles(a) })
      })
    },
    [neskor, spusti],
  )

  const skoc = useCallback(
    (id: string, fokus: Fokus) => {
      const modul = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
      const polozka = modul?.polozky.find((p) => p.id === id)
      if (!polozka) return
      flushSync(() => {
        // Pre klienta → posledný interný pohľad (Konfigurátor, alebo Tabuľka, ak bola otvorená); v Konfigurátore sa
        // otvorí krok položky bez hľadania
        setPohlad((p) => (p === 'klient' ? poslednyInterny : p))
        setOtvorene((o) => (o.has(polozka.sekciaId) ? o : new Set([...o, polozka.sekciaId])))
        nastavKrok({ sekciaId: polozka.sekciaId })
        nastavDotaz('')
      })
      const koren = korenRef.current
      const riadok = koren?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)
      if (!koren || !riadok) return
      try {
        riadok.scrollIntoView({ block: 'center', behavior: jeObmedzenyPohyb() ? 'auto' : 'smooth' })
      } catch {
        riadok.scrollIntoView()
      }
      blikni(riadok)
      if (fokus === null) return
      if (fokus === 'vymery') {
        // návrat z Výmer zákazky: výber „z výmery“ otvorený, focus na prvej výmere (inak na tlačidle)
        const tlacidlo = riadok.querySelector<HTMLElement>('[data-rz="z-vymery"]')
        if (tlacidlo && tlacidlo.getAttribute('aria-expanded') !== 'true') flushSync(() => tlacidlo.click())
        ;(riadok.querySelector<HTMLElement>('[data-rz="vymery-polozky"] button') ?? tlacidlo)?.focus({ preventScroll: true })
        return
      }
      const kluc = fokus === 'nakup' ? `c:${id}` : fokus === 'mnozstvo' ? `q:${id}` : `pr:${id}`
      let pole = viditelnePole(koren, kluc)
      // pod 1 280 px je Nákup / MJ iba v detaile riadku (Main:1666–1667)
      if (!pole && fokus !== 'mnozstvo') {
        flushSync(() => setDetail(id))
        pole = viditelnePole(koren, kluc)
      }
      pole?.focus({ preventScroll: true })
    },
    [obchod, kod, korenRef, blikni, poslednyInterny],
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
      flushSync(() => {
        setNove((n) => new Set([...n, id]))
        setDetail(id)
      })
      skoc(id, 'predmet')
    },
    [obchod, kod, skoc],
  )

  const nastavPohlad = useCallback((p: Pohlad) => {
    setPohlad(p)
    if (p !== 'klient') setPoslednyInterny(p)
    if (p === 'klient') setDetail(null)
    // adresa bez načítania stránky (Next.js zosúladí useSearchParams); Konfigurátor = bez parametra
    try {
      const url = new URL(window.location.href)
      const nova = `${url.pathname}${adresaPohladu(url.search, p)}${url.hash}`
      if (nova !== `${url.pathname}${url.search}${url.hash}`) window.history.replaceState(window.history.state, '', nova)
    } catch {
      // bez adresy (testy bez okna) – pohľad sa prepne aj tak
    }
  }, [])

  const nastavZobrazenie = useCallback(
    (z: Zobrazenie) => {
      if (z === 'klient') nastavPohlad('klient')
      else if (pohlad === 'klient') nastavPohlad(poslednyInterny)
    },
    [pohlad, poslednyInterny, nastavPohlad],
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

  // Esc zavrie detail (poradie §5.9: paleta → bunka → asistent → detail → modul); ak bol focus v detaile (pole, výber,
  // tlačidlo), vráti sa na ⋯ riadku – inak by zanikol s detailom a ostal na <body>
  useEsc(detail !== null, PRIORITA_ESC.detail, () => {
    const riadok = detail === null ? null : korenRef.current?.querySelector(`[data-row="${CSS.escape(detail)}"]`)
    const vDetaile = riadok?.querySelector('[data-detail]')?.contains(document.activeElement) ?? false
    flushSync(() => setDetail(null))
    if (vDetaile) riadok?.querySelector<HTMLElement>(`[${ATRIBUT_TLACIDLA_DETAILU}]`)?.focus()
  })

  // Ctrl/Cmd + Z = Späť, Ctrl/Cmd + Shift + Z = Znova (R24) – iba keď sa neupravuje pole (inak natívne späť v poli)
  useKlavesyHistorie()

  // žiadosti zvonka (paleta, Ponuka, Výmery, asistent); čakajúca sa vykoná po prechode dlaždice (jumpTo, 520 ms)
  const spracuj = useEffectEvent((z: ZiadostKonfiguratora) => {
    if (z.druh === 'polozka') skoc(z.id, z.fokus ? 'nakup' : z.vymery ? 'vymery' : null)
    else if (z.druh === 'zostava') {
      // návrat z Výmer zákazky: panel zostavy znova otvorený (v Konfigurátore)
      setPohlad('konfigurator')
      setPoslednyInterny('konfigurator')
      nastavZostavu(z.id)
    } else if (z.druh === 'pridat') pridajPolozku(z.sekciaId)
    else if (z.druh === 'upozornenie') dalsiaSUpozornenim({ odZaciatku: z.odZaciatku })
    else dalsiaBezCeny({ odZaciatku: z.odZaciatku })
  })
  useEffect(() => {
    const odhlas = registrujModul(kod, (z) => spracuj(z))
    const cakajuca = prevezmiCakajucu(kod)
    if (!cakajuca) return odhlas
    let vykonana = false
    const t = setTimeout(
      () => {
        vykonana = true
        spracuj(cakajuca)
      },
      jeObmedzenyPohyb() ? 30 : 520,
    )
    return () => {
      clearTimeout(t)
      odhlas()
      // odpojenie pred vykonaním (StrictMode, rýchle zatvorenie): žiadosť znova čaká na ďalšie otvorenie
      if (!vykonana) vratCakajucu(kod, cakajuca)
    }
  }, [kod])

  // akcie modulu v palete Ctrl K (idú cez žiadosti – vykonajú sa až po výbere, nie počas vykreslenia)
  const sekcie = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.sekcie)
  const pocetBezCeny = useVysledok((v) => v.moduly[kod]?.bezCeny ?? 0)
  const akcie = useMemo<PolozkaPalety[]>(() => {
    const druh = `Akcia · ${katalog.nazov}`
    const skupina = katalog.skupina
    const out: PolozkaPalety[] = []
    if (pocetBezCeny > 0) {
      const ziadost = { druh: 'bezCeny', odZaciatku: false } as const
      out.push({ id: 'akcia-bez-ceny', tag: '!', nazov: 'Ďalšia položka bez ceny', druh, skupina, odZnakov: 1, ciel: { akcia: () => poziadajModul(kod, ziadost) } })
    }
    for (const [p, nazov] of [
      ['konfigurator', 'Pohľad Konfigurátor'],
      ['tabulka', 'Pohľad Tabuľka'],
      ['klient', 'Zobrazenie pre klienta'],
    ] as const) {
      if (p !== pohlad) out.push({ id: `akcia-pohlad-${p}`, tag: '⇄', nazov, druh, skupina, odZnakov: 1, ciel: { akcia: () => nastavPohlad(p) } })
    }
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
  }, [kod, katalog, pocetBezCeny, pohlad, upravy, sekcie, nastavPohlad])
  usePolozkyPalety(akcie)

  const hodnota = useMemo<HodnotaKonfiguratora>(
    () => ({
      kod,
      katalog,
      upravy,
      pohlad,
      nastavPohlad,
      zobrazenie,
      nastavZobrazenie,
      krok,
      nastavKrok,
      dotaz,
      nastavDotaz,
      zostava,
      nastavZostavu,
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
      animujRozbalenie,
      korenRef,
    }),
    [
      kod,
      katalog,
      upravy,
      pohlad,
      nastavPohlad,
      zobrazenie,
      nastavZobrazenie,
      krok,
      dotaz,
      zostava,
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
      animujRozbalenie,
      korenRef,
    ],
  )
  return <KontextKonfiguratora value={hodnota}>{children}</KontextKonfiguratora>
}
