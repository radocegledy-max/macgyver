'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { eur, NB, plural, type VysledokModulu } from '@/lib/kalkulacia'
import { stavKroku, suhrnKroku, type KrokVyberu, type VybranyKrok } from '@/lib/konfigurator/vyber'
import { CHYBA_PRAZDNEHO_NAZVU, NAJDLHSI_NAZOV_SEKCIE, pridajSekciu } from '@/lib/operacie'
import type { PolozkaPalety } from '@/lib/paleta'
import { navrhPolozky } from '@/lib/asistent/pohlad'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'

export type KrokyKonfiguratoraProps = {
  kroky: readonly KrokVyberu[]
  aktivny: KrokVyberu | null
  vm: VysledokModulu
  onVyber: (k: VybranyKrok) => void
}

/** Návrhy asistenta k položkám kroku (duchové riadky sú pri položkách) – tichá zmienka pod stavom. */
function NavrhyKroku({ krok, vm }: { krok: KrokVyberu; vm: VysledokModulu }) {
  const navrhy = useRozpocet((s) => s.navrhy)
  const ids = krok.sekciaId === null ? [] : (vm.sekcie.find((x) => x.sekciaId === krok.sekciaId)?.polozky ?? [])
  const pocet = ids.filter((id) => navrhPolozky(navrhy, id) !== undefined).length
  if (pocet === 0) return null
  return <span className="block text-[13px] leading-5 text-ink-2">AI: {plural(pocet, 'návrh', 'návrhy', 'návrhov')}</span>
}

/** Stav kroku pod názvom: počet a suma, upozornenie, alebo „Nič nevybrané“. */
function TextStavu({ krok, vm }: { krok: KrokVyberu; vm: VysledokModulu }) {
  const s = suhrnKroku(krok, vm)
  const stav = stavKroku(s)
  if (stav === 'upozornenie') {
    const text = [s.bezCeny > 0 ? `${s.bezCeny}${NB}bez ceny` : null, s.bezMnozstva > 0 ? `${s.bezMnozstva}${NB}bez množstva` : null]
      .filter(Boolean)
      .join(' · ')
    return <span className="block truncate text-[13px] font-medium leading-5 text-warn-ink">{text}</span>
  }
  if (stav === 'prazdna') return <span className="block text-[13px] leading-5 text-ink-3">Nič nevybrané</span>
  return (
    <span className="block truncate text-[13px] leading-5 text-ink-2 num">
      {plural(s.pocet, 'položka', 'položky', 'položiek')} · {eur(s.predaj)}
    </span>
  )
}

/**
 * Kroky konfigurátora = sekcie (KONCEPT-2 §3.1): od 1 024 px zvislý zoznam vľavo (lepí sa pri posúvaní), pod tým
 * vodorovný pás. Pri každom kroku číslo, názov, počet vybraných položiek a suma, alebo upozornenie. Aktívny krok má
 * `aria-current="step"`. „Pridať sekciu“ (s právom meniť) – pole názvu, Enter pridá a otvorí ju, Esc zruší; aj akcia
 * palety Ctrl K.
 */
