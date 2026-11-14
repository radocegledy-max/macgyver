'use client'

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { useRouter } from 'next/navigation'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { useKonfigurator } from '@/components/modul/KonfiguratorKontext'
import { useSkokNaCiel } from '@/components/modul/useSkokNaCiel'
import type { OdpovedKontrolyAsistenta } from '@/app/api/ai/asistent/route'
import { HLASKY } from '@/lib/ai/hlasky'
import { citajStreamAi } from '@/lib/ai/stream-klient'
import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { UKAZKOVY_PRIKAZ_STAVBY, ukazkovyPrikaz } from '@/lib/ai/ukazka'
import type { CenaMimoRozsahu, ChybaAi, NavrhAi, StavAi, VysledokNavrhovCien, VysledokPrikazu } from '@/lib/ai/typy'
import { odoberajPamat, pamatAsistenta, zmenPamat } from '@/lib/asistent/pamat'
import {
  naOverenie,
  navrhCenyPolozky,
  pocetNaTlacidle,
  polozkyNaNavrhCien,
  prikazReducer,
  riadkySuvislosti,
  zoznamNavrhovCien,
  zoznamUpozorneni,
  type CielUpozornenia,
  type PolozkaUpozornenia,
  type RiadokNavrhuCeny,
  type RiadokSuvislosti,
  type StavPrikazu,
} from '@/lib/asistent/pohlad'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import type { PolozkaPalety } from '@/lib/paleta'
import { TRASY } from '@/lib/moduly'
import type { Obchod, RezimUprav } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { zamietniNavrhVsade } from './zamietnutie'

/** Automatická kontrola po zmene modulu – až po pauze, nie pri každej zmene (ms). */
export const ODSTUP_KONTROLY = 700
/** Prvá kontrola po otvorení modulu (ms) – až po prechode z dlaždice a nábehu obsahu. */
export const PRVA_KONTROLA = 600

/** Panel prekrýva celé prekrytie (pod 768 px – `@tab`) → modálny dialóg. */
const DOTAZ_MODALNY = '(width < 48rem)'

function odoberajModalny(zmena: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const d = window.matchMedia(DOTAZ_MODALNY)
  d.addEventListener('change', zmena)
  return () => d.removeEventListener('change', zmena)
}
const jeModalny = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DOTAZ_MODALNY).matches

export type HodnotaAsistenta = {
  kod: string
  otvoreny: boolean
  otvor: () => void
  zavri: (moznosti?: { fokus?: boolean }) => void
  /** panel cez celé prekrytie (pod 768 px) – modálny dialóg */
  modalny: boolean
  /** úpravy sú povolené (nie Len na čítanie ani uzamknutá verzia) */
  upravy: boolean
  rezim: RezimUprav
  /** stav AI (null, kým sa nenačíta) */
  stavAi: StavAi | null
  fabRef: RefObject<HTMLButtonElement | null>
  prikazRef: RefObject<HTMLInputElement | null>

  prikaz: string
  /** ukážkový príkaz otvoreného modulu (placeholder; prázdne pole ho spustí) – R56 */
  ukazka: string
  nastavPrikaz: (text: string) => void
  stavPrikazu: StavPrikazu
  spustiPrikaz: () => void
  prijmiPrikaz: () => void
  zamietniPrikaz: () => void

  navrhyCien: RiadokNavrhuCeny[]
  /** priebežný stav hľadania cien (AI) pre tichý riadok; null = nič nebeží */
  hladanieCien: string | null
  chybaCien: string | null
  prijmiCenu: (navrhId: string) => void
  zamietniCenu: (polozkaId: string, navrhId: string | null) => void
  prijmiVsetkyCeny: () => void

  suvislosti: RiadokSuvislosti[]
  /** pravidlo, ktorého položka sa práve pridáva */
  pridava: string | null
  chybaSuvislosti: string | null
  pridajSuvislost: (pravidlo: string) => void

  upozornenia: PolozkaUpozornenia[]
  /** počet na tlačidle (R30) */
  pocet: number
  skocNa: (ciel: CielUpozornenia) => void
}

const KontextAsistenta = createContext<HodnotaAsistenta | null>(null)

