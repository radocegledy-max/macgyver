'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { cx } from './cx'

export type Zalozka<K extends string> = {
  kluc: K
  nazov: ReactNode
  /** počet v akcentovom štítku za názvom (napr. vybrané položky sekcie); 0 / bez neho = bez štítku */
  pocet?: number
  /** bodka upozornenia za názvom (sekcia s nálezom); text je pre čítačku („nález asistenta“) */
  upozornenie?: string
}

/** Vzhľad záložky (predloha `.tb`): 44 px, 14 px / 700, odstup 26 px, podčiarknutá aktívna 2 px akcentom. */
export const TRIEDA_ZALOZKY =
  'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 text-[14px] font-bold transition-colors duration-150'
const AKTIVNA = 'border-accent text-ink'
const TICHA = 'border-transparent text-ink-2 hover:text-ink'
/** Riadok záložiek: linka pod ním, vodorovný posun (záložky sa nezalomia), medzera 26 px; `relative` – skrytý text pre čítačku (sr-only, absolútne umiestnený) ostane v posúvanom riadku a nepredĺži stránku. */
const RIADOK = 'relative flex gap-x-[26px] overflow-x-auto overscroll-x-contain [scrollbar-width:thin]'

/** Počet a bodka upozornenia za názvom záložky. */
function Doplnky({ pocet, upozornenie }: { pocet?: number; upozornenie?: string }) {
  return (
    <>
      {pocet !== undefined && pocet > 0 && (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[10px] bg-accent-soft px-1.5 text-[11px] font-extrabold text-accent-ink num">
          {pocet}
        </span>
      )}
      {upozornenie && (
        <span className="inline-flex items-center">
          <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
          <span className="sr-only">– {upozornenie}</span>
        </span>
      )}
    </>
  )
}

/** Posunie aktívnu záložku do viditeľnej časti riadku (pri načítaní a zmene), bez posunu stránky. */
function useAktivnaVidno(riadok: RefObject<HTMLElement | null>, aktivna: string) {
  useEffect(() => {
    const r = riadok.current
    const z = r?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current]')
    if (!r || !z) return
    // riadok je `relative` – offsetLeft záložky je už voči nemu
    const vlavo = z.offsetLeft
    if (vlavo < r.scrollLeft || vlavo + z.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollTo({ left: Math.max(0, vlavo - 24) })
  }, [riadok, aktivna])
}

export type ZalozkyProps<K extends string> = {
  /** prístupný názov zoznamu záložiek („Nastavenie konfigurátora“) */
  nazov: string
  zalozky: readonly Zalozka<K>[]
  /** vybraná záložka */
  aktivna: K
  /** výber záložky (klik, Enter, Medzera) */
  onVyber: (kluc: K) => void
  /** základ id (`useId`) – záložka má id `${zaklad}-z-${kluc}`, panel `${zaklad}-p-${kluc}` (`idPanelaZalozky`) */
  zaklad: string
  className?: string
}

/** Id panela záložky (`role="tabpanel"`, `aria-labelledby` = id záložky). */
export function idPanelaZalozky(zaklad: string, kluc: string): string {
  return `${zaklad}-p-${kluc}`
}

/** Id záložky (tlačidla) – pre `aria-labelledby` panela. */
export function idZalozky(zaklad: string, kluc: string): string {
  return `${zaklad}-z-${kluc}`
}

/**
 * Záložky Vzhľadu B (vzor WAI-ARIA „tabs“ s ručnou aktiváciou – panel sa môže načítavať zo servera; predloha `.tb`):
 * tiché texty 14 px / 700 v riadku s linkou pod sebou, vybraná je tmavá s čiarou 2 px akcentom, voliteľný počet
 * v akcentovom štítku a bodka upozornenia. Šípky ← → (dookola), Home a End presúvajú focus, Enter alebo Medzera
 * záložku vyberie; Tab ide z vybranej záložky rovno do panela. Riadok sa nezalomí – posúva sa vodorovne (vybraná
 * záložka sa posunie do viditeľnej časti). Záložky, ktoré sú adresy (sekcie skladania), sú `ZalozkyOdkazy`.
 *
 * ```tsx
 * const id = useId()
 * <Zalozky nazov="Nastavenie konfigurátora" zaklad={id} zalozky={Z} aktivna={z} onVyber={setZ} />
 * <div role="tabpanel" id={idPanelaZalozky(id, z)} aria-labelledby={idZalozky(id, z)} tabIndex={0}>…</div>
 * ```
 */
