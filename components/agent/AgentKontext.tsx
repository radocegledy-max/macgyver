'use client'

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { zamietniNavrhVsade } from '@/components/asistent/zamietnutie'
import { bezAiAgenta, HLASKY } from '@/lib/ai/hlasky'
import { citajStreamAi } from '@/lib/ai/stream-klient'
import type { UdalostPrikazu, VysledokGenerovania, VysledokPrikazu } from '@/lib/ai/typy'
import { hladajZakazky, jeSkriptFirmy, oznacUlohu, spustiSkriptAkcia, stavAgenta, ulozSkript, zapisUlohu, type StavAgenta, type VstupUlohy } from '@/lib/agent/akcie'
import { poBehuPrikazu, strazBehu } from '@/lib/agent/beh'
import { vetyDoMiestnosti, zapniDoMiestnosti, type MiestaSpustaca, type VysledokDoMiestnosti } from '@/lib/agent/do-miestnosti'
import { vetaBezDruhuPrikazu } from '@/lib/agent/bez-druhu'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import { cielePrechodov, jeObrazovkaZakazky, obrazovkaZCesty, prikladyObrazovky, zakazkaZCesty, zastupnyText } from '@/lib/agent/obrazovky'
import { normalizujText } from '@/lib/agent/slova'
import { rozpoznajPrikaz, type DlazdicaPrikazu, type KontextPrikazu, type ObrazovkaAgenta, type Rozpoznanie, type TypTextu } from '@/lib/agent/prikaz'
import {
  jeNavrhovyNastroj,
  otazkaKarty,
  otazkaMiesta,
  vetaBezMiesta,
  vetaKartyBezMiesta,
  vetyKariet,
  vetyOdporucania,
  vetyOdpovedeAi,
  vetyPoctu,
  vetyPrepojenia,
  vetyPrepojeniaVeci,
  vetyNeratanych,
  vetyStartu,
  vetyVeci,
  vetyZvycajnych,
  zoznam,
  type VetyVysledku,
} from '@/lib/agent/texty'
import { katalogyDlazdic, odoberZPrikazu, povodnePolozky, vetaBezVolieb, vetaOdobratychPovodnych, vetyPovodnych, zmenyPrikazu, zmenZPrikazu, type VysledokUpravy } from '@/lib/agent/upravy'
import { sucastiDlazdic, vetaSucasti } from '@/lib/agent/sucasti'
import { adresaKroku } from '@/lib/konfigurator/ciel'
import { odobratVsetky } from '@/components/modul/dynamicky/PovodnePolozky'
import { krokyZOperacii } from '@/lib/agent/zo-zakazky'
import { vetaKamAgenta } from '@/lib/konfigurator/dynamicky/kam'
import { chybajuceVDruhu, oznamDruhu, pridajToIste, tlacidloDruhu, type ChybaDruhu } from '@/lib/konfigurator/dynamicky/druh'
import { nepridaneZoStartu, vetaPrepojeniaPriPovodnych, vetyNepridania } from '@/lib/konfigurator/dynamicky/nepridane'
import { povodnePolozky as povodneModuluPohladu, vetaPovodnychOznamu } from '@/lib/konfigurator/dynamicky/pohlad'
import { prikazReducer, type StavPrikazu } from '@/lib/asistent/pohlad'
import type { Rola } from '@/lib/auth/role'
import { porovnajVerzie } from '@/lib/data/verzie'
import {
  kodyVoVolbach,
  modulyNaCitanie,
  modulyVazieb,
  najdiDlazdicu,
  obsahDefinicie,
  platiVazba,
  pridajZoStartu,
  startDoplnenia,
  startZOdporucania,
  vyskytySPrepojenia,
  zdrojeMaterialu,
  zdrojeGenerovania,
  type DefiniciaKonfiguratora,
  type KonfigModulu,
  type ObsahZakazky,
  type SablonaMiestnosti,
  type VysledokPridaniaZoStartu,
  type ZdrojPrac,
} from '@/lib/kalkulacia/konfigurator'
import { fcislo, NB } from '@/lib/kalkulacia/format'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { jeZapnuta, konfigModulu, prepniDlazdicu, pridajPodlaPrepojenia, pridajPodlaPrepojeniaKroku, type KontextAkcie, type PridaneZPrepojenia, type PridaneZPrepojeniaKroku } from '@/lib/konfigurator/dynamicky/akcie'
import {
  kodyNavrhuMiestnosti,
  mnozstvoBezMiestnosti,
  pridajKartyZPrikazu,
  pridajZPrikazu,
  vetaBezPrepojenia,
  vyplnZvycajneZPrikazu,
  type VysledokKarietPrikazu,
  type VysledokPrikazuPrac,
  type VysledokZvycajnychPrikazu,
} from '@/lib/konfigurator/dynamicky/prace'
import type { CinSuvislosti } from '@/lib/konfigurator/dynamicky/suvislosti'
import { ChybaZosuladenia, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { TRASY } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import type { PolozkaPalety } from '@/lib/paleta'
import { pohladPorovnania } from '@/lib/pohlady/zakazky'
import { sablonaMiestnostiZakazky } from '@/lib/sprava/akcie-miestnosti'
import type { Obchod, RezimUprav } from '@/lib/store'
import { useObchodAkJe } from '@/lib/store/react'
import { spustiAiAgenta, type ChybaPrikazuAi, type SpustiPrikazAi } from './aiAgenta'
import { AgentPanel } from './AgentPanel'
import { pridanieMiestnosti, prikladPrace, rezimAgenta, textZhrnutiaZmien, VETA_SKRIPTU_BEZ_PRAVA, vetaBezPrava, vetaMimoZakazky, vetaZakazane, vetyDlazdic, vetyMiestnosti, volbyPraceCiKonfiguratora, zmenaKonfiguratorov } from './pohlad'
import { UlozenieSkriptu } from './UlozenieSkriptu'

// ---------------------------------------------------------------------------------------------------------------
// Typy
// ---------------------------------------------------------------------------------------------------------------

/** Obsluha AI obrazovky (Skladanie: dnešný poradca `/api/ai/prikaz`; cieľové príkazy rozoberie bez AI). */
export type ObsluhaAi = {
  spusti: SpustiPrikazAi
  /** kód konfigurátora – texty návrhu (názvy sekcií, predmety položiek) */
  kod: string
  /** po prijatí návrhu (otvorí sekciu novej položky a zvýrazní riadok) */
  poPrijati?: (operacie: readonly Operacia[]) => void
}

/** Verzia na porovnanie (zhrnutie zmien v Ponuke). */
export type VerziaPorovnania = { id: string; nazov: string }

/** Čo obrazovka prihlási do panela (`useAgentObrazovky`). */
export type RegistraciaObrazovky = {
  /** počet upozornení a čakajúcich návrhov (na tlačidle Agent) */
  pocet?: number
  /** obsluha AI obrazovky (voľný príkaz a cieľové príkazy) */
  prikazAi?: ObsluhaAi | null
  /** ukážkový príkaz obrazovky (Skladanie: zo súčtu otvoreného konfigurátora) */
  ukazka?: string | null
  /** pokojná veta, keď AI na obrazovke nebeží (HLASKY); null = beží alebo nevieme */
  poznamkaAi?: string | null
  /** Ponuka: dve posledné verzie zákazky na zhrnutie zmien (null = zákazka má jednu verziu) */
  porovnanie?: { stara: VerziaPorovnania; nova: VerziaPorovnania } | null
}

/**
 * Obsluha prác otvoreného dynamického konfigurátora (Skladanie, kolo k11) – prihlási ju obrazovka konfigurátora
 * (`useAgentDlazdic`): dlaždice pre pravidlo „pridaj <práca>“ a ich zapnutie ako klik (jedna dávka, jedno Vrátiť).
 */
export type ObsluhaDlazdic = {
  kod: string
  dlazdice: readonly DlazdicaPrikazu[]
  /** krok, ktorý je na obrazovke otvorený (príklad pod poľom berie najprv jeho dlaždice) */
  krok: string | null
  /** zapne dlaždice ako klik; vráti zapnuté a predvolené voľby nových výskytov, null = nepodarilo sa uložiť */
  zapni: (ids: readonly string[]) => { zapnute: DlazdicaPrikazu[]; ponechane: string[] } | null
  /**
   * definícia konfigurátora a revízia pre modul bez volieb – kontrola súvislostí nasucho overí, ktorá práca chýbajúcu
   * vec naozaj pridá („Pridať prácu“, kolo k12, `praceSuvislosti`)
   */
  definicia: DefiniciaKonfiguratora
  definiciaId: string
  /**
   * pravidlo „pridaj <vec>“ s počtom a miestnosťou (kolo k14, „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“):
   * zmena volieb ako klik – `zmena` dostane kontext akcií a uložené voľby modulu a vráti nové voľby a výskyt, ktorý
   * obrazovka ukáže (krok, rozbalenie); jedna dávka, jedno Vrátiť. 'nic' = zmena nič nezmenila, 'chyba' = nepodarilo
   * sa uložiť. Chýba (obrazovka ho neprihlásila) = vec sa zapne ako klik. Kolo k15: tou istou cestou ide „vyplň
   * zvyčajné počty“ (`ukaz.rozbalit: false`) a kusy do mriežky; pri veci v mriežke obrazovka otvorí editor stĺpca
   * a posunie mriežku do pohľadu (obrazovka 04 – balík B1).
   */
  uprav?: (zmena: (k: KontextAkcie, konfig: KonfigModulu) => ZmenaPrikazu | null) => 'ulozene' | 'nic' | 'chyba'
  /**
   * aktívne šablóny miestností firmy (to isté, čo dostane karta rýchleho štartu) – fráza štartu povie to isté, čo karta:
   * čo štart nepridá a prečo (kolo k18 R3, `nepridaneZoStartu`); vynechané = označenie miestností sa neporovnáva
   */
  sablony?: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]
}

/**
 * Nové voľby z pravidla a výskyt, ktorý sa ukáže (krok a rozbalenie ako po kliku). `rozbalit: false` (kolo k15 –
 * „vyplň zvyčajné počty“): obrazovka prejde na krok výskytu a ukáže ho (mriežku), editor výskytu neotvára.
 */
export type ZmenaPrikazu = { konfig: KonfigModulu; ukaz: { dlazdica: string; vyskyt: string; rozbalit?: false } | null }

/** Akcia čipu vo výsledku (kandidáti skriptu, viac zákaziek, príklady, nejasná práca). */
export type AkciaVolby =
  | { druh: 'skript'; id: string; nazov: string }
  | { druh: 'odkaz'; href: string }
  | { druh: 'prikaz'; text: string }
  /** nejasná práca: zapne dlaždicu ako klik; `text` (kolo k22 A3) = príkaz s počtom z pôvodného príkazu („pridaj 2 hodiny …“) */
  | { druh: 'dlazdica'; id: string; nazov: string; text?: string }
  /** pôvodné položky (kolo k19, S2): odoberie ich priamo ako ✕ v zozname; `text` = príkaz do poľa */
  | { druh: 'povodne'; ids: readonly string[]; text: string }
/** Čip výsledku; `doplnok` = tichý údaj za názvom v jednom riadku (množstvo pôvodnej položky – kolo k19). */
export type Volba = { kluc: string; nazov: string; popis?: string; doplnok?: string; akcia: AkciaVolby }

export type TonVysledku = 'ok' | 'tichy' | 'upozornenie'

/** Výsledok posledného príkazu v paneli (pod poľom). `ai` = značka AI / bez AI. */
export type VysledokAgenta =
  | { druh: 'nic' }
  | { druh: 'bezi'; ai: boolean; text: string; priebeh: string }
  /**
   * `prikaz` (kolo k23 a-B5) = príkaz, ktorý zákazku zmenil bez AI – pole sa po ňom vyprázdni (dvojťuk ho nezopakuje)
   * a príkaz ostane vo výsledku
   */
  /**
   * `cin` (kolo k24, fáza C – a-A1) = druhý čin vo výsledku: štart frázou, ktorý dal veci iba do prvej miestnosti druhu,
   * ponúkne „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ – ten istý čin ako oznam po ťuku na kartu a Kontrola
   */
  | { druh: 'vety'; ai: boolean; ton: TonVysledku; vety: VetyVysledku; vratit: number | null; vratene?: boolean; prikaz?: string; cin?: { text: string; onClick: () => void } }
  | { druh: 'volby'; ai: boolean; text: string; volby: Volba[] }
  /** príkaz poradcu (AI alebo cieľ bez AI): priebeh, návrh s Prijať / Zamietnuť, odpoveď */
  | { druh: 'ai'; ai: boolean; prikaz: string; stav: StavPrikazu; kod: string | null }
  /** prijatý návrh AI – „Uložiť ako skript – nabudúce bez AI“, keď sa dá vyjadriť krokmi */
  | { druh: 'prijaty'; ai: boolean; prikaz: string; nazov: string; kroky: KrokSkriptu[] | null; vratit: number | null; vratene?: boolean; ulozene: string | null }
  | { druh: 'text'; ai: boolean; nazov: string; text: string }
  | { druh: 'neviem'; sprava: string | null; priklady: string[] }

type HodnotaAgenta = {
  rola: Rola
  otvoreny: boolean
  otvor: () => void
  zavri: (o?: { fokus?: boolean }) => void
  /** počet na tlačidle (iba obrazovka, ktorá ho prihlásila – Skladanie) */
  pocet: number
  /** kontajner, do ktorého obrazovka portálom vykreslí svoje časti (zachovajú kontext obrazovky) */
  kontajner: HTMLDivElement | null
  prihlas: (r: RegistraciaObrazovky | null) => void
  /** práce otvoreného dynamického konfigurátora (kolo k11) */
  prihlasDlazdice: (o: ObsluhaDlazdic | null) => void
  /** práce otvoreného dynamického konfigurátora v Skladaní zákazky (null inde – aj v Tabuľke konfigurátora) */
  prace: ObsluhaDlazdic | null
  /**
   * „Pridať prácu“ z kontroly súvislostí (kolo k12) a „Zvyčajne aj → Pridať“ (kolo k23 b-A3): zapne dlaždicu – jedna
   * dávka, jedno Vrátiť, veta vo výsledku panela, úloha bez AI. Kolo k23 (R6, a-B3): do miestností výskytu, ktorý ju
   * spustil (`miesta`; null = predvolené miestnosti ako klik), veta ich menuje („Pridaná práca: Nivelizácia – Kúpeľňa,
   * WC.“). false = nedá sa (už je zapnutá, bez práva, iná obrazovka)
   */
  pridajPracu: (id: string, miesta?: MiestaSpustaca | null) => boolean
  /**
   * zmena zákazky z časti panela mimo pravidiel agenta (kolo k23 b-A3 – „Zvyčajne aj“ ako pôvodná položka v Skladaní):
   * jedna dávka cez obchod, veta s Vrátiť vo výsledku panela (obrazovka ostane, kde je); false = nepodarilo sa
   */
  vykonajZmenu: (operacie: Operacia[], veta: string, text: string) => boolean
  /**
   * tlačidlo súvislosti prepojenia (kolo k16 – „V Stavbe – práca sa kladie plávajúca podlaha v miestnosti Chodba, ale
   * podlaha pre ňu nie je.“): to isté ako pás návrhu a fráza „podlaha ako pokládka“ – jedna dávka, veta s Vrátiť vo
   * výsledku panela; false = nedá sa (bez práva, iná obrazovka)
   */
  pridajPrepojenie: (dlazdica: string) => boolean
  /** čin súvislosti (kolo k17): pás prepojenia, „Odobrať“, „Doplniť“; false = nedá sa */
  vykonajCinSuvislosti: (cin: CinSuvislosti) => boolean
}