export function useAsistent(): HodnotaAsistenta {
  const h = use(KontextAsistenta)
  if (!h) throw new Error('Asistent: komponent musí byť vnútri <AsistentProvider>.')
  return h
}

/** Pridá návrh zo servera do obchodu (čaká na Prijať / Zamietnuť); pri návrhu ceny zapamätá popis zdroja. */
function doObchodu(obchod: Obchod, n: NavrhAi, nazov = n.nazov): boolean {
  return obchod.pridajNavrh({ id: n.id, zdroj: 'ai', nazov, operacie: n.operacie }).ok
}

/** Automatická kontrola na serveri (`POST /api/ai/asistent`); pri chybe siete alebo servera null. */
async function kontrolaAsistenta(
  modul: string,
  o: { cakajuce?: boolean; suvislosti?: boolean },
): Promise<OdpovedKontrolyAsistenta | null> {
  try {
    const odpoved = await fetch('/api/ai/asistent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modul, cakajuce: o.cakajuce === true, suvislosti: o.suvislosti === true }),
    })
    return odpoved.ok ? ((await odpoved.json()) as OdpovedKontrolyAsistenta) : null
  } catch {
    return null
  }
}

/** Vysvetlenie návrhu ceny do duchového riadka („Zdroj: priemer zo 6 zákaziek za 12 mesiacov.“). */
const nazovNavrhuCeny = (n: NavrhAi) => n.vysvetlenie || n.nazov

/**
 * Stav panela „Asistent a kontrola“ v konfigurátore modulu (AI iba navrhuje, čísla počíta engine, zápis až po Prijať):
 *
 * - po otvorení modulu: stav AI, čakajúce návrhy cien zo servera (duchové riadky), hľadanie cien bez AI v katalógu
 *   a histórii (route handler `/api/ai/navrhy-cien`) a automatická kontrola modulu (`/api/ai/asistent`: ceny mimo
 *   rozsahu) – znova vždy po pauze `ODSTUP_KONTROLY` od poslednej zmeny modulu a po uložení zmien;
 * - po otvorení panela: AI hľadá podobné predmety pre položky, pre ktoré sa cena bez AI nenašla (raz za reláciu);
 * - kontrola súvislostí sa vyhodnocuje hneď v prehliadači (tie isté pravidlá ako na serveri); „Pridať položku“
 *   použije návrh zo servera (`skontrolujSuvislosti` v `/api/ai/asistent`), aby sa zapísal ako prijatý AI návrh;
 * - všetko na pozadí ide cez route handlery (fetch), nie server actions – tie klient posiela po jednej a kontrola
 *   by zdržala ukladanie zmien;
 * - príkaz ide streamom `/api/ai/prikaz` (`citajStreamAi`); cieľové príkazy rieši server bez AI.
 */