export function Zalozky<K extends string>({ nazov, zalozky, aktivna, onVyber, zaklad, className }: ZalozkyProps<K>) {
  const zoznam = useRef<HTMLDivElement>(null)
  useAktivnaVidno(zoznam, aktivna)
  // záložka, ktorá berie Tab (roving tabindex): vybraná, po šípkach tá, na ktorej je focus
  const [fokus, setFokus] = useState<K | null>(null)
  const sTabom = fokus ?? aktivna

  const klaves = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = zalozky.length
    const ciel = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (ciel === null) return
    e.preventDefault()
    const z = zalozky[ciel]
    if (!z) return
    setFokus(z.kluc)
    zoznam.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(idZalozky(zaklad, z.kluc))}`)?.focus()
  }

  return (
    <div ref={zoznam} role="tablist" aria-label={nazov} className={cx(RIADOK, 'border-b border-line', className)}>
      {zalozky.map((z, i) => {
        const vybrana = z.kluc === aktivna
        return (
          <button
            key={z.kluc}
            type="button"
            role="tab"
            id={idZalozky(zaklad, z.kluc)}
            aria-selected={vybrana}
            aria-controls={idPanelaZalozky(zaklad, z.kluc)}
            tabIndex={z.kluc === sTabom ? 0 : -1}
            onClick={() => {
              setFokus(null)
              if (!vybrana) onVyber(z.kluc)
            }}
            onKeyDown={(e) => klaves(e, i)}
            onBlur={(e) => {
              if (!zoznam.current?.contains(e.relatedTarget as Node | null)) setFokus(null)
            }}
            className={cx(TRIEDA_ZALOZKY, vybrana ? AKTIVNA : TICHA)}
          >
            {z.nazov}
            <Doplnky pocet={z.pocet} upozornenie={z.upozornenie} />
          </button>
        )
      })}
    </div>
  )
}

export type ZalozkaOdkaz<K extends string> = Zalozka<K> & { href: string }

export type ZalozkyOdkazyProps<K extends string> = {
  /** prístupný názov navigácie („Kroky konfigurátora“) */
  nazov: string
  zalozky: readonly ZalozkaOdkaz<K>[]
  /** aktuálna záložka (`aria-current`) */
  aktivna: K
  /** hodnota `aria-current` aktuálnej záložky (predvolene `page`; sekcie skladania `step`) */
  aktualny?: 'page' | 'step'
  /** vpravo v riadku záložiek mimo posunu (napr. ponuka ⋯ správy sekcií) */
  koniec?: ReactNode
  /** `scroll={false}` na odkazoch (záložka mení iba parameter adresy) */
  bezPosunu?: boolean
  className?: string
  rz?: string
  /**
   * hustejší riadok (medzera 18 px, písmo 13 px) – kroky dynamického konfigurátora, kde je vedľa rozpočtu naživo
   * užší stĺpec a záložka má pod názvom aj súhrn
   */
  husto?: boolean
}

/**
 * Záložky ako **navigácia odkazmi** (sekcie konfigurátora v skladaní – sekcia je v adrese `?krok=<n>`; predloha
 * `nav[aria-label="Kroky konfigurátora"]`): rovnaký vzhľad ako `Zalozky` (podčiarknutá aktívna, počet, bodka
 * upozornenia, vodorovný posun), ale každá záložka je `Link` a aktuálna má `aria-current`. Tab prechádza všetky
 * odkazy (nie roving – je to navigácia, nie tablist). `koniec` (⋯) stojí vpravo mimo posúvanej časti.
 *
 * ```tsx
 * <ZalozkyOdkazy nazov="Kroky konfigurátora" aktualny="step" aktivna={kluc} koniec={<PonukaAkcii … />}
 *   zalozky={kroky.map((k, i) => ({ kluc: k.id, nazov: k.nazov, href: adresaSkladania(kod, { krok: i }), pocet: k.pocet, upozornenie: k.nalez ? 'nález asistenta' : undefined }))} />
 * ```
 */
export function ZalozkyOdkazy<K extends string>({ nazov, zalozky, aktivna, aktualny = 'page', koniec, bezPosunu, className, rz, husto = false }: ZalozkyOdkazyProps<K>) {
  const riadok = useRef<HTMLElement>(null)
  useAktivnaVidno(riadok, aktivna)
  return (
    <div className={cx('flex items-end gap-2 border-b border-line', className)} data-rz={rz}>
      <nav ref={riadok} aria-label={nazov} className={cx(RIADOK, 'min-w-0 flex-1', husto && 'gap-x-[18px]')}>
        {zalozky.map((z) => {
          const vybrana = z.kluc === aktivna
          return (
            <Link
              key={z.kluc}
              href={z.href}
              scroll={bezPosunu ? false : undefined}
              aria-current={vybrana ? aktualny : undefined}
              data-zalozka={z.kluc}
              className={cx(TRIEDA_ZALOZKY, vybrana ? AKTIVNA : TICHA, husto && 'py-1.5 text-[13px]')}
            >
              {z.nazov}
              <Doplnky pocet={z.pocet} upozornenie={z.upozornenie} />
            </Link>
          )
        })}
      </nav>
      {koniec && <div className="shrink-0 pb-px">{koniec}</div>}
    </div>
  )
}
