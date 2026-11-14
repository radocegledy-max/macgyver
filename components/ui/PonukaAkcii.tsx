'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type PolozkaPonuky =
  | {
      druh?: 'akcia'
      text: ReactNode
      onClick: () => void
      /** nevratná akcia (Archivovať) – text chybovou farbou */
      nebezpecna?: boolean
      disabled?: boolean
      rz?: string
    }
  | { druh: 'odkaz'; text: ReactNode; href: string; rz?: string }
  /** voľba zapnuté / vypnuté (Tmavý režim) – `menuitemcheckbox` */
  | { druh: 'prepinac'; text: ReactNode; zapnuty: boolean; onClick: () => void; rz?: string }
  | { druh: 'oddelovac' }

export type PonukaAkciiProps = {
  /** položky ponuky v poradí */
  polozky: readonly PolozkaPonuky[]
  /**
   * Prístupný názov tlačidla, keď nemá viditeľný text (predvolené tlačidlo ⋯): „Ďalšie akcie – Byt Nováková“. Pri vlastnom
   * tlačidle s textom ho vynechaj (názov = viditeľný text).
   */
  nazov?: string
  /** obsah tlačidla; predvolene ikona ⋯ (44 × 44 px) */
  tlacidlo?: ReactNode
  /** triedy tlačidla (pri vlastnom obsahu) */
  triedaTlacidla?: string
  /** na ktorú stranu sa ponuka otvorí od tlačidla */
  zarovnanie?: 'vpravo' | 'vlavo'
  /** smer otvorenia: pod tlačidlo (predvolené) alebo nad neho (ponuka účtu na spodku bočného panela) */
  smer?: 'dole' | 'hore'
  /** nadpis ponuky nad položkami (napr. meno prihláseného) – iba text, nie je to položka */
  hlavicka?: ReactNode
  className?: string
  rz?: string
}

/** položka ponuky bez farby textu (farbu dopĺňa `text-ink` / `text-error` – dve farby v jednom zozname tried by sa bili) */
const POLOZKA =
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] font-semibold transition-colors duration-150 hover:bg-card-2 focus-visible:bg-card-2 focus-visible:outline-offset-0 disabled:cursor-default disabled:opacity-50'

/**
 * Ponuka akcií (vzor WAI-ARIA „menu button“): tlačidlo ⋯ (alebo vlastné, napr. používateľ v ponuke účtu) otvorí
 * zoznam akcií pod sebou (`smer="hore"` nad sebou). Biela plocha, polomer 12 px, mäkký tieň (Vzhľad B §2). Akcie
 * riadku tabuľky (Údaje a verzie, Zmeniť stav, Archivovať), ⋯ pri konfigurátore v Ponuke, ponuka účtu v bočnom paneli.
 *
 * Poloha: ponuka je `position: fixed` pri tlačidle (prepočíta sa pri posune a zmene okna), takže ju **neoreže žiadny
 * box** – ani tabuľka v boxe s `overflow-hidden` či vodorovným posunom (⋯ posledného riadku Zákaziek, Konfigurátorov,
 * Používateľov, Ponuky). Keď sa pod tlačidlo nezmestí (okraj okna, spodná lišta), otvorí sa nad neho a naopak.
 *
 * Klávesnica: Enter / Medzera / ↓ otvorí a dá focus prvej položke, ↑ poslednej; v ponuke ↑ ↓ (dookola), Home, End;
 * Esc zatvorí a vráti focus na tlačidlo (kláves spotrebuje – nezavrie nič pod ním); Tab ponuku zatvorí. Klik vedľa
 * zatvorí. Výber položky ponuku zavrie, vráti focus na tlačidlo a až potom spustí akciu (dialóg, ktorý akcia otvorí,
 * tak po zatvorení vráti focus na tlačidlo ⋯).
 *
 * ```tsx
 * <PonukaAkcii nazov={`Ďalšie akcie – ${z.nazov}`} polozky={[
 *   { druh: 'odkaz', text: 'Údaje a verzie', href: TRASY.zakazka(z.id) },
 *   { text: 'Zmeniť stav', onClick: () => setDialog('stav') },
 *   { text: 'Archivovať', onClick: () => setDialog('archiv'), nebezpecna: true },
 * ]} />
 * ```
 */