export function KrokyKonfiguratora({ kroky, aktivny, vm, onVyber }: KrokyKonfiguratoraProps) {
  const obchod = useObchod()
  const { kod, katalog, upravy, korenRef } = useKonfigurator()
  const zoznam = useRef<HTMLOListElement>(null)
  const pole = useRef<HTMLInputElement>(null)
  const idChyby = useId()
  const [novaSekcia, setNovaSekcia] = useState<{ text: string; chyba: string | null } | null>(null)

  // vodorovný pás: aktívny krok sa posunie do pohľadu (iba v páse – stránka sa neposúva)
  useEffect(() => {
    const ol = zoznam.current
    const li = ol?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement
    if (!ol || !li || ol.scrollWidth <= ol.clientWidth) return
    const vlavo = li.offsetLeft - ol.offsetLeft
    if (vlavo < ol.scrollLeft || vlavo + li.offsetWidth > ol.scrollLeft + ol.clientWidth) ol.scrollLeft = Math.max(0, vlavo - 16)
  }, [aktivny?.id])

  const otvorPridanie = () => {
    flushSync(() => setNovaSekcia({ text: '', chyba: null }))
    pole.current?.focus()
  }
  const otvorRef = useRef(otvorPridanie)
  useLayoutEffect(() => {
    otvorRef.current = otvorPridanie
  })
  const akciePalety = useMemo<PolozkaPalety[]>(
    () =>
      upravy
        ? [
            {
              id: 'akcia-pridat-sekciu',
              tag: '+',
              nazov: 'Pridať sekciu',
              druh: `Akcia · ${katalog.nazov}`,
              skupina: katalog.skupina,
              odZnakov: 1,
              ciel: { akcia: () => otvorRef.current() },
            },
          ]
        : [],
    [upravy, katalog],
  )
  usePolozkyPalety(akciePalety)

  const pridaj = () => {
    if (!novaSekcia) return
    const nazov = novaSekcia.text.trim().slice(0, NAJDLHSI_NAZOV_SEKCIE).trim()
    if (!nazov) {
      setNovaSekcia({ ...novaSekcia, chyba: CHYBA_PRAZDNEHO_NAZVU })
      return
    }
    const id = globalThis.crypto.randomUUID()
    if (!obchod.vykonaj(pridajSekciu(kod, id, nazov)).ok) return
    flushSync(() => {
      setNovaSekcia(null)
      onVyber({ sekciaId: id, klucCennika: null })
    })
    oznamCitacke(korenRef.current, `Pridaná sekcia „${nazov}“.`)
    korenRef.current?.querySelector<HTMLElement>('[data-rz="vyber-nadpis"]')?.focus()
  }

  return (
    <nav aria-label="Sekcie konfigurátora" className="min-w-0 rounded-3xl bg-card p-2 elev-card @lap:sticky @lap:top-4">
      <ol ref={zoznam} className="flex gap-1 overflow-x-auto @lap:max-h-[calc(100dvh-9rem)] @lap:flex-col @lap:overflow-x-visible @lap:overflow-y-auto">
        {kroky.map((k, i) => {
          const zapnuty = aktivny?.id === k.id
          return (
            <li key={k.id} className="shrink-0 @lap:shrink">
              <button
                type="button"
                aria-current={zapnuty ? 'step' : undefined}
                onClick={() => onVyber({ sekciaId: k.sekciaId, klucCennika: k.klucCennika })}
                className={cx(
                  'flex min-h-14 w-full max-w-[17rem] items-center gap-3 rounded-2xl px-2.5 py-2 text-left @lap:max-w-none',
                  zapnuty ? 'bg-card-2' : 'hover:bg-card-2',
                )}
              >
                <span
                  className={cx(
                    'grid size-9 shrink-0 place-items-center rounded-xl font-display text-sm font-bold num',
                    zapnuty ? 'bg-(--g-ink) text-card' : 'bg-card-2 text-ink-2',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-5 @lap:whitespace-normal @lap:wrap-break-word">{k.nazov}</span>
                  <TextStavu krok={k} vm={vm} />
                  <NavrhyKroku krok={k} vm={vm} />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {upravy &&
        (novaSekcia ? (
          <div className="mt-1 px-1 pb-1">
            <label className="block">
              <span className="block px-1 text-xs text-ink-2">Názov sekcie</span>
              <input
                ref={pole}
                type="text"
                value={novaSekcia.text}
                maxLength={NAJDLHSI_NAZOV_SEKCIE}
                aria-invalid={novaSekcia.chyba !== null || undefined}
                aria-describedby={novaSekcia.chyba ? idChyby : undefined}
                onChange={(e) => setNovaSekcia({ text: e.target.value, chyba: null })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    pridaj()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    setNovaSekcia(null)
                  }
                }}
                placeholder="napr. Práce murárske"
                className="mt-1 h-11 w-full rounded-xl bg-card-2 px-3 text-sm"
              />
            </label>
            {novaSekcia.chyba && (
              <p id={idChyby} role="alert" className="mt-1 px-1 text-[13px] font-medium text-error">
                {novaSekcia.chyba}
              </p>
            )}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={pridaj} className="h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-bg">
                Pridať
              </button>
              <button type="button" onClick={() => setNovaSekcia(null)} className="h-11 rounded-xl bg-card-2 px-4 text-sm font-semibold">
                Zrušiť
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            data-rz="pridat-sekciu"
            onClick={otvorPridanie}
            className="mt-1 flex h-11 w-full items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-(--g-ink) hover:bg-card-2"
          >
            <Icon name="plus" size={14} />
            Pridať sekciu
          </button>
        ))}
    </nav>
  )
}