export function AsistentProvider({ children }: { children: ReactNode }) {
  const obchod = useObchod()
  const router = useRouter()
  const { kod, katalog, nastavPrirazku } = useKonfigurator()
  const skocNaCiel = useSkokNaCiel()
  const rezim = useRozpocet((s) => s.rezim)
  const upravy = rezim === 'uprava'
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  /** výsledok enginu celej zákazky z obchodu (zapamätaný pre stav rozpočtu – žiadny nový výpočet) */
  const vysledokZakazky = useRozpocet((s) => s.vysledok)
  const vysledok = vysledokZakazky.moduly[kod]
  const navrhy = useRozpocet((s) => s.navrhy)
  const pamat = pamatAsistenta(obchod)
  useSyncExternalStore(
    useCallback((f: () => void) => odoberajPamat(pamat, f), [pamat]),
    () => pamat.verzia,
    () => 0,
  )
  const modalny = useSyncExternalStore(odoberajModalny, jeModalny, () => false)

  const [otvoreny, setOtvoreny] = useState(false)
  const [stavAi, setStavAi] = useState<StavAi | null>(null)
  const [cenyMimoRozsahu, setCenyMimoRozsahu] = useState<readonly CenaMimoRozsahu[]>([])
  const [hladanieCien, setHladanieCien] = useState<string | null>(null)
  const [chybaCien, setChybaCien] = useState<string | null>(null)
  const [pridava, setPridava] = useState<string | null>(null)
  const [chybaSuvislosti, setChybaSuvislosti] = useState<string | null>(null)
  const [prikaz, setPrikaz] = useState('')
  const [stavPrikazu, posliPrikaz] = useReducer(prikazReducer, { druh: 'nic' })

  const fabRef = useRef<HTMLButtonElement>(null)
  const prikazRef = useRef<HTMLInputElement>(null)
  const vratitFokus = useRef(false)
  const ovladacPrikazu = useRef<AbortController | null>(null)
  const navrhPrikazu = useRef<string | null>(null)
  /** návrhy „Pridať položku“ zo servera podľa pravidla */
  const navrhySuvislosti = useRef(new Map<string, NavrhAi>())
  const kontrolaBezi = useRef(false)
  const kontrolaZnova = useRef(false)
  const aiBezi = useRef(false)
  const prvaKontrola = useRef(true)
  const odpojeny = useRef(false)

  useEffect(() => {
    odpojeny.current = false
    return () => {
      odpojeny.current = true
      ovladacPrikazu.current?.abort()
    }
  }, [])

  // ------------------------------------------------------------------------------------------------- otvorenie

  const otvor = useCallback(() => setOtvoreny(true), [])
  const zavri = useCallback(({ fokus = true }: { fokus?: boolean } = {}) => {
    vratitFokus.current = fokus
    setOtvoreny(false)
  }, [])

  // zatvorenie panela vráti focus na tlačidlo (Main:1684); otvorenie dá focus do príkazového poľa (AssistantPanel)
  useEffect(() => {
    if (otvoreny || !vratitFokus.current) return
    vratitFokus.current = false
    // tlačidlo „Asistent“ v hornej lište (plávajúce tlačidlo Koncept 3 zrušil; `fabRef` ostáva pre prípadné iné tlačidlo)
    ;(fabRef.current ?? document.querySelector<HTMLElement>('[data-rz="asistent"]'))?.focus({ preventScroll: true })
  }, [otvoreny])

  // Esc v poradí §5.9: paleta → dialóg → (bunka) → asistent → detail
  useEsc(otvoreny, PRIORITA_ESC.asistent, () => zavri())

  // akcia palety Ctrl K
  const akcie = useMemo<PolozkaPalety[]>(
    () => [
      {
        id: 'akcia-asistent',
        tag: 'AI',
        nazov: 'Asistent a kontrola',
        druh: `Akcia · ${katalog.nazov}`,
        skupina: katalog.skupina,
        odZnakov: 1,
        ciel: { akcia: () => otvor() },
      },
    ],
    [katalog, otvor],
  )
  usePolozkyPalety(akcie)

  // ------------------------------------------------------------------------------------------------- odvodené

  const polozkyBezCeny = useMemo(() => (modul && vysledok ? polozkyNaNavrhCien(modul, vysledok) : []), [modul, vysledok])
  const aiDostupna = stavAi?.stav === 'ok' && upravy

  const navrhyCien = useMemo(
    () =>
      zoznamNavrhovCien({
        polozky: polozkyBezCeny,
        navrhy,
        zdroje: pamat.zdroje,
        zamietnute: pamat.zamietnute,
        stavBezNavrhu: (id) =>
          !upravy ? 'bezPrava' : pamat.overene.has(id) && (pamat.skusaneAi.has(id) || (stavAi !== null && !aiDostupna)) ? 'bezZdroja' : 'hlada',
      }),
    // pamat.verzia: pamäť sa mení na mieste
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [polozkyBezCeny, navrhy, pamat, pamat.verzia, upravy, stavAi, aiDostupna],
  )

  // výsledok celej zákazky: požiadavky cez dva konfigurátory (dvere → osadenie v Stavbe – práca) sa vyhodnotia ako na
  // serveri (`kontrolaModulu`, nástroj skontroluj_modul) – množstvá položiek iného modulu bez ďalšieho výpočtu
  const kontrolySuvislosti = useMemo(
    () => (modul && vysledok ? vyhodnotSuvislosti(rozpocet, kod, { vysledok, vysledokZakazky, noveId: () => 'navrh-suvislosti' }) : []),
    [rozpocet, kod, modul, vysledok, vysledokZakazky],
  )
  const suvislosti = useMemo(
    () => riadkySuvislosti(kontrolySuvislosti.map((k) => ({ ...k, pridat: k.novyNavrh !== null }))),
    [kontrolySuvislosti],
  )

  const upozornenia = useMemo(
    () => (modul && vysledok ? zoznamUpozorneni(modul, vysledok, cenyMimoRozsahu) : []),
    [modul, vysledok, cenyMimoRozsahu],
  )
  const pocet = useMemo(() => pocetNaTlacidle({ upozornenia, suvislosti: kontrolySuvislosti, navrhy }), [upozornenia, kontrolySuvislosti, navrhy])

  // ukážkový príkaz zo súčtu otvoreného modulu (R56) – iba pri otvorenom paneli (pole je v ňom)
  const ukazka = useMemo(
    () => (otvoreny ? ukazkovyPrikaz(rozpocet, kod, vysledokZakazky).text : UKAZKOVY_PRIKAZ_STAVBY),
    [otvoreny, rozpocet, kod, vysledokZakazky],
  )

  // ------------------------------------------------------------------------------------------------- návrhy cien

  /** Výsledok hľadania cien: návrhy do obchodu (duchové riadky), položky bez zdroja do pamäte. */
  const spracujCeny = useCallback(
    (v: VysledokNavrhovCien, ziadane: readonly string[], sAi: boolean) => {
      const stav = obchod.stav()
      const m = stav.rozpocet.moduly.find((x) => x.kod === kod)
      const bezCeny = new Set(m?.polozky.filter((p) => p.nakupMj === null).map((p) => p.id))
      const najdene = new Set<string>()
      for (const n of v.navrhy) {
        if (n.stav !== 'navrh' || !n.navrh || pamat.zamietnute.has(n.polozkaId) || !bezCeny.has(n.polozkaId)) continue
        if (navrhCenyPolozky(obchod.stav().navrhy, n.polozkaId)) {
          najdene.add(n.polozkaId)
          continue
        }
        if (doObchodu(obchod, n.navrh, nazovNavrhuCeny(n.navrh))) {
          najdene.add(n.polozkaId)
          pamat.zdroje.set(n.navrh.id, n.zdroj?.popis ?? nazovNavrhuCeny(n.navrh))
        }
      }
      zmenPamat(pamat, (p) => {
        for (const id of ziadane) {
          if (najdene.has(id)) continue
          if (sAi) p.skusaneAi.add(id)
          else p.overene.add(id)
        }
      })
      if (sAi && v.ai.stav !== 'ok' && v.ai.stav !== 'nepouzite') {
        setStavAi((s) => (s ? { ...s, stav: v.ai.stav as StavAi['stav'], sprava: 'sprava' in v.ai ? v.ai.sprava : s.sprava } : s))
      }
    },
    [obchod, kod, pamat],
  )

  /** Hľadanie cien cez route handler (stream); `sAi` = AI páruje podobné predmety. */
  const hladajCeny = useCallback(
    async (ziadane: readonly string[], sAi: boolean) => {
      if (sAi) setHladanieCien('AI hľadá podobné položky v katalógu a histórii zákaziek…')
      try {
        const odpoved = await fetch('/api/ai/navrhy-cien', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modul: kod, sAi }),
        })
        let vysledokCien: VysledokNavrhovCien | ChybaAi | null = null
        for await (const u of citajStreamAi<VysledokNavrhovCien | ChybaAi>(odpoved)) {
          if (odpojeny.current) return
          if (u.typ === 'nastroj' && sAi) setHladanieCien(u.popis)
          else if (u.typ === 'vysledok') vysledokCien = u.vysledok
          else if (u.typ === 'chyba') vysledokCien = { stav: 'chyba', sprava: u.sprava }
        }
        if (!vysledokCien || 'stav' in vysledokCien) {
          setChybaCien(vysledokCien?.sprava ?? HLASKY.chyba)
          zmenPamat(pamat, (p) => ziadane.forEach((id) => (sAi ? p.skusaneAi : p.overene).add(id)))
          return
        }
        setChybaCien(null)
        spracujCeny(vysledokCien, ziadane, sAi)
      } catch {
        if (odpojeny.current) return
        setChybaCien(HLASKY.chyba)
        zmenPamat(pamat, (p) => ziadane.forEach((id) => (sAi ? p.skusaneAi : p.overene).add(id)))
      } finally {
        if (sAi && !odpojeny.current) setHladanieCien(null)
      }
    },
    [kod, pamat, spracujCeny],
  )

  // návrh ceny položky, ktorej medzitým niekto cenu zadal ručne, už nemá zmysel – z obchodu (duchový riadok) zmizne;
  // na serveri ostane čakať a po Späť (položka znova bez ceny) sa ponúkne znova
  useEffect(() => {
    if (!modul) return
    for (const n of navrhy) {
      if (!pamat.zdroje.has(n.id)) continue
      const p = modul.polozky.find((x) => n.entity.length === 1 && n.entity[0] === `polozka:${x.id}`)
      if (p && p.nakupMj !== null) obchod.zamietniNavrh(n.id)
    }
  }, [navrhy, modul, pamat, obchod])

  // ------------------------------------------------------------------------------------------------- kontrola

  /** Čakajúce návrhy cien zo servera (po otvorení modulu) → duchové riadky, iba pre položky stále bez ceny. */
  const pridajCakajuce = useCallback(
    (cakajuce: readonly NavrhAi[]) => {
      const m = obchod.stav().rozpocet.moduly.find((x) => x.kod === kod)
      for (const n of cakajuce) {
        const id = n.typ === 'cena' && n.operacie[0]?.typ === 'polozka.uprav' ? n.operacie[0].id : null
        const p = id ? m?.polozky.find((x) => x.id === id) : undefined
        if (!p || p.nakupMj !== null || pamat.zamietnute.has(p.id) || navrhCenyPolozky(obchod.stav().navrhy, p.id)) continue
        if (doObchodu(obchod, n, nazovNavrhuCeny(n))) {
          const zdroj = n.zdroje.find((z) => z.typ === 'katalog' || z.typ === 'historia')
          pamat.zdroje.set(n.id, zdroj?.popis ?? nazovNavrhuCeny(n))
        }
      }
    },
    [obchod, kod, pamat],
  )

  /** Automatická kontrola modulu (po uložení zmien): ceny mimo rozsahu, hľadanie cien bez AI, návrhy súvislostí. */
  const kontroluj = useEffectEvent(async () => {
    if (kontrolaBezi.current) {
      kontrolaZnova.current = true
      return
    }
    kontrolaBezi.current = true
    try {
      do {
        kontrolaZnova.current = false
        await obchod.cakajNaUlozenie()
        if (odpojeny.current) return
        const prva = prvaKontrola.current
        prvaKontrola.current = false
        // návrhy „Pridať položku“ treba iba pre nesplnené pravidlá, ktoré ich ešte nemajú (klik je potom okamžitý)
        const pred = obchod.stav()
        const vPred = pred.vysledok.moduly[kod]
        const chybaju =
          upravy && vPred
            ? vyhodnotSuvislosti(pred.rozpocet, kod, { vysledok: vPred, vysledokZakazky: pred.vysledok, noveId: () => 'navrh-suvislosti' }).some(
                (x) => x.novyNavrh !== null && !navrhySuvislosti.current.has(x.pravidlo),
              )
            : false
        const k = await kontrolaAsistenta(kod, { cakajuce: prva, suvislosti: chybaju })
        if (odpojeny.current) return
        if (k) {
          if (k.stavAi) setStavAi(k.stavAi)
          setCenyMimoRozsahu(k.kontrola.cenyMimoRozsahu)
          if (k.cakajuce) pridajCakajuce(k.cakajuce)
          if (k.suvislosti) for (const x of k.suvislosti.kontroly) if (x.navrh) navrhySuvislosti.current.set(x.pravidlo, x.navrh)
        }
        if (!upravy) continue

        const stav = obchod.stav()
        const m = stav.rozpocet.moduly.find((x) => x.kod === kod)
        const v = stav.vysledok.moduly[kod]
        if (!m || !v) continue
        const { deterministicky } = naOverenie({
          polozky: polozkyNaNavrhCien(m, v),
          navrhy: stav.navrhy,
          overene: pamat.overene,
          skusaneAi: pamat.skusaneAi,
          zamietnute: pamat.zamietnute,
        })
        if (deterministicky.length > 0) await hladajCeny(deterministicky, false)
        if (odpojeny.current) return
      } while (kontrolaZnova.current)
    } finally {
      kontrolaBezi.current = false
    }
  })

  // podpis toho, z čoho server počíta (ceny mimo rozsahu, hľadanie cien, návrhy súvislostí): predmet, MJ, nákup,
  // započítanie a režim položiek – zmena množstva, výmery či prirážky kontrolu na serveri nespustí (engine je živý)
  const podpisKontroly = useMemo(
    () => (modul ? JSON.stringify(modul.polozky.map((p) => [p.id, p.predmet, p.mj, p.nakupMj, p.zapocitana, p.rezim])) : null),
    [modul],
  )
  useEffect(() => {
    if (podpisKontroly === null) return
    // prvá kontrola až po otvorení modulu a nábehu (nepretekať sa s prvými úpravami), potom vždy po pauze
    const t = setTimeout(() => void kontroluj(), prvaKontrola.current ? PRVA_KONTROLA : ODSTUP_KONTROLY)
    return () => clearTimeout(t)
  }, [podpisKontroly])

  // AI pre položky bez zdroja – až keď je panel otvorený (šetrí limit), raz za reláciu
  const naAi = useMemo(
    () => (aiDostupna ? naOverenie({ polozky: polozkyBezCeny, navrhy, overene: pamat.overene, skusaneAi: pamat.skusaneAi, zamietnute: pamat.zamietnute }).ai : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [aiDostupna, polozkyBezCeny, navrhy, pamat, pamat.verzia],
  )
  const spustiAi = useEffectEvent(async (ziadane: string[]) => {
    if (aiBezi.current) return
    aiBezi.current = true
    try {
      await obchod.cakajNaUlozenie()
      if (!odpojeny.current) await hladajCeny(ziadane, true)
    } finally {
      aiBezi.current = false
    }
  })
  const klucAi = naAi.join(',')
  useEffect(() => {
    if (otvoreny && klucAi) void spustiAi(klucAi.split(','))
  }, [otvoreny, klucAi])

  const prijmiCenu = useCallback(
    (navrhId: string) => {
      const v = obchod.prijmiNavrh(navrhId)
      setChybaCien(v.ok ? null : v.chyba)
    },
    [obchod],
  )

  const zamietniCenu = useCallback(
    (polozkaId: string, navrhId: string | null) => {
      if (navrhId) zamietniNavrhVsade(obchod, navrhId, polozkaId)
      else zmenPamat(pamat, (p) => p.zamietnute.add(polozkaId))
    },
    [obchod, pamat],
  )

  const prijmiVsetkyCeny = useCallback(() => {
    // jedna značka = jeden krok Späť; každý návrh sa uloží vlastnou dávkou so svojím id
    const znacka = `ceny-${globalThis.crypto.randomUUID()}`
    let chyba: string | null = null
    for (const r of navrhyCien) {
      if (r.stav !== 'navrh' || !r.prijatelny || !r.navrhId) continue
      const v = obchod.prijmiNavrh(r.navrhId, { znacka })
      if (!v.ok) chyba = v.chyba
    }
    setChybaCien(chyba)
  }, [obchod, navrhyCien])

  // ------------------------------------------------------------------------------------------------- súvislosti

  const pridajSuvislost = useCallback(
    async (pravidlo: string) => {
      if (!upravy) return
      setPridava(pravidlo)
      setChybaSuvislosti(null)
      try {
        const ziskaj = async (znova: boolean) => {
          if (!znova && navrhySuvislosti.current.has(pravidlo)) return navrhySuvislosti.current.get(pravidlo) ?? null
          await obchod.cakajNaUlozenie()
          const k = await kontrolaAsistenta(kod, { suvislosti: true })
          if (!k?.suvislosti) throw new Error(HLASKY.chyba)
          for (const x of k.suvislosti.kontroly) if (x.navrh) navrhySuvislosti.current.set(x.pravidlo, x.navrh)
          return navrhySuvislosti.current.get(pravidlo) ?? null
        }
        let n = await ziskaj(false)
        if (n && !doObchodu(obchod, n)) {
          navrhySuvislosti.current.delete(pravidlo)
          n = await ziskaj(true)
          if (n && !doObchodu(obchod, n)) n = null
        }
        if (odpojeny.current) return
        if (!n) {
          setChybaSuvislosti('Položku sa nepodarilo pripraviť. Skúste to znova.')
          return
        }
        navrhySuvislosti.current.delete(pravidlo)
        const v = obchod.prijmiNavrh(n.id)
        if (!v.ok) {
          setChybaSuvislosti(v.chyba)
          return
        }
        // sekcia sa otvorí a nový riadok zvýrazní (addHydro, Main:1714–1716); v dynamickom konfigurátore je nová
        // položka pôvodná – skok do tabuľkového pohľadu (`useSkokNaCiel`, §6.5)
        const nova = n.operacie.find((op) => op.typ === 'polozka.pridaj')
        if (nova?.typ === 'polozka.pridaj') skocNaCiel(nova.polozka.id, { nova: true })
      } catch (e) {
        if (!odpojeny.current) setChybaSuvislosti(e instanceof Error && e.message ? e.message : HLASKY.chyba)
      } finally {
        if (!odpojeny.current) setPridava(null)
      }
    },
    [upravy, obchod, kod, skocNaCiel],
  )

  // ------------------------------------------------------------------------------------------------- príkaz

  /** Čakajúci návrh príkazu sa pri novom príkaze alebo písaní zahodí (iba z obchodu – rozhodnutie to nie je). */
  const zahodNavrhPrikazu = useCallback(() => {
    if (navrhPrikazu.current) obchod.zamietniNavrh(navrhPrikazu.current)
    navrhPrikazu.current = null
  }, [obchod])

  const nastavPrikaz = useCallback(
    (text: string) => {
      setPrikaz(text)
      if (stavPrikazu.druh === 'nic') return
      ovladacPrikazu.current?.abort()
      zahodNavrhPrikazu()
      posliPrikaz({ typ: 'zrus' })
    },
    [stavPrikazu.druh, zahodNavrhPrikazu],
  )

  const spustiPrikaz = useCallback(async () => {
    if (!upravy) return
    const text = prikaz.trim() || ukazka
    if (!prikaz.trim()) setPrikaz(ukazka)
    ovladacPrikazu.current?.abort()
    zahodNavrhPrikazu()
    const ovladac = new AbortController()
    ovladacPrikazu.current = ovladac
    posliPrikaz({ typ: 'spusti' })
    let hotovo = false
    let bezAi = false
    try {
      // server rozoberá príkaz nad uloženým stavom
      await obchod.cakajNaUlozenie()
      if (ovladac.signal.aborted) return
      const odpoved = await fetch('/api/ai/prikaz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modul: kod, text }),
        signal: ovladac.signal,
      })
      for await (const u of citajStreamAi<VysledokPrikazu>(odpoved)) {
        if (ovladac.signal.aborted) return
        if (u.typ !== 'vysledok') {
          posliPrikaz({ typ: 'udalost', udalost: u })
          if (u.typ === 'chyba') hotovo = true
          continue
        }
        hotovo = true
        let chybaObchodu: string | null = null
        if (u.vysledok.stav === 'navrh') {
          const n = u.vysledok.navrh
          const v = obchod.pridajNavrh({ id: n.id, zdroj: 'ai', nazov: n.nazov, operacie: n.operacie })
          if (v.ok) navrhPrikazu.current = n.id
          else chybaObchodu = v.chyba
        }
        bezAi = u.vysledok.stav === 'nedostupne' || u.vysledok.stav === 'vypnute' || u.vysledok.stav === 'limit'
        posliPrikaz({ typ: 'vysledok', vysledok: u.vysledok, chybaObchodu })
      }
      if (!hotovo && !ovladac.signal.aborted) posliPrikaz({ typ: 'chyba', sprava: HLASKY.chyba })
    } catch {
      if (!ovladac.signal.aborted && !odpojeny.current) posliPrikaz({ typ: 'chyba', sprava: HLASKY.chyba })
    } finally {
      if (ovladacPrikazu.current === ovladac) ovladacPrikazu.current = null
    }
    if (bezAi && !odpojeny.current) {
      const k = await kontrolaAsistenta(kod, {})
      if (k?.stavAi && !odpojeny.current) setStavAi(k.stavAi)
    }
  }, [upravy, prikaz, ukazka, zahodNavrhPrikazu, obchod, kod])

  const poRozhodnuti = useCallback(() => {
    navrhPrikazu.current = null
    posliPrikaz({ typ: 'zrus' })
    setPrikaz('')
    prikazRef.current?.focus({ preventScroll: true })
  }, [])

  const prijmiPrikaz = useCallback(() => {
    if (stavPrikazu.druh !== 'navrh') return
    const n = obchod.stav().navrhy.find((x) => x.id === stavPrikazu.navrhId)
    const v = obchod.prijmiNavrh(stavPrikazu.navrhId)
    if (!v.ok) {
      posliPrikaz({ typ: 'chyba', sprava: v.chyba })
      return
    }
    // pridaná položka: sekcia sa otvorí a riadok zvýrazní (ako „Pridať položku“); v dynamickom konfigurátore je
    // pôvodná – skok do tabuľkového pohľadu (`useSkokNaCiel`, §6.5)
    const nova = n?.operacie.find((op) => op.typ === 'polozka.pridaj')
    if (nova?.typ === 'polozka.pridaj' && nova.modul === kod) skocNaCiel(nova.polozka.id, { nova: true })
    poRozhodnuti()
  }, [stavPrikazu, obchod, poRozhodnuti, kod, skocNaCiel])

  const zamietniPrikaz = useCallback(() => {
    if (stavPrikazu.druh === 'navrh') zamietniNavrhVsade(obchod, stavPrikazu.navrhId)
    poRozhodnuti()
  }, [stavPrikazu, obchod, poRozhodnuti])

  // ------------------------------------------------------------------------------------------------- skoky

  const skocNa = useCallback(
    (ciel: CielUpozornenia) => {
      // pod 768 px panel prekrýva všetko – najprv sa zavrie (Main:1838)
      if (modalny) zavri({ fokus: false })
      if (ciel.druh === 'polozka') {
        // generovaný riadok → výskyt v konfigurátore (bez ceny do poľa ceny), pôvodná položka dynamického
        // konfigurátora → tabuľkový pohľad, klasický konfigurátor → riadok skladania (`useSkokNaCiel`)
        skocNaCiel(ciel.id, obchod.stav().vysledok.moduly[kod]?.polozky[ciel.id]?.bezCeny ? { pole: 'cena' } : {})
        return
      }
      // prirážka konfigurátora je v malom dialógu (interné údaje); platobné podmienky sú v texte ponuky (krok 4)
      if (ciel.druh === 'prirazka') {
        if (!modalny) zavri({ fokus: false })
        nastavPrirazku(true)
      } else router.push(TRASY.ponuka)
    },
    [modalny, zavri, skocNaCiel, obchod, kod, nastavPrirazku, router],
  )

  const hodnota = useMemo<HodnotaAsistenta>(
    () => ({
      kod,
      otvoreny,
      otvor,
      zavri,
      modalny,
      upravy,
      rezim,
      stavAi,
      fabRef,
      prikazRef,
      prikaz,
      ukazka,
      nastavPrikaz,
      stavPrikazu,
      spustiPrikaz: () => void spustiPrikaz(),
      prijmiPrikaz,
      zamietniPrikaz,
      navrhyCien,
      hladanieCien,
      chybaCien,
      prijmiCenu,
      zamietniCenu,
      prijmiVsetkyCeny,
      suvislosti,
      pridava,
      chybaSuvislosti,
      pridajSuvislost: (p) => void pridajSuvislost(p),
      upozornenia,
      pocet,
      skocNa,
    }),
    [
      kod,
      otvoreny,
      otvor,
      zavri,
      modalny,
      upravy,
      rezim,
      stavAi,
      prikaz,
      ukazka,
      nastavPrikaz,
      stavPrikazu,
      spustiPrikaz,
      prijmiPrikaz,
      zamietniPrikaz,
      navrhyCien,
      hladanieCien,
      chybaCien,
      prijmiCenu,
      zamietniCenu,
      prijmiVsetkyCeny,
      suvislosti,
      pridava,
      chybaSuvislosti,
      pridajSuvislost,
      upozornenia,
      pocet,
      skocNa,
    ],
  )
  return <KontextAsistenta value={hodnota}>{children}</KontextAsistenta>
}