export function PonukaAkcii({ polozky, nazov, tlacidlo, triedaTlacidla, zarovnanie = 'vpravo', smer = 'dole', hlavicka, className, rz }: PonukaAkciiProps) {
  const id = useId()
  const [otvorena, setOtvorena] = useState(false)
  const obal = useRef<HTMLDivElement>(null)
  const spustac = useRef<HTMLButtonElement>(null)
  const ponuka = useRef<HTMLDivElement>(null)
  /** kam dať focus po otvorení: prvá / posledná položka; null = nechať na tlačidle (otvorenie myšou) */
  const ciel = useRef<'prva' | 'posledna' | null>(null)

  const prvky = () => [...(ponuka.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])]

  // poloha ponuky voči oknu (fixed) – nad tlačidlom alebo pod ním podľa miesta; spodná lišta zakrýva spodok okna
  useLayoutEffect(() => {
    if (!otvorena) return
    const p = ponuka.current
    const t = spustac.current
    if (!p || !t) return
    const umiestni = () => {
      p.style.left = '0px'
      p.style.top = '0px'
      // začiatok súradníc fixed prvku (predok s transformáciou, napr. zásuvka, ho posúva)
      const zaklad = p.getBoundingClientRect()
      const r = t.getBoundingClientRect()
      const sirka = p.offsetWidth
      const vyska = p.offsetHeight
      const OKRAJ = 8
      const MEDZERA = 4
      const vpravoOkna = document.documentElement.clientWidth
      const lista = document.querySelector<HTMLElement>('[data-rz="spodna-lista"]')
      const dno = Math.min(window.innerHeight, lista && !lista.contains(t) ? lista.getBoundingClientRect().top : Infinity)
      const x = Math.min(Math.max(zarovnanie === 'vpravo' ? r.right - sirka : r.left, OKRAJ), Math.max(OKRAJ, vpravoOkna - sirka - OKRAJ))
      const dole = r.bottom + MEDZERA
      const hore = r.top - MEDZERA - vyska
      const zmestiDole = dole + vyska <= dno - OKRAJ
      const zmestiHore = hore >= OKRAJ
      const y = smer === 'hore' ? (zmestiHore || !zmestiDole ? hore : dole) : zmestiDole || !zmestiHore ? dole : hore
      p.style.left = `${x - zaklad.left}px`
      p.style.top = `${y - zaklad.top}px`
    }
    umiestni()
    window.addEventListener('resize', umiestni)
    window.addEventListener('scroll', umiestni, true)
    return () => {
      window.removeEventListener('resize', umiestni)
      window.removeEventListener('scroll', umiestni, true)
    }
  }, [otvorena, zarovnanie, smer])

  useEffect(() => {
    if (!otvorena) return
    if (ciel.current) {
      const p = prvky()
      ;(ciel.current === 'prva' ? p[0] : p.at(-1))?.focus()
      ciel.current = null
    }
    const vedla = (e: PointerEvent) => {
      if (obal.current && !obal.current.contains(e.target as Node)) setOtvorena(false)
    }
    document.addEventListener('pointerdown', vedla)
    return () => document.removeEventListener('pointerdown', vedla)
  }, [otvorena])

  const zavri = (vratitFocus: boolean) => {
    setOtvorena(false)
    if (vratitFocus) spustac.current?.focus()
  }

  const klavesTlacidla = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      ciel.current = e.key === 'ArrowDown' ? 'prva' : 'posledna'
      if (otvorena) {
        const p = prvky()
        ;(e.key === 'ArrowDown' ? p[0] : p.at(-1))?.focus()
        ciel.current = null
      } else setOtvorena(true)
    }
  }

  const klavesPonuky = (e: KeyboardEvent<HTMLDivElement>) => {
    const p = prvky()
    const i = p.indexOf(document.activeElement as HTMLElement)
    const posun = (n: number) => {
      e.preventDefault()
      p[(n + p.length) % p.length]?.focus()
    }
    if (e.key === 'ArrowDown') posun(i + 1)
    else if (e.key === 'ArrowUp') posun(i < 0 ? p.length - 1 : i - 1)
    else if (e.key === 'Home') posun(0)
    else if (e.key === 'End') posun(p.length - 1)
    else if (e.key === 'Tab') setOtvorena(false)
  }

  const vyber = (akcia: () => void) => {
    zavri(true)
    akcia()
  }

  return (
    <div
      ref={obal}
      data-rz={rz}
      className={cx('relative inline-flex', className)}
      // otvorená ponuka nad ostatnými riadkami (⋯ v ďalších riadkoch má `relative z-10`)
      style={otvorena ? { zIndex: 40 } : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && otvorena) {
          e.preventDefault()
          e.stopPropagation()
          zavri(true)
        }
      }}
    >
      <button
        ref={spustac}
        type="button"
        id={`${id}-tlacidlo`}
        aria-haspopup="menu"
        aria-expanded={otvorena}
        aria-controls={otvorena ? `${id}-ponuka` : undefined}
        aria-label={nazov}
        onClick={() => {
          ciel.current = null
          setOtvorena((o) => !o)
        }}
        onKeyDown={klavesTlacidla}
        className={
          tlacidlo
            ? cx('inline-flex items-center transition-colors duration-150', triedaTlacidla)
            : cx('grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink aria-expanded:bg-card-2 aria-expanded:text-ink', triedaTlacidla)
        }
      >
        {tlacidlo ?? <Icon name="viac" />}
      </button>
      {otvorena && (
        <div
          ref={ponuka}
          id={`${id}-ponuka`}
          role="menu"
          aria-labelledby={`${id}-tlacidlo`}
          onKeyDown={klavesPonuky}
          className="fixed left-0 top-0 z-40 flex min-w-56 max-w-[calc(100vw-32px)] flex-col rounded-card bg-card p-1 text-ink tien"
        >
          {hlavicka && (
            <div role="presentation" className="px-3 pb-1 pt-2 text-sm font-medium text-ink-2">
              {hlavicka}
            </div>
          )}
          {polozky.map((p, i) => {
            if (p.druh === 'oddelovac') return <div key={i} role="separator" className="my-1 h-px bg-line" />
            if (p.druh === 'odkaz')
              return (
                <Link key={i} href={p.href} role="menuitem" tabIndex={-1} data-rz={p.rz} onClick={() => zavri(false)} className={cx(POLOZKA, 'text-ink')}>
                  {p.text}
                </Link>
              )
            if (p.druh === 'prepinac')
              return (
                <button
                  key={i}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={p.zapnuty}
                  tabIndex={-1}
                  data-rz={p.rz}
                  onClick={() => vyber(p.onClick)}
                  className={cx(POLOZKA, 'text-ink')}
                >
                  <span className="min-w-0 flex-1">{p.text}</span>
                  <span
                    aria-hidden="true"
                    className={cx('flex h-5 w-8 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150', p.zapnuty ? 'justify-end bg-accent' : 'bg-card-3')}
                  >
                    <span className="size-4 rounded-full bg-card ramik" />
                  </span>
                </button>
              )
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={p.disabled}
                data-rz={p.rz}
                onClick={() => vyber(p.onClick)}
                className={cx(POLOZKA, p.nebezpecna ? 'text-error' : 'text-ink')}
              >
                {p.text}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
