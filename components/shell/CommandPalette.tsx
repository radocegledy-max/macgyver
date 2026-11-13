'use client'

import { animate, utils } from 'animejs'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '@/components/ui/Icon'
import { Kbd } from '@/components/ui/Kbd'
import { cx } from '@/components/ui/cx'
import { useAnime } from '@/lib/anim/useAnime'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { filtrujPaletu, posunAktivnu, zakladnePolozkyPalety, type PolozkaPalety } from '@/lib/paleta'
import { useStavPalety } from './PaletaProvider'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from './pozadie'

const ZAKLAD = zakladnePolozkyPalety()
const ZAKLAD_SO_SPRAVOU = zakladnePolozkyPalety({ sprava: true })
const ZAKLAD_CITATELA = zakladnePolozkyPalety({ novy: false })
const POPIS = 'Hľadať konfigurátor, obrazovku alebo položku'

/**
 * Príkazová paleta Ctrl K (Main:839–863, logika Main:1392–1402 a Main:1508–1522). `sprava` = v základe aj „Správa“
 * (rola vidí aspoň jednu obrazovku Správy).
 * Vstup je combobox so zoznamom (listbox): šípky ↑/↓ cyklicky, Enter vykoná, Esc zavrie,
 * klik na pozadie zavrie. Focus ostáva v poli, aktívna položka je `aria-activedescendant`.
 */
export function CommandPalette({ sprava = false, novy = true }: { sprava?: boolean; novy?: boolean }) {
  const { otvorena, otvorenie, zavri, doplnkove } = useStavPalety()
  if (!otvorena || typeof document === 'undefined') return null
  // priamo do body: ostatný obsah stránky je pod paletou `inert` (ATRIBUT_VRSTVY)
  return createPortal(<OknoPalety key={otvorenie} zaklad={sprava ? ZAKLAD_SO_SPRAVOU : novy ? ZAKLAD : ZAKLAD_CITATELA} doplnkove={doplnkove} zavri={zavri} />, document.body)
}

function OknoPalety({
  zaklad,
  doplnkove,
  zavri,
}: {
  zaklad: readonly PolozkaPalety[]
  doplnkove: readonly PolozkaPalety[]
  zavri: () => void
}) {
  const router = useRouter()
  const id = useId()
  const [dopyt, setDopyt] = useState('')
  const [aktivna, setAktivna] = useState(0)
  const vstup = useRef<HTMLInputElement>(null)

  const vsetky = useMemo(() => [...zaklad, ...doplnkove], [zaklad, doplnkove])
  const vysledky = useMemo(() => filtrujPaletu(vsetky, dopyt), [vsetky, dopyt])
  const idPolozky = (i: number) => `${id}-p${i}`

  // otvorenie: opacity 0 → 1, y −12 → 0, scale 0,98 → 1, 200 ms outCubic (Main:1392)
  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    utils.set(koren, { opacity: 0, y: -12, scale: 0.98 })
    animate(koren, { opacity: 1, y: 0, scale: 1, duration: 200, ease: 'outCubic' })
  }, [])

  // pozadie je počas palety nedostupné (čítačka, Tab, testy si jej combobox nepletú s výbermi stránky); pri zatvorení
  // sa odblokuje hneď – zatvorenie vracia focus na prvok pod paletou a akcia (skok na položku) ho dáva do stránky ešte
  // pred odpojením palety (do `inert` prvku by focus nešiel)
  const odblokovane = useRef(false)
  useLayoutEffect(() => {
    zablokujPozadie()
    return () => {
      if (!odblokovane.current) odblokujPozadie()
    }
  }, [])
  const uvolniPozadie = () => {
    if (odblokovane.current) return
    odblokovane.current = true
    odblokujPozadie()
  }
  const zatvor = () => {
    uvolniPozadie()
    zavri()
  }

  useEsc(true, PRIORITA_ESC.paleta, zatvor)

  useEffect(() => {
    vstup.current?.focus()
  }, [])

  useEffect(() => {
    document.getElementById(`${id}-p${aktivna}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, aktivna])

  const vyber = (polozka: PolozkaPalety) => {
    zatvor()
    if ('akcia' in polozka.ciel) polozka.ciel.akcia()
    else router.push(polozka.ciel.href, { scroll: polozka.ciel.scroll ?? true })
  }

  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAktivna((a) => posunAktivnu(a, vysledky.length, e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const polozka = vysledky[aktivna]
      if (polozka) vyber(polozka)
    } else if (e.key === 'Tab') {
      // v dialógu je jediný ovládací prvok – focus ostáva v ňom
      e.preventDefault()
    }
  }

  const naPozadie = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) zatvor()
  }

  return (
    <div {...{ [ATRIBUT_VRSTVY]: '' }} className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 p-4 pt-[10vh]" onMouseDown={naPozadie}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Hľadať" className="w-full max-w-xl overflow-hidden rounded-3xl bg-card elev-pop">
        <label className="flex items-center gap-3 px-5">
          <Icon name="hladat" size={20} className="shrink-0 text-ink-3" />
          <span className="sr-only">{POPIS}</span>
          <input
            ref={vstup}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-zoznam`}
            aria-autocomplete="list"
            aria-activedescendant={vysledky.length > 0 ? idPolozky(aktivna) : undefined}
            value={dopyt}
            onChange={(e) => {
              setDopyt(e.target.value)
              setAktivna(0)
            }}
            onKeyDown={naKlaves}
            placeholder={POPIS}
            autoComplete="off"
            spellCheck={false}
            className="h-14 w-full bg-transparent text-base"
          />
          <Kbd className="shrink-0">Esc</Kbd>
        </label>
        <ul id={`${id}-zoznam`} role="listbox" aria-label="Výsledky hľadania" className="max-h-[52vh] overflow-auto p-2 pt-0">
          {vysledky.map((p, i) => (
            <li
              key={p.id}
              id={idPolozky(i)}
              role="option"
              aria-selected={i === aktivna}
              data-g={p.skupina}
              onClick={() => vyber(p)}
              className={cx(
                'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-left text-sm',
                i === aktivna ? 'bg-card-2 font-semibold' : 'hover:bg-card-2',
              )}
            >
              <span className="grid h-8 min-w-8 shrink-0 place-items-center rounded-lg bg-(--g-ink) px-1.5 text-xs font-bold text-card num">
                {p.tag}
              </span>
              <span className="min-w-0 flex-1 truncate">{p.nazov}</span>
              <span className="shrink-0 text-xs text-ink-3">{p.druh}</span>
            </li>
          ))}
        </ul>
        {vysledky.length === 0 && (
          <p role="status" className="px-5 pb-5 text-sm text-ink-2">
            Nič sa nenašlo.
          </p>
        )}
      </div>
    </div>
  )
}