/** Stav panela pre jeho obsah (pole, výsledok, časti). */
export type HodnotaPanela = {
  rola: Rola
  obrazovka: ObrazovkaAgenta
  vZakazke: boolean
  obchod: Obchod | null
  stav: StavAgenta | null
  registracia: RegistraciaObrazovky | null
  text: string
  nastavText: (t: string) => void
  vysledok: VysledokAgenta
  priklady: string[]
  zastupny: string
  /** pokojná veta pod poľom (bez práva meniť zákazku, AI nebeží) */
  poznamka: string | null
  spusti: (text?: string) => void
  /** príkaz práve beží (kolo k23 a-B5) – Spustiť je nečinné, ďalší ťuk ani Enter ho nezopakujú */
  bezi: boolean
  spustiSkript: (id: string, nazov: string) => void
  /** čip nejasnej práce: zapne vybranú dlaždicu (ako „pridaj <práca>“) */
  zapniDlazdicu: (id: string) => void
  /** čip pôvodnej položky (kolo k19, S2): odoberie ju (aj „Všetky (N)“) ako ✕ v zozname – jedna dávka, jedno Vrátiť */
  odoberPovodne: (ids: readonly string[], text: string) => void
  prijmi: () => void
  zamietni: () => void
  vratit: () => void
  ulozAkoSkript: (nazov: string) => Promise<string | null>
  otvorUlozenie: (nazov: string | null) => void
  pripojSlot: (el: HTMLDivElement | null) => void
  poleRef: React.RefObject<HTMLInputElement | null>
  zavri: (o?: { fokus?: boolean }) => void
  modalny: boolean
}

const KontextAgenta = createContext<HodnotaAgenta | null>(null)
const KontextPanela = createContext<HodnotaPanela | null>(null)

/** Agent rámu (tlačidlo, panel) – null mimo rámu (testy komponentov, prihlásenie). */
export function useAgentAkJe(): HodnotaAgenta | null {
  return use(KontextAgenta)
}

/** Obsah panela (iba v `AgentPanel`). */
export function usePanelAgenta(): HodnotaPanela {
  const h = use(KontextPanela)
  if (!h) throw new Error('Agent: komponent musí byť vnútri <AgentProvider>.')
  return h
}

/**
 * Prihlási obrazovku do panela Agent: počet na tlačidle, obsluhu AI, ukážkový príkaz, porovnanie verzií (Ponuka).
 * `casti` (napr. Návrhy cien, Súvislosti, Upozornenia v Skladaní) sa vykreslia **portálom** do slotu panela – ostanú
 * v kontexte obrazovky (`AsistentProvider`, `KonfiguratorKontext`) a pripojené aj pri zatvorenom paneli (v skrytom
 * držiaku), aby počty a kontroly bežali ďalej. Vráti portál – obrazovka ho vykreslí kdekoľvek vo svojom strome.
 */
export function useAgentObrazovky(r: RegistraciaObrazovky & { casti?: ReactNode }): ReactNode {
  const a = use(KontextAgenta)
  const prihlas = a?.prihlas
  const { casti, pocet, prikazAi, ukazka, poznamkaAi, porovnanie } = r
  const klucPorovnania = porovnanie ? `${porovnanie.stara.id}:${porovnanie.stara.nazov}:${porovnanie.nova.id}:${porovnanie.nova.nazov}` : ''
  useEffect(() => {
    prihlas?.({ pocet, prikazAi, ukazka, poznamkaAi, porovnanie })
    // porovnanie podľa obsahu (obrazovka môže poslať nový objekt pri každom vykreslení)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prihlas, pocet, prikazAi, ukazka, poznamkaAi, klucPorovnania])
  useEffect(() => () => prihlas?.(null), [prihlas])
  // portál server nevykreslí – pri hydratácii obrazovky ešte nie, hneď po nej áno (zmena iba v tejto obrazovke)
  const pripojeny = useSyncExternalStore(bezOdberu, () => true, () => false)
  return pripojeny && a?.kontajner && casti ? createPortal(casti, a.kontajner) : null
}

/**
 * Prihlási práce otvoreného dynamického konfigurátora do panela Agent (kolo k11): pravidlo bez AI „pridaj / zapni
 * <práca>“ a príklad pod poľom so skutočnou dlaždicou. Volá ho obrazovka konfigurátora (vnútri jeho kontextu).
 */
export function useAgentDlazdic(o: ObsluhaDlazdic | null): void {
  const prihlas = use(KontextAgenta)?.prihlasDlazdice
  useEffect(() => {
    prihlas?.(o)
  }, [prihlas, o])
  useEffect(() => () => prihlas?.(null), [prihlas])
}

// ---------------------------------------------------------------------------------------------------------------
// Pomocné
// ---------------------------------------------------------------------------------------------------------------

/** Panel prekrýva celé okno (pod 768 px) → modálny dialóg. */
const DOTAZ_MODALNY = '(width < 48rem)'
function odoberajModalny(zmena: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const d = window.matchMedia(DOTAZ_MODALNY)
  d.addEventListener('change', zmena)
  return () => d.removeEventListener('change', zmena)
}
const jeModalny = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DOTAZ_MODALNY).matches

/**
 * Panel Agent je modálny (pod 768 px prekrýva celé okno). Server ani hydratácia šírku nepoznajú (false), hneď po
 * hydratácii sa hodnota opraví – preto nie je v hodnote kontextu Agenta (zmena by prešla celou stránkou, kolo k21 T),
 * ale každý, kto ju potrebuje, si ju zistí sám.
 */
export function useModalnyAgent(): boolean {
  return useSyncExternalStore(odoberajModalny, jeModalny, () => false)
}

const bezOdberu = () => () => {}

/** Režim úprav obchodu (null = bez zákazky). */
function useRezim(obchod: Obchod | null): RezimUprav | null {
  return useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().rezim ?? null, () => obchod?.stav().rezim ?? null)
}

const NAZOV_TEXTU: Record<TypTextu, string> = { text_ponuky: 'Text ponuky', email: 'E-mail klientovi', zhrnutie_zmien: 'Zhrnutie zmien' }

const vety = (hlavna: string, dalsie: string[] = []): VetyVysledku => ({ hlavna, dalsie, preskocene: [] })

const jeBezAi = (v: VysledokPrikazu | ChybaPrikazuAi): v is Extract<VysledokPrikazu, { stav: 'vypnute' | 'nedostupne' | 'limit' }> =>
  v.stav === 'vypnute' || v.stav === 'nedostupne' || v.stav === 'limit'

/** Fokus na tlačidlo Agent v prvom riadku obsahu (viditeľné, ak je ich v strome viac). */
function fokusNaTlacidlo(): void {
  const tlacidla = [...document.querySelectorAll<HTMLElement>('[data-rz="agent"]')]
  ;(tlacidla.find((t) => t.offsetParent !== null) ?? tlacidla[0])?.focus({ preventScroll: true })
}

// ---------------------------------------------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------------------------------------------

/**
 * Agent na každej obrazovke rámu (docs/AGENT.md §4, §6): jeden stav panela pre celú aplikáciu (app/(rozpocet)/layout.tsx,
 * vnútri obchodu rozpočtu – bez aktívnej zákazky obchod nie je). Príkaz sa vyhodnotí čistou funkciou `rozpoznajPrikaz`
 * v poradí skript firmy → pravidlo bez AI → AI; vykoná ho panel: skript cez server (`spustiSkriptAkcia`) a obchod
 * (jedno Vrátiť), pravidlá operáciami cez obchod, prechodom alebo hľadaním, AI cez obsluhu obrazovky. Každú úlohu
 * zapíše (`zapisUlohu`, skript zapisuje server). Esc zavrie panel a focus sa vráti na tlačidlo Agent; akcia „Agent“
 * je v palete Ctrl K na každej obrazovke.
 */
export function AgentProvider({ rola, children }: { rola: Rola; children: ReactNode }) {
  const obchod = useObchodAkJe()
  const router = useRouter()
  const cesta = usePathname()
  const obrazovka = obrazovkaZCesty(cesta)
  const vZakazke = obchod !== null && jeObrazovkaZakazky(obrazovka)
  /** detail zákazky (`/zakazky/<id>`) – „ponuka“, „výmery“ ju otvoria */
  const detailZakazky = obrazovka === 'zakazka' ? zakazkaZCesty(cesta) : null
  const { definicie } = useKonfiguratoryZakazky()
  const rezim = useRezim(obchod)
  // fáza C k22: odoslaná verzia s novšou – vety agenta ako pás B3 („Zmeny sa robia v najnovšej verzii.“)
  const novsia = useUdajeShellu().zakazka?.novsia !== undefined
  const modalny = useModalnyAgent()

  const [otvoreny, setOtvoreny] = useState(false)
  const [registracia, prihlas] = useState<RegistraciaObrazovky | null>(null)
  const [obsluhaDlazdic, prihlasDlazdice] = useState<ObsluhaDlazdic | null>(null)
  const [stav, setStav] = useState<StavAgenta | null>(null)
  const [text, setText] = useState('')
  /** príkaz práve beží (kolo k23 a-B5) – tlačidlo Spustiť je nečinné; stráž behu (`strazBehu`) je nižšie */
  const [bezi, setBezi] = useState(false)
  /** agent práve spustil prechod na inú obrazovku */
  const poPrechode = useRef(false)
  const [vysledok, setVysledok] = useState<VysledokAgenta>({ druh: 'nic' })
  // fáza C k20: po „Vytvoriť novú verziu“ (alebo prepnutí verzie) sa režim úprav zmení – veta „… túto zmenu nespravím …“
  // starého režimu už neplatí a zahodí sa (pod poľom sa vráti poznámka nového režimu)
  const [rezimVysledku, setRezimVysledku] = useState(rezim)
  if (rezimVysledku !== rezim) {
    setRezimVysledku(rezim)
    // veta starého režimu s novšou verziou aj bez nej (po „Otvoriť verziu 2“ sa zmení aj údaj o novšej verzii)
    const stare = [false, true].map((n) => vetaZakazane(rezimAgenta(rezimVysledku, rola), n))
    if ((vysledok.druh === 'vety' && stare.includes(vysledok.vety.hlavna)) || (vysledok.druh === 'neviem' && vysledok.sprava !== null && stare.includes(vysledok.sprava))) setVysledok({ druh: 'nic' })
  }
  const [ulozenie, setUlozenie] = useState<{ nazov: string | null } | null>(null)
  // kontajner častí obrazovky – iba v prehliadači (na serveri null). V hodnote kontextu je od prvého vykreslenia
  // v prehliadači rovnaký: keby sa zmenil až po hydratácii, nová hodnota kontextu by prešla celou stránkou a React by
  // obsah stránky, ktorý server ešte len dostreamoval, vykreslil nanovo na klientovi (kolo k21 T). Portál vykreslí
  // obrazovka až po svojej hydratácii (`useAgentObrazovky`).
  const [kontajner] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null
    const k = document.createElement('div')
    k.dataset.rz = 'casti-obrazovky'
    return k
  })

  const poleRef = useRef<HTMLInputElement>(null)
  const drziak = useRef<HTMLDivElement>(null)
  const vratitFokus = useRef(false)
  const nacitanie = useRef<Promise<StavAgenta | null> | null>(null)
  const ovladac = useRef<AbortController | null>(null)
  /** čakajúci návrh AI v obchode (zahodí sa pri novom príkaze alebo písaní) */
  const navrh = useRef<{ id: string; uloha: Promise<string | null>; obsluha: ObsluhaAi | null } | null>(null)
  const sablony = useRef<SablonaMiestnosti[] | null>(null)
  const odpojeny = useRef(false)
  // jeden beh príkazu naraz (kolo k23 a-B5): stráž zastaví druhý ťuk ešte pred prekreslením (dvojťuk, pomalá sieť);
  // stav tlačidla Spustiť nastaví stráž (setter po odpojení nič nespraví)
  const [straz] = useState(() => strazBehu(setBezi))

  useEffect(() => {
    odpojeny.current = false
    return () => {
      odpojeny.current = true
      ovladac.current?.abort()
    }
  }, [])

  // ------------------------------------------------------------------------------------------- otvorenie

  const otvor = useCallback(() => setOtvoreny(true), [])
  const zavri = useCallback(({ fokus = true }: { fokus?: boolean } = {}) => {
    vratitFokus.current = fokus
    setOtvoreny(false)
  }, [])

  useEffect(() => {
    if (otvoreny || !vratitFokus.current) return
    vratitFokus.current = false
    fokusNaTlacidlo()
  }, [otvoreny])

  // zatvorený panel: časti obrazovky sú v skrytom držiaku (ostávajú pripojené – počty a kontroly bežia ďalej)
  useLayoutEffect(() => {
    if (!otvoreny && kontajner && drziak.current && kontajner.parentNode !== drziak.current) drziak.current.appendChild(kontajner)
  }, [otvoreny, kontajner])
  const pripojSlot = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && kontajner && kontajner.parentNode !== el) el.appendChild(kontajner)
    },
    [kontajner],
  )

  useEsc(otvoreny, PRIORITA_ESC.asistent, () => zavri())

  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () => [{ id: 'akcia-agent', tag: '✦', nazov: 'Agent', druh: 'Akcia', kluceHladania: 'príkaz skripty asistent pomoc', odZnakov: 1, ciel: { akcia: () => otvor() } }],
    [otvor],
  )
  usePolozkyPalety(polozkyPalety)

  // ------------------------------------------------------------------------------------------- stav agenta

  const nacitajStav = useCallback(
    (znova = false): Promise<StavAgenta | null> => {
      if (!znova && nacitanie.current) return nacitanie.current
      const p = stavAgenta()
        .then((o) => {
          if (!o.ok) return null
          if (!odpojeny.current) setStav(o.stav)
          return o.stav
        })
        .catch(() => null)
      nacitanie.current = p
      return p
    },
    [],
  )
  useEffect(() => {
    if (otvoreny) void nacitajStav()
  }, [otvoreny, nacitajStav])
  // iná obrazovka (napr. Správa → Agent po úprave skriptov) – pri ďalšom otvorení sa skripty načítajú znova;
  // po prechode, ktorý spustil agent („Otváram …“), sa veta aj príkaz zahodia – na novej obrazovke by boli staré
  useEffect(() => {
    nacitanie.current = null
    if (!poPrechode.current) return
    poPrechode.current = false
    setVysledok({ druh: 'nic' })
    setText('')
  }, [cesta])

  // ------------------------------------------------------------------------------------------- odvodené

  const spusta = stav?.spusta ?? rola !== 'citatel'
  // Čitateľ v odoslanej verzii: vety o prístupe len na čítanie, nie o novej verzii (kolo k21 C5)
  const rezimPrava = rezimAgenta(rezim, rola)
  const prikazAiObrazovky = registracia?.prikazAi ?? null
  const ukazkaObrazovky = registracia?.ukazka ?? null
  const porovnanie = registracia?.porovnanie ?? null
  const skripty = useMemo(() => stav?.skripty ?? [], [stav])
  const ukazkaKonfiguratora = obrazovka === 'skladanie' ? ukazkaObrazovky : null
  const cisloZakazky = stav?.cisloZakazky ?? null
  const bezPrava = vZakazke ? vetaBezPrava(rezimPrava, spusta, novsia) : null
  const lenCitanie = bezPrava !== null
  const praceObrazovky = obrazovka === 'skladanie' && vZakazke ? obsluhaDlazdic : null
  const dlazdiceObrazovky = praceObrazovky?.dlazdice ?? null
  /**
   * rýchle štarty otvoreného konfigurátora: frázy agenta (kolo k17 – „kúpeľňa so sprchou“, „réžia podľa zákazky“) a od
   * kola k19 (S1) všetky štarty – názov z karty je aj frázou („obývačka a spálňa“)
   */
  const startyObrazovky = useMemo(() => (praceObrazovky?.definicia.rychleStarty ?? []).map((x) => ({ id: x.id, nazov: x.nazov, frazy: x.frazy ?? [] })), [praceObrazovky])
  /** pôvodné položky modulu (kolo k19, S2) – riadky bez kľúča konfigurátora v poradí zoznamu, z uloženého stavu obchodu */
  const povodneModulu = useCallback(
    (kod: string) => {
      const s = obchod?.stav()
      const m = s?.rozpocet.moduly.find((x) => x.kod === kod)
      return s && m ? povodnePolozky(m, s.vysledok.moduly[kod]) : []
    },
    [obchod],
  )
  /** položky cenníka dlaždíc otvoreného konfigurátora (kolo k20, B6) – istá zhoda „odober <dlaždica>“ v pôvodných položkách */
  const katalogDlazdic = useMemo(() => (praceObrazovky ? katalogyDlazdic(praceObrazovky.definicia) : null), [praceObrazovky])
  /** súčasti dlaždíc otvoreného konfigurátora (kolo k24, a-B7) – „zmeň penetráciu …“ povie, v ktorej dlaždici je */
  const sucastiObrazovky = useMemo(() => (praceObrazovky && dlazdiceObrazovky ? sucastiDlazdic(praceObrazovky.definicia, dlazdiceObrazovky) : null), [praceObrazovky, dlazdiceObrazovky])
  /** Kontext rozpoznania príkazu: obrazovka, skripty, konfigurátory, šablóny miestností, ciele prechodov a práce Skladania. */
  const kontextPrikazu = useCallback(
    (s: StavAgenta | null): KontextPrikazu => {
      const r = obchod?.stav()
      const moduly = r?.rozpocet.moduly ?? []
      const prvy = r ? (zapnuteKonfiguratory(moduly, r.vysledok.poradieModulov)[0] ?? null) : null
      const povodne = praceObrazovky ? povodneModulu(praceObrazovky.kod) : []
      return {
        obrazovka,
        vZakazke,
        skripty: s?.skripty ?? [],
        konfiguratory: vZakazke ? moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })) : [],
        miestnosti: s?.sablonyMiestnosti ?? [],
        ciele: cielePrechodov(rola, vZakazke ? { prvyKonfigurator: prvy } : null, detailZakazky),
        ...(dlazdiceObrazovky ? { dlazdice: dlazdiceObrazovky } : {}),
        // veci: „pridaj umývadlo do kúpeľne“ – miestnosti otvorenej zákazky (kolo k14)
        ...(dlazdiceObrazovky && r ? { miestnostiZakazky: [...r.rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => ({ kod: m.kod, nazov: m.nazov })) } : {}),
        // kolo k17: otvorený konfigurátor nesúperí so svojimi dlaždicami (J-N1-7), frázy rýchlych štartov (U18)
        ...(praceObrazovky ? { otvoreny: praceObrazovky.kod } : {}),
        ...(startyObrazovky.length > 0 ? { starty: startyObrazovky } : {}),
        // kolo k18 (R1): parametre a voľby dlaždíc pre „zmeň … na …“ – z uloženého stavu obchodu
        ...(praceObrazovky && r
          ? { zmeny: zmenyPrikazu(praceObrazovky.definicia, konfigModulu(r.rozpocet.moduly.find((m) => m.kod === praceObrazovky.kod) ?? { konfig: null }, praceObrazovky.definiciaId)) }
          : {}),
        // kolo k19 (S2): „odober …“ nájde aj pôvodné položky modulu podľa názvu; kolo k20 (B6): najprv podľa položky
        // cenníka dlaždice
        ...(povodne.length > 0 ? { povodne, ...(katalogDlazdic ? { katalogDlazdic } : {}) } : {}),
        ...(sucastiObrazovky && sucastiObrazovky.length > 0 ? { sucasti: sucastiObrazovky } : {}),
      }
    },
    [obchod, obrazovka, vZakazke, rola, detailZakazky, dlazdiceObrazovky, praceObrazovky, startyObrazovky, povodneModulu, katalogDlazdic, sucastiObrazovky],
  )
  // príklad „pridaj <práca>“: skutočná dlaždica otvoreného dynamického konfigurátora, ktorú pravidlo naozaj zapne
  const krokObrazovky = obsluhaDlazdic?.krok ?? null
  const pracaKonfiguratora = useMemo(() => {
    if (!dlazdiceObrazovky) return null
    // najprv dlaždice otvoreného kroku (to, čo používateľ práve vidí), potom ostatné v poradí konfigurátora
    const poradie = [...dlazdiceObrazovky.filter((d) => d.krok === krokObrazovky), ...dlazdiceObrazovky.filter((d) => d.krok !== krokObrazovky)]
    return prikladPrace(poradie, kontextPrikazu(stav))
  }, [dlazdiceObrazovky, krokObrazovky, kontextPrikazu, stav])
  /**
   * Príklady pod poľom: iba pravidlá obrazovky, ktoré tu a pre túto rolu naozaj niečo spravia – skripty firmy sú hneď
   * pod nimi ako čipy časti Skripty a v Ponuke texty pre klienta vlastnou časťou, príklady ich neopakujú (prázdny
   * zoznam = riadok „Napríklad“ sa neukáže).
   */
  // v Skladaní dynamického konfigurátora príklad, na ktorý by sa panel musel spýtať (práca, alebo konfigurátor?), nie je
  const nejednoznacny = useMemo(
    () => (dlazdiceObrazovky ? (p: string) => rozpoznajPrikaz(p, kontextPrikazu(stav)).druh === 'pracaCiKonfigurator' : undefined),
    [dlazdiceObrazovky, kontextPrikazu, stav],
  )
  // „zapni …“ pri už zapnutom konfigurátore by nič nespravilo (kolo k19 C2) – príklady sledujú zapnuté konfigurátory
  const zapnuteKluc = useSyncExternalStore(
    obchod ? obchod.prihlas : bezOdberu,
    () => obchod?.stav().rozpocet.moduly.flatMap((m) => (m.zapnuty ? [m.kod] : [])).join(',') ?? '',
    () => '',
  )
  const prikazPrikladov = useMemo(
    () => (vZakazke ? kontextPrikazu(stav) : undefined),
    // zapnuteKluc: kontext číta stav obchodu – nový pri zapnutí / vypnutí konfigurátora
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vZakazke, kontextPrikazu, stav, zapnuteKluc],
  )
  const priklady = useMemo(
    () =>
      prikladyObrazovky(obrazovka, {
        rola,
        vZakazke,
        ukazkaKonfiguratora,
        cisloZakazky,
        detailZakazky,
        lenCitanie,
        bezTextovPonuky: true,
        pracaKonfiguratora,
        ...(nejednoznacny ? { nejednoznacny } : {}),
        ...(prikazPrikladov ? { prikaz: prikazPrikladov } : {}),
      }),
    [obrazovka, rola, vZakazke, ukazkaKonfiguratora, cisloZakazky, detailZakazky, lenCitanie, pracaKonfiguratora, nejednoznacny, prikazPrikladov],
  )
  // zástupný text môže pomenovať aj skript firmy (prvý príklad obrazovky so skriptmi)
  const zastupny = zastupnyText(
    prikladyObrazovky(obrazovka, {
      rola,
      vZakazke,
      ukazkaKonfiguratora,
      cisloZakazky,
      detailZakazky,
      lenCitanie,
      skripty,
      pracaKonfiguratora,
      ...(nejednoznacny ? { nejednoznacny } : {}),
      ...(prikazPrikladov ? { prikaz: prikazPrikladov } : {}),
    }),
  )
  const poznamkaAi = registracia?.poznamkaAi ?? null
  const pocet = registracia?.pocet ?? 0
  // kolo k20 (B4): výsledok „túto zmenu nespravím“ hovorí to isté ako veta pod poľom – ukáže sa iba jedna (výsledok)
  const zakazane = bezPrava !== null && ((vysledok.druh === 'vety' && vysledok.vety.hlavna === vetaZakazane(rezimPrava, novsia)) || (vysledok.druh === 'neviem' && vysledok.sprava === vetaZakazane(rezimPrava, novsia)))
  const poznamka = zakazane ? null : (bezPrava ?? (vZakazke && obrazovka === 'skladanie' ? poznamkaAi : null))

  // ------------------------------------------------------------------------------------------- úlohy

  const uloha = useCallback(
    (v: Omit<VstupUlohy, 'obrazovka' | 'vZakazke'>): Promise<string | null> =>
      zapisUlohu({ obrazovka, vZakazke, ...v })
        .then((o) => (o.ok ? o.ulohaId : null))
        .catch(() => null),
    [obrazovka, vZakazke],
  )

  /** Čakajúci návrh AI sa pri novom príkaze alebo písaní zahodí (iba z obchodu – rozhodnutie to nie je). */
  const zahodNavrh = useCallback(() => {
    ovladac.current?.abort()
    ovladac.current = null
    if (navrh.current && obchod) obchod.zamietniNavrh(navrh.current.id)
    navrh.current = null
  }, [obchod])

  const nastavText = useCallback(
    (t: string) => {
      setText(t)
      if (vysledok.druh === 'nic') return
      zahodNavrh()
      setVysledok({ druh: 'nic' })
    },
    [vysledok.druh, zahodNavrh],
  )

  /**
   * Po čine panela (kolo k23 a-B5): keď zmenil zákazku (nový krok histórie oproti `pred`), pole sa vyprázdni – dvojťuk
   * ani Enter ten istý príkaz nezopakujú – a príkaz ostane vo vete výsledku bez AI. Bez zmeny (otázka čipmi, „Nič sa
   * nezmenilo“, návrh AI) ostáva text v poli na úpravu.
   */
  const poVykonani = useCallback(
    (pred: number | null, prikaz: string | null) => {
      if (!obchod || odpojeny.current || !poBehuPrikazu(pred, obchod.poslednyKrok()).vyprazdnit) return
      setText('')
      if (prikaz) setVysledok((v) => (v.druh === 'vety' && !v.ai ? { ...v, prikaz } : v))
    },
    [obchod],
  )

  /** Zatvorí panel na mobile (prechod na inú obrazovku – panel by ju prekryl). */
  const zavriNaMobile = useCallback(() => {
    if (modalny) zavri({ fokus: false })
  }, [modalny, zavri])

  const neviem = useCallback(
    (sprava: string | null, kopia: string[] = priklady) => {
      setVysledok({ druh: 'neviem', sprava, priklady: kopia })
    },
    [priklady],
  )

  /**
   * Stav konfigurátorov, ktoré definícia iba číta (prepojenie 05 na plávajúcu podlahu 01, kolo k16) – z uloženého
   * stavu obchodu; obrazovka ho do akcií nemusí dať (`KontextAkcie.ine`).
   */
  const ineZakazky = useCallback(
    (def: DefiniciaKonfiguratora): Readonly<Record<string, ZdrojPrac>> | undefined => {
      const kody = modulyNaCitanie(def)
      return obchod && kody.length > 0 ? zdrojeGenerovania(obchod.stav().rozpocet, definicie, def, kody) : undefined
    },
    [obchod, definicie],
  )

  /**
   * Obsah ostatných konfigurátorov zákazky pre väzby dlaždíc (kolo k17, U11 – štart „Podľa zákazky“, doplnenie): zo
   * stavu obchodu; obrazovka ho do akcií dať nemusí (`KontextAkcie.obsah`). Definícia bez väzieb = undefined.
   */
  const obsahZakazky = useCallback(
    (def: DefiniciaKonfiguratora): ObsahZakazky | undefined => (obchod && modulyVazieb(def).length > 0 ? obsahDefinicie(obchod.stav().rozpocet, def) : undefined),
    [obchod],
  )

  /** Kontext akcií obrazovky doplnený o stav iných konfigurátorov a obsah zákazky (ak ho obrazovka nedala). */
  const sKontextom = useCallback(
    (k: KontextAkcie, def: DefiniciaKonfiguratora): KontextAkcie => {
      const ine = k.ine ?? ineZakazky(def)
      const obsah = k.obsah ?? obsahZakazky(def)
      return { ...k, ...(ine ? { ine } : {}), ...(obsah ? { obsah } : {}) }
    },
    [ineZakazky, obsahZakazky],
  )

  // ------------------------------------------------------------------------------------------- vykonanie

  /** Zmena zákazky z pravidla (konfigurátory, miestnosti): jedna dávka cez obchod = jedno Vrátiť. */
  const vykonajPravidlo = useCallback(
    (operacie: Operacia[], v: VetyVysledku, text: string) => {
      if (!obchod) return
      const r = obchod.vykonaj(operacie)
      if (!r.ok) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(r.chyba), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      setVysledok({ druh: 'vety', ai: false, ton: 'ok', vety: v, vratit: obchod.poslednyKrok() })
      void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
    },
    [obchod, uloha],
  )

  const spustiSkript = useCallback(
    async (id: string, nazov: string, text = '') => {
      if (!obchod || !vZakazke) {
        if (obrazovka === 'zakazky') {
          // dialóg Nová zákazka je modálny – panel by za ním ostal so starou vetou
          setVysledok({ druh: 'nic' })
          setText('')
          zavri({ fokus: false })
          router.push(`${TRASY.novaZakazka}&skript=${encodeURIComponent(id)}`)
          return
        }
        setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(vetaMimoZakazky('skript')), vratit: null })
        return
      }
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      setVysledok({ druh: 'bezi', ai: false, text: `Spúšťam skript „${nazov}“…`, priebeh: '' })
      await obchod.cakajNaUlozenie()
      let o: Awaited<ReturnType<typeof spustiSkriptAkcia>>
      try {
        o = await spustiSkriptAkcia(id, { obrazovka, text })
      } catch {
        o = { ok: false, dovod: 'chyba', sprava: HLASKY.chyba } as Awaited<ReturnType<typeof spustiSkriptAkcia>>
      }
      if (odpojeny.current) return
      if (!o.ok) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(o.sprava), vratit: null })
        return
      }
      if (o.operacie.length === 0) {
        setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: o.vety, vratit: null })
        return
      }
      const v = obchod.vykonaj(o.operacie)
      if (!v.ok) {
        void oznacUlohu(o.ulohaId, 'chyba').catch(() => {})
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(`Skript „${o.nazov}“ sa nepodarilo použiť: ${v.chyba}`), vratit: null })
        return
      }
      setVysledok({ druh: 'vety', ai: false, ton: 'ok', vety: o.vety, vratit: obchod.poslednyKrok() })
    },
    [obchod, vZakazke, obrazovka, router, zavri, bezPrava, rezimPrava, novsia],
  )

  /** Príkaz s AI (alebo cieľový príkaz poradcu bez AI) cez obsluhu obrazovky; výsledok ako v Skladaní. */
  const spustiAi = useCallback(
    async (text: string, obsluha: ObsluhaAi | null, ciel: boolean) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = new AbortController()
      ovladac.current = o
      const kod = obsluha?.kod ?? null
      setVysledok({ druh: 'ai', ai: !ciel, prikaz: text, stav: prikazReducer({ druh: 'nic' }, { typ: 'spusti' }), kod })
      // model počas behu navrhoval zmenu (navrhovací nástroj) – odpoveď bez návrhu potom povie, že sa nič nezmenilo (kolo k19 B8)
      let navrhoval = false
      const priebeh = (u: UdalostPrikazu) => {
        if (o.signal.aborted || odpojeny.current) return
        if (u.typ === 'nastroj' && jeNavrhovyNastroj(u.nazov)) navrhoval = true
        setVysledok((s) => (s.druh === 'ai' ? { ...s, stav: prikazReducer(s.stav, { typ: 'udalost', udalost: u }) } : s))
      }
      let v: VysledokPrikazu | ChybaPrikazuAi | null
      try {
        await obchod.cakajNaUlozenie()
        if (o.signal.aborted) return
        v = obsluha ? await obsluha.spusti(text, { signal: o.signal, priebeh }) : await spustiAiAgenta(text, { signal: o.signal, priebeh, obrazovka })
      } catch {
        v = o.signal.aborted ? null : { stav: 'chyba', sprava: HLASKY.chyba }
        if (o.signal.aborted) return
      } finally {
        if (ovladac.current === o) ovladac.current = null
      }
      if (o.signal.aborted || odpojeny.current) return
      if (v === null) {
        neviem(null)
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      if (v.stav === 'navrh') {
        const n = v.navrh
        const pridany = obchod.pridajNavrh({ id: n.id, zdroj: 'ai', nazov: n.nazov, operacie: n.operacie })
        if (pridany.ok) navrh.current = { id: n.id, uloha: uloha({ druh: v.ai ? 'ai' : 'pravidlo', vysledok: 'navrh', text, aiNavrhId: n.id }), obsluha }
        setVysledok({ druh: 'ai', ai: v.ai, prikaz: text, stav: prikazReducer({ druh: 'bezi', stav: '', text: '' }, { typ: 'vysledok', vysledok: v, chybaObchodu: pridany.ok ? null : pridany.chyba }), kod: n.modul ?? kod })
        return
      }
      if (v.stav === 'nerozpoznany') {
        neviem(null)
        void uloha({ druh: ciel ? 'pravidlo' : 'ai', vysledok: 'nic', text })
        return
      }
      if (jeBezAi(v)) {
        // aj v Skladaní (poradca) tá istá veta ako agent: skripty firmy a pravidlá bez AI fungujú ďalej (kolo k12)
        neviem(bezAiAgenta(v.sprava))
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      if (v.stav === 'odpoved') {
        setVysledok({ druh: 'vety', ai: true, ton: 'tichy', vety: vetyOdpovedeAi(v.text, navrhoval), vratit: null })
        void uloha({ druh: 'ai', vysledok: 'hotovo', text })
        return
      }
      setVysledok({ druh: 'vety', ai: !ciel, ton: 'upozornenie', vety: vety(v.sprava), vratit: null })
      void uloha({ druh: ciel ? 'pravidlo' : 'ai', vysledok: 'chyba', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obrazovka, neviem, uloha],
  )

  /** Text pre klienta v Ponuke: text ponuky a e-mail cez `/api/ai/generuj` (stream), zhrnutie zmien bez AI. */
  const spustiText = useCallback(
    async (typ: TypTextu, text: string) => {
      const nazov = NAZOV_TEXTU[typ]
      if (!spusta) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Texty pre klienta pripravuje správca a rozpočtár.'), vratit: null })
        return
      }
      if (typ === 'zhrnutie_zmien') {
        const p = porovnanie
        if (!p) {
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety('Zhrnutie zmien porovná dve verzie – zákazka má zatiaľ jednu.'), vratit: null })
          return
        }
        setVysledok({ druh: 'bezi', ai: false, text: 'Porovnávam verzie…', priebeh: '' })
        await obchod?.cakajNaUlozenie()
        const o = await porovnajVerzie(p.stara.id, p.nova.id).catch(() => null)
        if (odpojeny.current) return
        if (!o || !o.ok) {
          setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(o?.sprava ?? HLASKY.chyba), vratit: null })
          return
        }
        setVysledok({ druh: 'text', ai: false, nazov, text: textZhrnutiaZmien(pohladPorovnania(o.porovnanie), { stara: p.stara.nazov, nova: p.nova.nazov }) })
        void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
        return
      }
      const o = new AbortController()
      ovladac.current = o
      setVysledok({ druh: 'bezi', ai: true, text: `Píšem: ${nazov}…`, priebeh: '' })
      let v: VysledokGenerovania | null = null
      try {
        await obchod?.cakajNaUlozenie()
        const odpoved = await fetch('/api/ai/generuj', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ typ }), signal: o.signal })
        let priebezny = ''
        for await (const u of citajStreamAi<VysledokGenerovania>(odpoved)) {
          if (o.signal.aborted || odpojeny.current) return
          if (u.typ === 'text') {
            priebezny += u.text
            setVysledok({ druh: 'bezi', ai: true, text: `Píšem: ${nazov}…`, priebeh: priebezny })
          } else if (u.typ === 'vysledok') v = u.vysledok
          else if (u.typ === 'chyba') v = { stav: 'chyba', sprava: u.sprava }
        }
      } catch {
        if (o.signal.aborted) return
        v = { stav: 'chyba', sprava: HLASKY.chyba }
      } finally {
        if (ovladac.current === o) ovladac.current = null
      }
      if (odpojeny.current) return
      if (v?.stav === 'ok') {
        setVysledok({ druh: 'text', ai: v.ai, nazov, text: v.text })
        void uloha({ druh: v.ai ? 'ai' : 'pravidlo', vysledok: 'hotovo', text })
        return
      }
      setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(v?.sprava ?? HLASKY.chyba), vratit: null })
      void uloha({ druh: 'ai', vysledok: v && v.stav !== 'chyba' ? 'nic' : 'chyba', text })
    },
    [spusta, porovnanie, obchod, uloha],
  )

  /**
   * Karty volieb z príkazu (kolo k16, docs/KONFIGURATOR-PODLAHA.md §8.1): s miestnosťami jedna zmena volieb ako klik
   * (spolu s ostatnými časťami príkazu – veci, dlaždice), veta slovami s Vrátiť; jediná karta bez miestnosti = otázka
   * čipmi (miestnosti zákazky, návrhy „Naraz:“) – čip zopakuje príkaz a musí pravidlom prejsť; nič sa nehádá.
   */
  const vykonajKarty = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'dlazdice' }>, text: string, o: ObsluhaDlazdic) => {
      if (!obchod) return
      const uprav = o.uprav
      if (!uprav) {
        neviem(null)
        return
      }
      const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
      const karty = r.karty ?? []
      // karta z plôch práce (09, kolo k17) bez miestnosti dostane voľné plochy – nepýta sa
      const bez = karty.filter((x) => x.miestnosti === null && !o.dlazdice.find((d) => d.id === x.id)?.plochy)
      const ostatne = r.zapnut.length + r.uzZapnute.length + (r.kusy?.length ?? 0) + r.nejasne.length + r.nenajdene.length + (r.bezMiesta?.length ?? 0)
      const ine = ineZakazky(o.definicia)
      const prva = bez[0]
      if (prva && bez.length === karty.length && karty.length === 1 && ostatne === 0) {
        if (miestnosti.length === 0) {
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety('Zákazka zatiaľ nemá miestnosti – najprv ich pridajte (napríklad „obývačka 4x5“).'), vratit: null })
          void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
          return
        }
        const d = o.dlazdice.find((x) => x.id === prva.id)
        const dl = najdiDlazdicu(o.definicia, prva.id)
        const volby = d?.karty?.volby ?? []
        const ta = volby.find((v) => v.id === prva.volba)
        const ina = (kod: string) => volby.find((v) => v.id !== prva.volba && v.kody.includes(kod))
        const q = otazkaKarty(
          prva.cast,
          miestnosti.map((m) => {
            const x = ina(m.kod)
            return { kod: m.kod, nazov: m.nazov, ina: x ? (x.kratko ?? x.nazov) : null, uz: ta?.kody.includes(m.kod) ?? false }
          }),
          (dl?.navrhyMiestnosti ?? []).map((n) => {
            const kody = dl ? kodyNavrhuMiestnosti({ miestnosti, ine }, dl, n) : []
            return { id: n.id, text: n.text, pocet: kody.some((kod) => !ta?.kody.includes(kod)) ? kody.length : 0 }
          }),
        )
        // čip musí pravidlom naozaj prejsť ako tá istá karta do tej miestnosti / toho návrhu
        const k = kontextPrikazu(stav)
        const prejde = (prikaz: string, kluc: string) => {
          const x = rozpoznajPrikaz(prikaz, k)
          if (x.druh !== 'dlazdice' || x.zapnut.length + x.uzZapnute.length + x.nejasne.length + x.nenajdene.length + (x.kusy?.length ?? 0) + (x.bezMiesta?.length ?? 0) > 0) return false
          const [y, ...dalsie] = x.karty ?? []
          if (!y || dalsie.length > 0 || y.id !== prva.id || y.volba !== prva.volba) return false
          return kluc.startsWith('naraz:') ? !!y.miestnosti && typeof y.miestnosti === 'object' && 'naraz' in y.miestnosti && `naraz:${y.miestnosti.naraz}` === kluc : Array.isArray(y.miestnosti) && y.miestnosti.join(',') === kluc
        }
        const volbyKarty = q.volby.flatMap((x) => {
          const prikaz = x.prikazy.find((p) => prejde(p, x.kluc))
          return prikaz ? [{ kluc: x.kluc, nazov: x.nazov, akcia: { druh: 'prikaz' as const, text: prikaz } }] : []
        })
        // kolo k22 (B2): otázka bez volieb sa nikdy neukáže – veta, čo napísať
        if (volbyKarty.length === 0) setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(vetaKartyBezMiesta(prva.cast, miestnosti)), vratit: null })
        else setVysledok({ druh: 'volby', ai: false, text: q.text, volby: volbyKarty })
        return
      }
      const drz: { x: VysledokPrikazuPrac | null; y: VysledokKarietPrikazu | null } = { x: null, y: null }
      const vysledokUpravy = uprav((k, konfig) => {
        const kk: KontextAkcie = { ...k, ...(k.ine ?? ine ? { ine: k.ine ?? ine } : {}) }
        let c = konfig
        let ukaz: { dlazdica: string; vyskyt: string } | null = null
        if (r.zapnut.length + (r.kusy?.length ?? 0) + (r.nastavit?.length ?? 0) > 0) {
          const x = pridajZPrikazu(kk, c, { zapnut: r.zapnut, kusy: r.kusy ?? [], ...(r.nastavit ? { nastavit: r.nastavit } : {}) })
          drz.x = x
          c = x.konfig
          ukaz = x.ukaz
        }
        const y = pridajKartyZPrikazu(kk, c, karty)
        drz.y = y
        return y.konfig === konfig ? null : { konfig: y.konfig, ukaz: y.ukaz ?? ukaz }
      })
      if (vysledokUpravy === 'chyba' || drz.y === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      const dlKariet = najdiDlazdicu(o.definicia, karty[0]?.id ?? '')
      const vk = vetyKariet(drz.y, miestnosti, dlKariet ? vetaBezPrepojenia(o.definicia, dlKariet.id) : null)
      const prazdne = { zapnute: [], kusy: [], veci: [], nerozdelene: [], chyby: [], ponechane: [] }
      const vv = vetyVeci(drz.x ?? prazdne, r, o.dlazdice, miestnosti, o.definicia.texty.inde ?? 'Inde')
      // kolo k22 (C4): dlaždica, ktorá sa neráta po miestnostiach, s miestnosťou v príkaze
      const xp = drz.x
      const vn = vetyNeratanych(r.bezMiestnosti, o.dlazdice, (id) => (xp && (xp.zapnute.includes(id) || (xp.nastavene ?? []).some((y) => y.id === id && y.pred === null)) ? mnozstvoBezMiestnosti(o.definicia, drz.y?.konfig ?? xp.konfig, id) : null))
      // kolo k22 (k21 B11): „pridaj laminát do izieb“ vynechá ručnú miestnosť bez druhu – povie to ako štart
      const bd = vetaBezDruhuPrikazu(o.definicia, r.kusy ?? [], xp?.veci ?? [], drz.y.karty, miestnosti, o.sablony)
      const casti = [
        ...(vk.hlavna === 'Nič sa nezmenilo.' ? [] : [vk.hlavna, ...vk.dalsie]),
        ...(vv.hlavna === 'Nič sa nezmenilo.' ? [] : [vv.hlavna, ...vv.dalsie]),
        ...vn,
        ...(bd ? [bd] : []),
        ...bez.map((x) => vetaKartyBezMiesta(x.cast, miestnosti)),
      ]
      const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
      const ulozene = vysledokUpravy === 'ulozene'
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: { hlavna, dalsie, preskocene: [] }, vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
    },
    [obchod, neviem, ineZakazky, kontextPrikazu, stav, uloha],
  )

  /**
   * „podlaha ako pokládka“ (kolo k16) a tlačidlo súvislosti prepojenia: to isté ako pás návrhu z iného konfigurátora
   * (`pridajPodlaPrepojenia`) – jedna zmena volieb, jedno Vrátiť; nič na pridanie = veta prečo (iný konfigurátor nič
   * nemá / všetky tie miestnosti už podlahu majú).
   */
  const vykonajPrepojenie = useCallback(
    (dlazdica: string, text: string, krok?: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      const dl = o ? najdiDlazdicu(o.definicia, dlazdica) : null
      if (!o?.uprav || !dl?.prepojenie) {
        neviem(null)
        return
      }
      const ine = ineZakazky(o.definicia)
      // zdroj bez tej veci, ale s pôvodnými položkami (staršia zákazka): pravdivá veta namiesto „zatiaľ nie je nič“ (fáza C k19)
      const povodneIne = new Set(obchod.stav().rozpocet.moduly.filter((m) => m.kod !== o.kod && m.polozky.some((p) => p.konfigKluc === null)).map((m) => m.kod))
      const bezPrepojenia = (id: string) => {
        const x = najdiDlazdicu(o.definicia, id)
        return (x && vetaPrepojeniaPriPovodnych(x, ine, povodneIne)) ?? vetaBezPrepojenia(o.definicia, id)
      }
      // vec bez kariet (kolo k17, U4): pás prepojenia za krok – „predmety podľa zdravotechniky“; tlačidlo súvislosti
      // (bez kroku) pridá iba svoju dlaždicu
      if (krok !== undefined || (!dl.kartyVolieb && dl.mnozstvo.druh === 'kusyVMiestnostiach')) {
        const drz: { v: PridaneZPrepojeniaKroku | null } = { v: null }
        const vysledokUpravy = o.uprav((k, konfig) => {
          const x = krok !== undefined ? pridajPodlaPrepojeniaKroku(k, konfig, krok, k.ine ?? ine) : (() => {
            const y = pridajPodlaPrepojenia(k, konfig, dl.id, k.ine ?? ine)
            return { konfig: y.konfig, pridane: y.pridane.length > 0 ? [{ dlazdica: dl.id, pridane: y.pridane }] : [] }
          })()
          drz.v = x.pridane
          const posledny = x.pridane.at(-1)
          const vyskyt = posledny?.pridane.at(-1)?.vyskyt
          return posledny && vyskyt ? { konfig: x.konfig, ukaz: { dlazdica: posledny.dlazdica, vyskyt } } : null
        })
        if (vysledokUpravy === 'chyba' || drz.v === null) {
          setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
          void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
          return
        }
        const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
        const nazov = (id: string) => najdiDlazdicu(o.definicia, id)?.nazov ?? id
        // nič na pridanie: iný konfigurátor nemá nič pre žiadnu dlaždicu kroku, alebo tu už všetko je
        const dlazdiceKroku = krok !== undefined ? (o.definicia.kroky.find((x) => x.id === krok)?.dlazdice ?? []) : [dl]
        const maCo = dlazdiceKroku.some((x) => x.prepojenie && vyskytySPrepojenia(x, ine, miestnosti).length > 0)
        // karty (09 plochy, 10 svietidlá): názov karty podľa voľby skupiny; inak názov dlaždice
        const nazovSkupiny = (dlazdica: string, volba: string) => o.dlazdice.find((x) => x.id === dlazdica)?.karty?.volby.find((y) => y.id === volba)?.nazov ?? nazov(dlazdica)
        const v = vetyPrepojeniaVeci(
          drz.v.flatMap((x) => x.pridane.map((p) => ({ nazov: nazovSkupiny(x.dlazdica, p.volba), pridane: [p] }))),
          miestnosti,
          { bezPrepojenia: bezPrepojenia(dl.id), inde: o.definicia.texty.inde ?? 'Inde' },
          drz.v.length > 0 ? null : maCo ? 'vsetkyMaju' : 'bezPrepojenia',
        )
        const ulozene = vysledokUpravy === 'ulozene'
        setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: v, vratit: ulozene ? obchod.poslednyKrok() : null })
        void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
        return
      }
      const drz: { v: { pridane: PridaneZPrepojenia[] } | null } = { v: null }
      const vysledokUpravy = o.uprav((k, konfig) => {
        const x = pridajPodlaPrepojenia(k, konfig, dl.id, k.ine ?? ine)
        drz.v = x
        const posledny = x.pridane.at(-1)
        return posledny ? { konfig: x.konfig, ukaz: { dlazdica: dl.id, vyskyt: posledny.vyskyt } } : null
      })
      if (vysledokUpravy === 'chyba' || drz.v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
      const volby = o.dlazdice.find((x) => x.id === dl.id)?.karty?.volby ?? []
      const pridane = drz.v.pridane.map((p) => ({ nazov: volby.find((v) => v.id === p.volba)?.nazov ?? p.volba, kody: p.kody }))
      const dovod = pridane.length > 0 ? null : vyskytySPrepojenia(dl, ine, miestnosti).length === 0 ? 'bezPrepojenia' : 'vsetkyMaju'
      const uvod = dl.navrhyMiestnosti?.find((n) => n.vyber.druh === 'podlaPrepojenia')?.text ?? null
      const v = vetyPrepojenia(pridane, miestnosti, { uvod, veta: dl.prepojenie.veta, bezPrepojenia: bezPrepojenia(dl.id) }, dovod)
      const ulozene = vysledokUpravy === 'ulozene'
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: v, vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, ineZakazky, uloha],
  )

  /**
   * Fráza rýchleho štartu (kolo k17, U18 – „kúpeľňa so sprchou“, „réžia podľa zákazky“): to isté ako klik na štart
   * (`pridajZoStartu` – iba pridáva, jedno Vrátiť). Štart „Podľa zákazky“ v konfigurátore, ktorý už niečo má, = pás
   * doplnenia (`startDoplnenia` – iba dlaždice, ktoré zákazka potrebuje a konfigurátor ešte nemá).
   */
  const vykonajStart = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'start' }> | null, text: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      // null = pás doplnenia (čin „Doplniť“ súvislosti zákazky) – ako štart „Podľa zákazky“ v module, ktorý niečo má
      const s = r === null ? { id: 'doplnenie', nazov: '', ikona: '', vyskyty: [], podlaZakazky: true as const } : o?.definicia.rychleStarty.find((x) => x.id === r.start)
      if (!o?.uprav || !s) {
        neviem(null)
        return
      }
      const drz: { v: VysledokPridaniaZoStartu | null; obsah: ObsahZakazky | undefined; nepridane: string | null; uz: string[]; druh: ChybaDruhu | null } = { v: null, obsah: undefined, nepridane: null, uz: [], druh: null }
      const vysledokUpravy = o.uprav((k0, konfig) => {
        const k = sKontextom(k0, o.definicia)
        drz.obsah = k.obsah
        const maNieco = Object.values(konfig.dlazdice).some((x) => x.zapnuta && x.vyskyty.length > 0)
        const start = s.podlaZakazky && (maNieco || r === null) ? (k.obsah ? startDoplnenia(k.definicia, konfig, k.obsah) : null) : s
        if (start === null) {
          drz.v = { konfig, pridane: [], preskocene: [] }
          return null
        }
        const x = pridajZoStartu(k.definicia, start, konfig, k.miestnosti, k.vypocet, k.noveId, k.zdroje, k.ine, k.obsah)
        drz.v = x
        // čo štart nepridá a prečo – tie isté slová ako karta štartu a oznam po ťuku (kolo k18 R3); pás doplnenia nie
        if (r !== null) {
          // iné konfigurátory s pôvodnými položkami – tá istá veta ako karta (fáza C k19)
          const povodneIne = new Set(obchod.stav().rozpocet.moduly.filter((m) => m.kod !== o.kod && m.polozky.some((p) => p.konfigKluc === null)).map((m) => m.kod))
          const np = nepridaneZoStartu({ definicia: k.definicia, konfig, miestnosti: k.miestnosti, vypocet: k.vypocet, zdroje: k.zdroje, ine: k.ine, obsah: k.obsah, sablony: o.sablony, povodneIne }, start, x)
          const n = vetyNepridania(np, start, 'po')
          drz.nepridane = n.nepridane !== null ? `${n.nepridane}.` : n.nedostupny
          // zapnuté karty prepojenia, ktorým štart nič nepridal (Dlažba, Obklad po „kúpeľňa s vaňou“) – „Už sú
          // v zákazke“, nie „Nepridané“ (kolo k19 A3, fáza C)
          drz.uz = np.uz.map((d) => d.nazov)
          // miestnosti rovnakého druhu bez vecí prvej – čin „Pridať to isté“ ako oznam po ťuku na kartu (fáza C k24)
          if (x.pridane.length > 0) drz.druh = chybajuceVDruhu(k.definicia, x.konfig, k.miestnosti)
        }
        const prvy = x.pridane[0]
        const vyskyt = prvy ? x.konfig.dlazdice[prvy.dlazdica]?.vyskyty[0]?.id : undefined
        return prvy ? { konfig: x.konfig, ukaz: vyskyt ? { dlazdica: prvy.dlazdica, vyskyt, rozbalit: false } : null } : null
      })
      if (vysledokUpravy === 'chyba' || drz.v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      const v = drz.v
      const po = obchod.stav().rozpocet.moduly.find((m) => m.kod === o.kod)?.konfig
      const pridane = v.pridane.map((x) => {
        const dl = najdiDlazdicu(o.definicia, x.dlazdica)
        const v0 = ((vysledokUpravy === 'ulozene' ? po : v.konfig)?.dlazdice[x.dlazdica]?.vyskyty ?? [])[0]
        // dlaždica na kusy s MJ inou než ks („Osádzanie okien (2 hod)“) – kusy jej výskytu zo štartu
        const mnozstvo = dl && v0 && dl.mnozstvo.druh === 'kusy' && dl.mj !== 'ks' && x.vyskyty === 1 ? `${fcislo(v0.kusy ?? dl.mnozstvo.predvolene, 0, 2)}${NB}${dl.mj}` : null
        return { nazov: dl?.nazov ?? x.dlazdica, mnozstvo }
      })
      const zdroje: string[] = []
      for (const x of v.pridane) {
        const vazba = najdiDlazdicu(o.definicia, x.dlazdica)?.kZakazke
        for (const z of vazba && drz.obsah ? platiVazba(vazba, drz.obsah).zdroje : []) if (!zdroje.includes(z.co)) zdroje.push(z.co)
      }
      const vv = vetyStartu(
        {
          pridane,
          uz: [...new Set([...v.preskocene.filter((x) => x.dovod === 'zapnuta').map((x) => x.dlazdica.nazov), ...drz.uz])],
          bezMiesta: v.preskocene.flatMap((x) => (x.dovod === 'bezMiesta' ? [{ nazov: x.dlazdica.nazov, miesto: x.miesto }] : [])),
          zdroje: s.podlaZakazky ? zdroje : [],
          nepridane: drz.nepridane,
        },
        s.podlaZakazky === true,
      )
      const ulozene = vysledokUpravy === 'ulozene'
      // modul s pôvodnými položkami: ten istý dovetok ako oznam po kliku na štart (kolo k19 A1, fáza C)
      const stavPo = obchod.stav()
      const modulPo = stavPo.rozpocet.moduly.find((m) => m.kod === o.kod)
      const vmPo = stavPo.vysledok.moduly[o.kod]
      const povodne = modulPo && vmPo && pridane.length > 0 ? povodneModuluPohladu(modulPo.polozky, vmPo) : null
      // „Pridať to isté aj do …“ – jedna zmena s Vrátiť (pridajToIste nedá nič tam, kde už vec je)
      const ch = ulozene ? drz.druh : null
      const cin = ch
        ? {
            text: tlacidloDruhu(ch),
            onClick: () => {
              const u = o.uprav?.((_k, konfig) => ({ konfig: pridajToIste(konfig, ch), ukaz: null }))
              if (u === 'ulozene') setVysledok({ druh: 'vety', ai: false, ton: 'ok', vety: vety(`${oznamDruhu(ch)}.`), vratit: obchod.poslednyKrok() })
            },
          }
        : null
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: povodne ? { ...vv, dalsie: [...vv.dalsie, vetaPovodnychOznamu(povodne)] } : vv, vratit: ulozene ? obchod.poslednyKrok() : null, ...(cin ? { cin } : {}) })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, sKontextom, uloha],
  )

  /** „pridaj podložku a lišty“ (kolo k16): to isté ako klik na odporúčanie kroku („Pridať všetky tri“) – iba pridáva. */
  const vykonajOdporucanie = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'odporucanie' }>, text: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      const odp = o?.definicia.kroky.find((x) => x.id === r.krok)?.odporucania.find((x) => x.dlazdica === r.dlazdica)
      if (!o?.uprav || !odp) {
        neviem(null)
        return
      }
      const ine = ineZakazky(o.definicia)
      const start = startZOdporucania(odp)
      const drz: { v: VysledokPridaniaZoStartu | null } = { v: null }
      const vysledokUpravy = o.uprav((k, konfig) => {
        const x = pridajZoStartu(k.definicia, start, konfig, k.miestnosti, k.vypocet, k.noveId, k.zdroje, k.ine ?? ine)
        drz.v = x
        const prvy = x.pridane[0]
        const vyskyt = prvy ? x.konfig.dlazdice[prvy.dlazdica]?.vyskyty[0]?.id : undefined
        return prvy ? { konfig: x.konfig, ukaz: vyskyt ? { dlazdica: prvy.dlazdica, vyskyt } : null } : null
      })
      if (vysledokUpravy === 'chyba' || drz.v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      const nazov = (id: string) => najdiDlazdicu(o.definicia, id)?.nazov ?? id
      const v = vetyOdporucania(
        drz.v.pridane.map((x) => nazov(x.dlazdica)),
        drz.v.preskocene.filter((x) => x.dovod === 'zapnuta').map((x) => x.dlazdica.nazov),
      )
      const ulozene = vysledokUpravy === 'ulozene'
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: v, vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, ineZakazky, uloha],
  )

  /** Práce dynamického konfigurátora: zapne dlaždice ako klik (jedna dávka, jedno Vrátiť) a povie, čo pribudlo. */
  const vykonajDlazdice = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'dlazdice' }>, text: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      if (!o) {
        neviem(null)
        return
      }
      // iba nejasná časť („zárubňu“ = Oceľové zárubne aj Vchodové dvere so zárubňou) → výber čipmi, nič sa nehádá
      const nejasna = r.nejasne[0]
      if (r.zapnut.length === 0 && r.uzZapnute.length === 0 && (r.kusy?.length ?? 0) === 0 && nejasna && r.nejasne.length === 1 && r.nenajdene.length === 0) {
        // kolo k22 (A3): počet a číslo s jednotkou ostanú pri čipe („pridaj 2 hodiny Murárske práce“) – čip musí pravidlom
        // prejsť ako tá jedna práca, inak zapne prácu ako klik (ako doteraz)
        const kp = kontextPrikazu(stav)
        const sCislom = (d: DlazdicaPrikazu): string | null => {
          if (!nejasna.pred && !nejasna.za) return null
          const prikaz = ['pridaj', nejasna.pred, d.nazov, nejasna.za].filter(Boolean).join(' ')
          const x = rozpoznajPrikaz(prikaz, kp)
          if (x.druh !== 'dlazdice' || x.nejasne.length + x.nenajdene.length > 0) return null
          const ids = [...x.zapnut, ...x.uzZapnute, ...(x.kusy ?? []).map((y) => y.id), ...(x.nastavit ?? []).map((y) => y.id)]
          return ids.length > 0 && ids.every((id) => id === d.id) ? prikaz : null
        }
        setVysledok({
          druh: 'volby',
          ai: false,
          text: `Ktorú prácu myslíte pri „${nejasna.cast}“?`,
          volby: nejasna.ids.flatMap((id) => {
            const d = o.dlazdice.find((x) => x.id === id)
            if (!d) return []
            const prikaz = sCislom(d)
            return [{ kluc: id, nazov: d.nazov, popis: d.krok, akcia: { druh: 'dlazdica' as const, id, nazov: d.nazov, ...(prikaz ? { text: prikaz } : {}) } }]
          }),
        })
        return
      }
      // karty volieb (kolo k16, „pridaj laminát do obývačky a spálne“): karta ako klik, miestnosti / „Naraz:“ (presun
      // z inej podlahy povie veta); karta bez miestnosti sa nehádá – otázka čipmi miestností a návrhov „Naraz:“
      if ((r.karty?.length ?? 0) > 0) {
        vykonajKarty(r, text, o)
        return
      }
      // vec bez miesta bez miestnosti (kolo k15, „pridaj 4 zásuvky“): iba ona → otázka čipmi miestností zákazky + „Inde“,
      // čip zopakuje príkaz s miestnosťou; nič sa nehádá ani nemení (s ďalšími časťami ich vykoná a pri nej povie vetu)
      const bezMiesta = r.bezMiesta ?? []
      if (bezMiesta.length > 0 && r.zapnut.length + r.uzZapnute.length + (r.kusy?.length ?? 0) + r.nejasne.length + r.nenajdene.length === 0) {
        const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
        const casti = zoznam(bezMiesta.map((b) => b.cast))
        const q = otazkaMiesta(casti, casti, miestnosti, o.definicia.texty.inde ?? 'Inde')
        // čip musí pravidlom naozaj prejsť ako tie isté veci do tej miestnosti (rovnaké názvy miestností by sa nerozlíšili)
        const k = kontextPrikazu(stav)
        const prejde = (prikaz: string, kluc: string) => {
          const x = rozpoznajPrikaz(prikaz, k)
          if (x.druh !== 'dlazdice' || x.zapnut.length + x.nejasne.length + x.nenajdene.length + (x.bezMiesta?.length ?? 0) > 0) return false
          const kusy = x.kusy ?? []
          return kusy.length === bezMiesta.length && kusy.every((y) => (kluc === 'inde' ? y.miestnosti === 'inde' : Array.isArray(y.miestnosti) && y.miestnosti.length === 1 && y.miestnosti[0] === kluc))
        }
        const volby = q.volby.filter((x) => prejde(x.prikaz, x.kluc)).map((x) => ({ kluc: x.kluc, nazov: x.nazov, akcia: { druh: 'prikaz' as const, text: x.prikaz } }))
        // kolo k22 (B2): otázka bez volieb sa nikdy neukáže – veta, čo napísať
        if (volby.length === 0) setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(vetaBezMiesta(casti, miestnosti)), vratit: null })
        else setVysledok({ druh: 'volby', ai: false, text: q.text, volby })
        return
      }
      // veci a kusové dlaždice s počtom (kolo k14): kusy do miestností – jedna zmena volieb ako klik, jedno Vrátiť;
      // kolo k17: aj číslo s jednotkou MJ dlaždice („… 3 hodiny“ – `nastavit`)
      const uprav = o.uprav
      if (((r.kusy?.length ?? 0) > 0 || (r.nastavit?.length ?? 0) > 0) && uprav) {
        const drz: { v: VysledokPrikazuPrac | null; pred: KonfigModulu | null } = { v: null, pred: null }
        const stav = uprav((k, konfig) => {
          const x = pridajZPrikazu(k, konfig, { zapnut: r.zapnut, kusy: r.kusy ?? [], ...(r.nastavit ? { nastavit: r.nastavit } : {}) })
          drz.v = x
          drz.pred = konfig
          return x.konfig === konfig ? null : { konfig: x.konfig, ukaz: x.ukaz }
        })
        const v = drz.v
        if (stav === 'chyba' || v === null) {
          setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
          void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
          return
        }
        const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
        const vv = vetyVeci(v, r, o.dlazdice, miestnosti, o.definicia.texty.inde ?? 'Inde')
        // kolo k22 (C4): dlaždica, ktorá sa neráta po miestnostiach, s miestnosťou v príkaze – veta, čo sa stalo
        const pridana = (id: string) => v.zapnute.includes(id) || (v.nastavene ?? []).some((x) => x.id === id && x.pred === null)
        const vn = vetyNeratanych(r.bezMiestnosti, o.dlazdice, (id) => (pridana(id) ? mnozstvoBezMiestnosti(o.definicia, v.konfig, id) : null))
        // kolo k22 (k21 B11): „do každej izby“ vynechá ručnú miestnosť bez druhu – povie to ako štart
        const bd = vetaBezDruhuPrikazu(o.definicia, r.kusy ?? [], v.veci, [], miestnosti, o.sablony)
        // fáza C k22: vec išla do miestnosti, ktorá už má inú vec rovnakého druhu – povie to ako klik na dlaždicu (B5)
        const uz = drz.pred && stav === 'ulozene' ? vetaKamAgenta(o.definicia, drz.pred, v.konfig, miestnosti, { ibaUz: true }) : null
        setVysledok({ druh: 'vety', ai: false, ton: stav === 'ulozene' ? 'ok' : 'tichy', vety: { ...vv, dalsie: [...(uz ? [uz] : []), ...vv.dalsie, ...vn, ...(bd ? [bd] : [])] }, vratit: stav === 'ulozene' ? obchod.poslednyKrok() : null })
        void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
        return
      }
      // obrazovka bez úpravy kusov: vec sa zapne ako klik (prvý kus na predvolené miesto)
      const zapnut = uprav ? r.zapnut : [...r.zapnut, ...(r.kusy ?? []).flatMap((x) => (o.dlazdice.some((d) => d.id === x.id && !d.zapnuta) && !r.zapnut.includes(x.id) ? [x.id] : []))]
      const konfigPred = obchod.stav().rozpocet.moduly.find((m) => m.kod === o.kod)?.konfig ?? null
      const v = zapnut.length > 0 ? o.zapni(zapnut) : { zapnute: [], ponechane: [] }
      if (v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Prácu sa nepodarilo pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      const vd = vetyDlazdic(r, o.dlazdice, v.zapnute, v.ponechane, { material: zdrojeMaterialu(o.definicia).length > 0 })
      // počet pri dlaždici, ktorá sa nepočíta na kusy („pridaj 2 maľby“), sa iba povie; vec bez miesta (kolo k15) tiež
      const miestnostiZakazky = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
      // kolo k22 (C4): dlaždica, ktorá sa neráta po miestnostiach, s miestnosťou v príkaze – pridaná s množstvom
      const konfigPo = obchod.stav().rozpocet.moduly.find((m) => m.kod === o.kod)?.konfig ?? null
      const vn = vetyNeratanych(r.bezMiestnosti, o.dlazdice, (id) => (konfigPo && v.zapnute.some((d) => d.id === id) ? mnozstvoBezMiestnosti(o.definicia, konfigPo, id) : null))
      // fáza C k22: vec zapnutá ako klik – kam išla a čo rovnakého druhu tam už je, tými istými slovami ako pás (B5)
      const kam = konfigPred && konfigPo && v.zapnute.length > 0 ? vetaKamAgenta(o.definicia, konfigPred, konfigPo, miestnostiZakazky) : null
      if (kam) vd.dalsie.unshift(kam)
      vd.dalsie.push(...vn)
      const poctu = [...vetyPoctu(r.pocetNepouzity ?? [], o.dlazdice), ...(r.bezMiesta ?? []).map((b) => vetaBezMiesta(b.cast, miestnostiZakazky))]
      const vv = poctu.length === 0 ? vd : v.zapnute.length + r.uzZapnute.length + r.nenajdene.length + r.nejasne.length === 0 ? { ...vd, hlavna: poctu[0] as string, dalsie: poctu.slice(1) } : { ...vd, dalsie: [...vd.dalsie, ...poctu] }
      setVysledok({ druh: 'vety', ai: false, ton: v.zapnute.length > 0 ? 'ok' : 'tichy', vety: vv, vratit: v.zapnute.length > 0 ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, uloha, kontextPrikazu, stav, vykonajKarty],
  )

  /** „vyplň zvyčajné počty“ (kolo k15): ako tlačidlo „Vyplniť zvyčajné počty“ – jedna zmena volieb, jedno Vrátiť. */
  const vykonajZvycajne = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'zvycajne' }>, text: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const uprav = obsluhaDlazdic?.uprav
      if (!uprav) {
        neviem(null)
        return
      }
      const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
      // miestnosť, ktorú zákazka nemá, a zákazka bez miestností: veta, čo napísať (nič sa nevyplní)
      if (r.nenajdene !== null || miestnosti.length === 0) {
        setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vetyZvycajnych(null, r, miestnosti), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      const drz: { v: VysledokZvycajnychPrikazu | null } = { v: null }
      const stav = uprav((k, konfig) => {
        const x = vyplnZvycajneZPrikazu(k, konfig, r.miestnosti)
        drz.v = x
        return x.pridane.length === 0 ? null : { konfig: x.konfig, ukaz: x.ukaz ? { ...x.ukaz, rozbalit: false } : null }
      })
      if (stav === 'chyba' || drz.v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Zvyčajné počty sa nepodarilo vyplniť – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      setVysledok({ druh: 'vety', ai: false, ton: stav === 'ulozene' ? 'ok' : 'tichy', vety: vetyZvycajnych(drz.v, r, miestnosti), vratit: stav === 'ulozene' ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: stav === 'ulozene' ? 'hotovo' : 'nic', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, uloha],
  )

  /**
   * „odober …“ / „zmeň … na …“ (kolo k18, R1): to isté ako kliky na obrazovke (`odoberZPrikazu`, `zmenZPrikazu` – hlavička
   * dlaždice, ✕ výskytu, „−“, čip miestnosti, voľba parametra) – jedna zmena volieb, jedno Vrátiť, veta slovami oznamov
   * obrazovky („Odobraté: Radiátor – Spálňa.“). Vec na viacerých miestach bez miestnosti a nejasná voľba = otázka čipmi
   * (čip musí pravidlom prejsť ako jednoznačný príkaz), nič sa nehádá ani nemení.
   */
  /**
   * Odobratie pôvodných položiek (kolo k19, S2): tá istá operácia ako ✕ a „Odobrať všetky“ v zozname Pôvodné položky
   * (`odobratVsetky` – `polozka.odstran` každej) – jedna dávka cez obchod, jedno Vrátiť. Riadok, ktorý medzitým zmizol
   * (čip zo staršej otázky), sa preskočí; nič neostalo = pokojná veta.
   */
  const odoberPovodneRiadky = useCallback(
    (kod: string, ids: readonly string[], v: VetyVysledku | null, text: string) => {
      const riadky = povodneModulu(kod).filter((x) => ids.includes(x.id))
      if (riadky.length === 0) {
        setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(ids.length > 1 ? 'Tieto pôvodné položky už v rozpočte nie sú.' : 'Táto pôvodná položka už v rozpočte nie je.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      vykonajPravidlo(odobratVsetky(kod, riadky), riadky.length === ids.length && v ? v : vety(vetaOdobratychPovodnych(riadky.map((x) => x.predmet))), text)
    },
    [povodneModulu, vykonajPravidlo, uloha],
  )

  /** Čip pôvodnej položky (kolo k19, S2): text do poľa a odobratie ako ✕ – bez práva veta ako pri iných príkazoch. */
  const odoberPovodne = useCallback(
    (ids: readonly string[], text: string) => {
      setText(text)
      zahodNavrh()
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      if (!o) {
        neviem(null)
        return
      }
      const pred = obchod?.poslednyKrok() ?? null
      odoberPovodneRiadky(o.kod, ids, null, text)
      poVykonani(pred, text)
    },
    [zahodNavrh, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, odoberPovodneRiadky, obchod, poVykonani],
  )

  const vykonajUpravu = useCallback(
    (r: Extract<Rozpoznanie, { druh: 'odobrat' | 'zmenit' }>, text: string) => {
      if (!obchod) return
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return
      }
      const o = obsluhaDlazdic
      if (!o?.uprav) {
        neviem(null)
        return
      }
      // kolo k24 (a-B7): vec je iba súčasťou dlaždíc – veta, v ktorej dlaždici je, a „Otvoriť“ na jej krok (nič sa nemení)
      if (r.druh === 'zmenit' && r.sucast) {
        const prva = r.sucast.dlazdice[0]
        setVysledok({ druh: 'volby', ai: false, text: vetaSucasti(r.sucast), volby: prva ? [{ kluc: 'otvorit', nazov: 'Otvoriť', akcia: { druh: 'odkaz', href: adresaKroku(o.kod, o.definicia, prva.krok) } }] : [] })
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      // pôvodné položky modulu (kolo k19, S2): „odober …“ ich nájde, keď vec v konfigurátore nie je
      const povodne = r.druh === 'odobrat' ? povodneModulu(o.kod) : []
      const drz: { v: VysledokUpravy | null } = { v: null }
      const vysledokUpravy = o.uprav((k0, konfig) => {
        const k = sKontextom(k0, o.definicia)
        const v = r.druh === 'odobrat' ? odoberZPrikazu(k, konfig, r, povodne) : zmenZPrikazu(k, konfig, r)
        drz.v = v
        return v.konfig === konfig ? null : { konfig: v.konfig, ukaz: v.ukaz }
      })
      const v = drz.v
      if (vysledokUpravy === 'chyba' || v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to zmeniť – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return
      }
      if (v.otazka && vysledokUpravy !== 'ulozene') {
        // čip musí pravidlom prejsť ako jednoznačný príkaz (jedna vec, miesto alebo voľba) – inak sa neukáže
        const kp = kontextPrikazu(stav)
        const prejde = (prikaz: string) => {
          const x = rozpoznajPrikaz(prikaz, kp)
          if (x.druh === 'odobrat') return r.druh === 'odobrat' && x.casti.length === 1 && x.nejasne.length + x.nenajdene.length + x.mimo.length === 0 && x.bezMiestnosti === undefined
          return x.druh === 'zmenit' && r.druh === 'zmenit' && x.ciel !== null && x.bezMiestnosti === undefined
        }
        // čip pôvodnej položky (kolo k19) ju odoberie priamo (riadky s rovnakým názvom príkaz nerozlíši)
        const volby = v.otazka.volby
          .filter((x) => x.ids !== undefined || prejde(x.prikaz))
          .map((x) => ({
            kluc: x.kluc,
            nazov: x.nazov,
            ...(x.popis ? { popis: x.popis } : {}),
            ...(x.mnozstvo ? { doplnok: x.mnozstvo } : {}),
            akcia: x.ids ? { druh: 'povodne' as const, ids: x.ids, text: x.prikaz } : { druh: 'prikaz' as const, text: x.prikaz },
          }))
        // kolo k22 (B2): otázka bez volieb sa nikdy neukáže – veta, čo agent vie urobiť
        if (volby.length === 0) {
          const nazovKonf = kp.konfiguratory.find((x) => x.kod === o.kod)?.nazov ?? null
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(vetaBezVolieb(r, nazovKonf)), vratit: null })
          void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
          return
        }
        setVysledok({ druh: 'volby', ai: false, text: v.otazka.text, volby })
        void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
        return
      }
      // pôvodné položky (kolo k19, S2): voľby sa nemenia – tá istá operácia ako ✕ v zozname, jedno Vrátiť
      if (v.povodne && v.povodne.length > 0 && vysledokUpravy === 'nic') {
        const [hlavna = '', ...dalsie] = v.vety
        odoberPovodneRiadky(o.kod, v.povodne, { hlavna, dalsie, preskocene: [] }, text)
        return
      }
      // „zmeň …“ pôvodné položky nemení (veta k18); „odober …“ o nich hovorí samo (`odoberZPrikazu` s pôvodnými položkami)
      const povodnych = obchod.stav().rozpocet.moduly.find((m) => m.kod === o.kod)?.polozky.filter((p) => p.konfigKluc === null).length ?? 0
      const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = r.druh === 'zmenit' ? vetyPovodnych(v.vety, povodnych) : v.vety
      const ulozene = vysledokUpravy === 'ulozene'
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: { hlavna, dalsie, preskocene: [] }, vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
    },
    [obchod, bezPrava, rezimPrava, novsia, obsluhaDlazdic, neviem, sKontextom, kontextPrikazu, stav, uloha, povodneModulu, odoberPovodneRiadky],
  )

  const zapniDlazdicu = useCallback(
    (id: string) => {
      const d = obsluhaDlazdic?.dlazdice.find((x) => x.id === id)
      if (!d) return
      const prikaz = `pridaj ${d.nazov}`
      setText(prikaz)
      const pred = obchod?.poslednyKrok() ?? null
      vykonajDlazdice({ druh: 'dlazdice', zapnut: d.zapnuta ? [] : [id], uzZapnute: d.zapnuta ? [id] : [], nenajdene: [], nejasne: [] }, prikaz)
      poVykonani(pred, prikaz)
    },
    [obsluhaDlazdic, vykonajDlazdice, obchod, poVykonani],
  )

  /**
   * „Pridať prácu“ v Kontrole súvislostí (kolo k12) a „Zvyčajne aj → Pridať“ (kolo k23 b-A3): zapnutie dlaždice (jedno
   * Vrátiť), veta s Vrátiť vo výsledku panela, úloha `pravidlo`; čakajúci návrh AI sa zahodí ako pri novom príkaze. Kolo
   * k23 (R6, a-B3): do miestností výskytu, ktorý ju spustil (`zapniDoMiestnosti`), veta ich menuje; pole ostane prázdne
   * (nejde o napísaný príkaz). Obrazovka ukáže výskyt v jeho kroku ako po kliku.
   */
  const pridajPracu = useCallback(
    (id: string, miesta: MiestaSpustaca | null = null): boolean => {
      const o = praceObrazovky
      const d = o?.dlazdice.find((x) => x.id === id)
      if (!o || !d || d.zapnuta || !obchod || bezPrava) return false
      zahodNavrh()
      if (!o.uprav) {
        zapniDlazdicu(id)
        return true
      }
      const drz: { v: VysledokDoMiestnosti | null } = { v: null }
      const vysledokUpravy = o.uprav((k0, konfig) => {
        const v = zapniDoMiestnosti(sKontextom(k0, o.definicia), konfig, id, miesta)
        drz.v = v
        return v.vyskyt === null ? null : { konfig: v.konfig, ukaz: { dlazdica: id, vyskyt: v.vyskyt } }
      })
      const text = `pridaj ${d.nazov}`
      if (vysledokUpravy === 'chyba' || drz.v === null) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to pridať – načítajte stránku znova.'), vratit: null })
        void uloha({ druh: 'pravidlo', vysledok: 'chyba', text })
        return false
      }
      const ulozene = vysledokUpravy === 'ulozene'
      const miestnosti = [...obchod.stav().rozpocet.miestnosti].sort((a, b) => a.poradie - b.poradie)
      const vv = ulozene ? vetyDoMiestnosti(drz.v, d.nazov, o.definicia, miestnosti, { material: zdrojeMaterialu(o.definicia).length > 0 }) : vety(`Už je v zákazke: ${d.nazov} (${d.krok}).`)
      setText('')
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: vv, vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text })
      return ulozene
    },
    [praceObrazovky, obchod, bezPrava, zahodNavrh, zapniDlazdicu, sKontextom, uloha],
  )

  /**
   * Zmena zákazky z časti panela mimo pravidiel (kolo k23 b-A3): jedna dávka, veta s Vrátiť vo výsledku panela. Bez práva
   * veta prečo; false = nič sa nezmenilo.
   */
  const vykonajZmenu = useCallback(
    (operacie: Operacia[], veta: string, text: string): boolean => {
      if (!obchod) return false
      if (bezPrava) {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
        return false
      }
      zahodNavrh()
      const pred = obchod.poslednyKrok()
      vykonajPravidlo(operacie, vety(veta), text)
      return obchod.poslednyKrok() !== pred
    },
    [obchod, bezPrava, rezimPrava, novsia, zahodNavrh, vykonajPravidlo],
  )

  /** Tlačidlo súvislosti prepojenia (kolo k16): ako pás návrhu – veta s Vrátiť vo výsledku panela; čakajúci návrh AI sa zahodí. */
  const pridajPrepojenie = useCallback(
    (dlazdica: string): boolean => {
      if (!praceObrazovky || !obchod || bezPrava || !najdiDlazdicu(praceObrazovky.definicia, dlazdica)?.prepojenie) return false
      zahodNavrh()
      vykonajPrepojenie(dlazdica, '')
      return true
    },
    [praceObrazovky, obchod, bezPrava, zahodNavrh, vykonajPrepojenie],
  )

  /** „Odobrať“ pri súvislosti zákazky (kolo k17, J-N6-4): vypne dlaždicu ako klik (pamätá si voľby), veta s Vrátiť. */
  const odoberDlazdicu = useCallback(
    (dlazdica: string) => {
      const o = obsluhaDlazdic
      const dl = o ? najdiDlazdicu(o.definicia, dlazdica) : null
      if (!obchod || !o?.uprav || !dl) return
      const vysledokUpravy = o.uprav((k, konfig) => {
        if (!jeZapnuta(konfig, dl.id)) return null
        const x = prepniDlazdicu(k, konfig, dl.id)
        return { konfig: x.konfig, ukaz: null }
      })
      if (vysledokUpravy === 'chyba') {
        setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Nepodarilo sa to odobrať – načítajte stránku znova.'), vratit: null })
        return
      }
      const ulozene = vysledokUpravy === 'ulozene'
      setVysledok({ druh: 'vety', ai: false, ton: ulozene ? 'ok' : 'tichy', vety: vety(ulozene ? `Odobraté: ${dl.nazov}.` : 'Nič sa nezmenilo.'), vratit: ulozene ? obchod.poslednyKrok() : null })
      void uloha({ druh: 'pravidlo', vysledok: ulozene ? 'hotovo' : 'nic', text: '' })
    },
    [obchod, obsluhaDlazdic, uloha],
  )

  /**
   * Čin súvislosti (kolo k17 – celá rodina súvislostí v paneli Agent): pás prepojenia, „Odobrať“ dlaždicu, „Doplniť“
   * podľa zákazky – jedna dávka, veta s Vrátiť vo výsledku panela; odkaz rieši rozhranie samo. false = nedá sa (bez
   * práva, iná obrazovka).
   */
  const vykonajCinSuvislosti = useCallback(
    (cin: CinSuvislosti): boolean => {
      if (cin.druh === 'prepojenie') return pridajPrepojenie(cin.dlazdica)
      if (cin.druh === 'odkaz' || !praceObrazovky || !obchod || bezPrava) return false
      zahodNavrh()
      if (cin.druh === 'odobrat') odoberDlazdicu(cin.dlazdica)
      else vykonajStart(null, '')
      return true
    },
    [pridajPrepojenie, praceObrazovky, obchod, bezPrava, zahodNavrh, odoberDlazdicu, vykonajStart],
  )

  const vykonaj = useCallback(
    async (r: Rozpoznanie, text: string, s: StavAgenta | null) => {
      switch (r.druh) {
        case 'prazdny':
          setVysledok({ druh: 'nic' })
          poleRef.current?.focus({ preventScroll: true })
          return
        case 'skript': {
          const skript = s?.skripty.find((x) => x.id === r.skriptId)
          return spustiSkript(r.skriptId, skript?.nazov ?? 'skript', text)
        }
        case 'vyberSkriptu':
          setVysledok({
            druh: 'volby',
            ai: false,
            text: 'Ktorý skript mám spustiť?',
            volby: r.skriptIds.flatMap((id) => {
              const x = s?.skripty.find((y) => y.id === id)
              return x ? [{ kluc: id, nazov: x.nazov, popis: x.popis || undefined, akcia: { druh: 'skript' as const, id, nazov: x.nazov } }] : []
            }),
          })
          return
        case 'ciel':
          return spustiAi(text, prikazAiObrazovky, true)
        case 'ulozitSkript':
          if (!spusta) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Skripty ukladá správca a rozpočtár.'), vratit: null })
            return
          }
          setUlozenie({ nazov: r.nazov })
          setVysledok({ druh: 'nic' })
          void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
          return
        case 'novaZakazka':
        case 'sprievodca': {
          if (!spusta) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Novú zákazku zakladá správca a rozpočtár.'), vratit: null })
            return
          }
          const href = r.druh === 'sprievodca' ? `${TRASY.novy}?popis=${encodeURIComponent(r.popis)}` : `${TRASY.novaZakazka}${r.nazov ? `&nazov=${encodeURIComponent(r.nazov)}` : ''}`
          void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
          setVysledok({ druh: 'nic' })
          setText('')
          zavri({ fokus: false })
          router.push(href)
          return
        }
        case 'otvor': {
          setVysledok({ druh: 'bezi', ai: false, text: 'Hľadám zákazku…', priebeh: '' })
          const o = await hladajZakazky(r.hladanie).catch(() => null)
          if (odpojeny.current) return
          if (!o || !o.ok) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(o?.sprava ?? HLASKY.chyba), vratit: null })
            return
          }
          if (o.zakazky.length === 0) {
            setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(`Zákazku „${r.hladanie}“ som nenašiel. Skúste číslo zákazky alebo časť názvu.`), vratit: null })
            void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
            return
          }
          if (o.zakazky.length > 1) {
            setVysledok({
              druh: 'volby',
              ai: false,
              text: 'Ktorú zákazku mám otvoriť?',
              volby: o.zakazky.map((z) => ({ kluc: z.id, nazov: z.nazov || z.cislo, popis: z.cislo, akcia: { druh: 'odkaz', href: TRASY.otvoritZakazku(z.id) } })),
            })
            void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
            return
          }
          const z = o.zakazky[0] as (typeof o.zakazky)[number]
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(`Otváram zákazku ${z.cislo}${z.nazov ? ` · ${z.nazov}` : ''}.`), vratit: null })
          await uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
          // otvorenie zákazky nastaví aktívnu zákazku (cookie) – plná navigácia ako odkaz „Otvoriť“
          window.location.assign(TRASY.otvoritZakazku(z.id))
          return
        }
        case 'prechod':
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(`Otváram: ${r.ciel.nazov}.`), vratit: null })
          // krok zákazky z jej detailu: otvorenie nastaví aktívnu zákazku (cookie) – plná navigácia ako pri „otvor …“
          if (r.ciel.href.startsWith(`${TRASY.zakazky}/`)) {
            await uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
            window.location.assign(r.ciel.href)
            return
          }
          void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
          zavriNaMobile()
          poPrechode.current = true
          router.push(r.ciel.href)
          return
        case 'konfiguratory': {
          if (bezPrava) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
            return
          }
          const moduly = kontextPrikazu(s).konfiguratory
          // fáza C k22: vypnutie konfigurátora s položkami povie, že ostávajú uložené (ako oznam kroku 1)
          const polozkyModulov = obchod?.stav().rozpocet.moduly ?? []
          const z = zmenaKonfiguratorov(r, moduly.map((m) => ({ ...m, polozky: polozkyModulov.find((x) => x.kod === m.kod)?.polozky.length ?? 0 })))
          // iba nejasná časť („elektro“ = Elektroinštalácia aj Elektrospotrebiče) → výber čipmi, nič sa nehádá
          const nejasna = r.nejasne[0]
          if (z.operacie.length === 0 && nejasna && r.nejasne.length === 1 && r.nenajdene.length === 0) {
            const sloveso = r.vypnut.length > 0 || /^(vypni|vypnut|vypnite|odober|odobrat|odstran)/.test(normalizujText(text)) ? 'vypni' : 'zapni'
            setVysledok({
              druh: 'volby',
              ai: false,
              text: `Ktorý konfigurátor myslíte pri „${nejasna.cast}“?`,
              volby: nejasna.kody.map((kod) => {
                const nazov = moduly.find((m) => m.kod === kod)?.nazov ?? kod
                return { kluc: kod, nazov, akcia: { druh: 'prikaz' as const, text: `${sloveso} ${nazov}` } }
              }),
            })
            return
          }
          if (z.operacie.length === 0) {
            setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: z.vety, vratit: null })
            void uloha({ druh: 'pravidlo', vysledok: 'hotovo', text })
            return
          }
          vykonajPravidlo(z.operacie, z.vety, text)
          return
        }
        case 'miestnosti': {
          if (!obchod) return
          if (bezPrava) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
            return
          }
          if (sablony.current === null) {
            const o = await sablonaMiestnostiZakazky().catch(() => null)
            sablony.current = o?.ok ? o.sablona : []
          }
          const rozpocet = obchod.stav().rozpocet
          // kód odobratej miestnosti, na ktorý ešte odkazujú voľby, nová miestnosť nedostane (§4.3)
          const ops = pridanieMiestnosti(r.miestnosti, rozpocet.miestnosti, sablony.current, kodyVoVolbach(rozpocet))
          let davka: Operacia[]
          try {
            davka = operacieKonfiguratora(rozpocet, definicie, { miestnosti: ops }, () => crypto.randomUUID())
          } catch (e) {
            if (!(e instanceof ChybaZosuladenia)) throw e
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety('Miestnosti sa nepodarilo prepočítať v konfigurátoroch – načítajte stránku znova.'), vratit: null })
            return
          }
          vykonajPravidlo(davka, vetyMiestnosti(ops), text)
          return
        }
        case 'dlazdice':
          return vykonajDlazdice(r, text)
        case 'zvycajne':
          return vykonajZvycajne(r, text)
        case 'prepojenie':
          return vykonajPrepojenie(r.dlazdica, text, r.krok)
        case 'start':
          return vykonajStart(r, text)
        case 'odporucanie':
          return vykonajOdporucanie(r, text)
        case 'odobrat':
        case 'zmenit':
          return vykonajUpravu(r, text)
        case 'odobratPovodne': {
          // „odober všetky pôvodné položky“ (kolo k19, S2) = „Odobrať všetky“ v zozname Pôvodné položky
          if (bezPrava) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
            return
          }
          const kod = obsluhaDlazdic?.kod
          const riadky = kod ? povodneModulu(kod) : []
          if (!kod || riadky.length === 0) {
            setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety('V tomto konfigurátore pôvodné položky nie sú.'), vratit: null })
            void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
            return
          }
          vykonajPravidlo(odobratVsetky(kod, riadky), vety(`Odobraté pôvodné položky (${riadky.length}).`), text)
          return
        }
        case 'pracaCiKonfigurator': {
          if (bezPrava) {
            setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(vetaZakazane(rezimPrava, novsia)), vratit: null })
            return
          }
          // sedí na prácu aj na konfigurátor („pridaj dlažbu“) → otázka čipmi, nič sa nehádá ani nemení
          const v = volbyPraceCiKonfiguratora(r, obsluhaDlazdic?.dlazdice ?? [], kontextPrikazu(s).konfiguratory)
          setVysledok({
            druh: 'volby',
            ai: false,
            text: v.text,
            volby: v.volby.map((o) => ({ kluc: o.kluc, nazov: o.nazov, ...(o.popis ? { popis: o.popis } : {}), akcia: { druh: 'prikaz' as const, text: o.prikaz } })),
          })
          return
        }
        case 'text':
          return spustiText(r.typ, text)
        case 'mimoZakazky':
          setVysledok({ druh: 'vety', ai: false, ton: 'tichy', vety: vety(vetaMimoZakazky(r.co)), vratit: null })
          void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
          return
        case 'nic':
          // Čitateľ skripty v paneli nevidí: názov skriptu firmy povie, prečo ho nespustí (kolo k21 C6) – server vráti
          // iba áno / nie, nie názvy ani kroky
          if (!spusta) {
            const o = await jeSkriptFirmy(text).catch(() => null)
            if (odpojeny.current) return
            if (o?.ok && o.skript) {
              setVysledok({ druh: 'vety', ai: false, ton: 'upozornenie', vety: vety(VETA_SKRIPTU_BEZ_PRAVA), vratit: null })
              void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
              return
            }
          }
          // odoslaná verzia, prístup len na čítanie: AI by aj tak nič nezmenila – pokojná veta s príkladmi
          if (vZakazke && bezPrava) {
            neviem(vetaZakazane(rezimPrava, novsia))
            void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
            return
          }
          if (vZakazke && obrazovka === 'skladanie' && prikazAiObrazovky) return spustiAi(text, prikazAiObrazovky, false)
          if (vZakazke) return spustiAi(text, null, false)
          neviem(null)
          void uloha({ druh: 'pravidlo', vysledok: 'nic', text })
          return
      }
    },
    [spustiSkript, spustiAi, spustiText, vykonajDlazdice, vykonajZvycajne, vykonajPrepojenie, vykonajOdporucanie, vykonajStart, vykonajUpravu, obsluhaDlazdic, prikazAiObrazovky, spusta, uloha, zavri, zavriNaMobile, router, bezPrava, rezimPrava, novsia, kontextPrikazu, vykonajPravidlo, obchod, definicie, vZakazke, obrazovka, neviem, povodneModulu],
  )

  /**
   * Jeden beh naraz (kolo k23 a-B5): kým príkaz beží (aj čakanie na server pri pomalej sieti), ďalší ťuk na Spustiť,
   * Enter ani čip ho nespustia znova. Úprava textu počas behu AI ho zruší (`nastavText` → `zahodNavrh`) a beh skončí.
   */
  const jedenBeh = useCallback((fn: () => Promise<void>) => straz.spusti(fn), [straz])

  const spusti = useCallback(
    (vstup?: string) =>
      jedenBeh(async () => {
        const t = (vstup ?? text).trim()
        if (vstup !== undefined) setText(vstup)
        // prázdne pole (aj druhý ťuk dvojťuku po vykonanom príkaze – kolo k23 a-B5): výsledok s Vrátiť ostane, focus do poľa
        if (t === '') {
          poleRef.current?.focus({ preventScroll: true })
          return
        }
        zahodNavrh()
        const pred = obchod?.poslednyKrok() ?? null
        // skripty a šablóny miestností treba pred rozpoznaním (prvé otvorenie panela ich ešte môže načítavať)
        const s = stav ?? (await nacitajStav())
        if (odpojeny.current) return
        await vykonaj(rozpoznajPrikaz(t, kontextPrikazu(s)), t, s)
        poVykonani(pred, t)
      }),
    [jedenBeh, text, zahodNavrh, obchod, stav, nacitajStav, vykonaj, kontextPrikazu, poVykonani],
  )

  // ------------------------------------------------------------------------------------------- rozhodnutia

  const prijmi = useCallback(() => {
    if (!obchod || vysledok.druh !== 'ai' || vysledok.stav.druh !== 'navrh') return
    const id = vysledok.stav.navrhId
    const n = obchod.stav().navrhy.find((x) => x.id === id)
    // stav pred prijatím – práce dynamického konfigurátora sa do skriptu prevedú iba bez straty (krokyZOperacii)
    const pred = obchod.stav().rozpocet
    const v = obchod.prijmiNavrh(id)
    if (!v.ok) {
      setVysledok({ ...vysledok, stav: { druh: 'sprava', ton: 'upozornenie', text: v.chyba } })
      return
    }
    const operacie = n?.operacie ?? []
    const kroky = vysledok.ai ? krokyZOperacii(operacie, { rozpocet: pred, definicie }) : null
    const drzany = navrh.current
    navrh.current = null
    drzany?.obsluha?.poPrijati?.(operacie)
    void drzany?.uloha.then((u) => (u ? oznacUlohu(u, 'prijaty', kroky ? { kroky } : undefined) : null)).catch(() => {})
    setVysledok({ druh: 'prijaty', ai: vysledok.ai, prikaz: vysledok.prikaz, nazov: vysledok.stav.nazov, kroky, vratit: obchod.poslednyKrok(), ulozene: null })
    ulohaPrijateho.current = drzany?.uloha ?? null
  }, [obchod, vysledok, definicie])

  const ulohaPrijateho = useRef<Promise<string | null> | null>(null)

  const zamietni = useCallback(() => {
    if (!obchod || vysledok.druh !== 'ai' || vysledok.stav.druh !== 'navrh') return
    zamietniNavrhVsade(obchod, vysledok.stav.navrhId)
    const drzany = navrh.current
    navrh.current = null
    void drzany?.uloha.then((u) => (u ? oznacUlohu(u, 'zamietnuty') : null)).catch(() => {})
    setVysledok({ druh: 'nic' })
    setText('')
    poleRef.current?.focus({ preventScroll: true })
  }, [obchod, vysledok])

  // „Vrátiť“ vo výsledku = krok späť (ako Ctrl Z), kým je zmena panela posledným krokom histórie (`poslednyKrok` – kolo
  // k18 R4); inak tlačidlo nie je (useMozeVratit)
  const vratit = useCallback(() => {
    if (!obchod || (vysledok.druh !== 'vety' && vysledok.druh !== 'prijaty') || vysledok.vratit === null || obchod.poslednyKrok() !== vysledok.vratit) return
    const v = obchod.spat()
    if (v.ok) setVysledok({ ...vysledok, vratene: true })
  }, [obchod, vysledok])

  /** „Uložiť ako skript – nabudúce bez AI“: príkaz sa stane spúšťacou frázou; vráti chybu alebo null. */
  const ulozAkoSkript = useCallback(
    async (nazov: string): Promise<string | null> => {
      if (vysledok.druh !== 'prijaty' || !vysledok.kroky) return null
      const o = await ulozSkript({ nazov, frazy: [vysledok.prikaz], kroky: vysledok.kroky }, 'ai').catch(() => null)
      if (!o) return HLASKY.chyba
      if (!o.ok) return o.sprava
      const kroky = vysledok.kroky
      void ulohaPrijateho.current?.then((u) => (u ? oznacUlohu(u, 'prijaty', { kroky }) : null)).catch(() => {})
      setVysledok({ ...vysledok, ulozene: o.skript.nazov })
      void nacitajStav(true)
      return null
    },
    [vysledok, nacitajStav],
  )

  const otvorUlozenie = useCallback((nazov: string | null) => setUlozenie({ nazov }), [])

  // ------------------------------------------------------------------------------------------- hodnoty

  const hodnota = useMemo<HodnotaAgenta>(
    () => ({ rola, otvoreny, otvor, zavri, pocet, kontajner, prihlas, prihlasDlazdice, prace: praceObrazovky, pridajPracu, vykonajZmenu, pridajPrepojenie, vykonajCinSuvislosti }),
    [rola, otvoreny, otvor, zavri, pocet, kontajner, praceObrazovky, pridajPracu, vykonajZmenu, pridajPrepojenie, vykonajCinSuvislosti],
  )
  const panel = useMemo<HodnotaPanela>(
    () => ({
      rola,
      obrazovka,
      vZakazke,
      obchod,
      stav,
      registracia,
      text,
      nastavText,
      vysledok,
      priklady,
      zastupny,
      poznamka,
      spusti: (t) => void spusti(t),
      bezi,
      // čip skriptu tiež iba raz naraz (dvojťuk pri pomalej sieti by skript spustil dvakrát – kolo k23 a-B5)
      spustiSkript: (id, nazov) => void jedenBeh(() => spustiSkript(id, nazov)),
      zapniDlazdicu,
      odoberPovodne,
      prijmi,
      zamietni,
      vratit,
      ulozAkoSkript,
      otvorUlozenie,
      pripojSlot,
      poleRef,
      zavri,
      modalny,
    }),
    [rola, obrazovka, vZakazke, obchod, stav, registracia, text, nastavText, vysledok, priklady, zastupny, poznamka, spusti, bezi, jedenBeh, spustiSkript, zapniDlazdicu, odoberPovodne, prijmi, zamietni, vratit, ulozAkoSkript, otvorUlozenie, pripojSlot, zavri, modalny],
  )

  return (
    <KontextAgenta value={hodnota}>
      {children}
      <KontextPanela value={panel}>
        {otvoreny && <AgentPanel />}
        <div ref={drziak} hidden data-rz="drziak-casti" />
        {vZakazke && (
          <UlozenieSkriptu
            otvoreny={ulozenie !== null}
            nazov={ulozenie?.nazov ?? null}
            onZavri={() => setUlozenie(null)}
            onUlozene={(s) => {
              setUlozenie(null)
              setVysledok({ druh: 'vety', ai: false, ton: 'ok', vety: vety(`Skript „${s.nazov}“ je uložený – nájdete ho medzi skriptmi.`), vratit: null })
              void nacitajStav(true)
            }}
          />
        )}
      </KontextPanela>
    </KontextAgenta>
  )
}
