'use client'

import { Children, useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { cx } from './cx'
import { Icon } from './Icon'

export type DialogProps = {
  /** dialóg je otvorený (zatvorený sa nevykreslí) */
  otvoreny: boolean
  /** krížik, Esc a klik vedľa dialógu */
  onZavri: () => void
  /** nadpis dialógu (18 px / 700) – zároveň jeho prístupný názov */
  nadpis: ReactNode
  /** jedna veta pod nadpisom – prístupný popis */
  popis?: ReactNode
  /** telo dialógu; bez neho (potvrdenie s vetou a tlačidlami) sa telo nevykreslí – pod popisom nie je prázdne miesto */
  children?: ReactNode
  /**
   * spodok dialógu (tlačidlá) – pri dlhom obsahu ostáva viditeľný. Tlačidlá stoja vpravo, **vedľajšie (Zrušiť) vľavo
   * od hlavného** – to isté pravidlo ako spodná lišta predlohy (Späť · Ďalej) a pätka formulára (`PataFormulara`).
   */
  paticka?: ReactNode
  /**
   * `stred` = okno uprostred (predvolené), `panel` = panel sprava cez celú výšku (na mobile cez celú obrazovku),
   * `harok` = na mobile hárok od spodu cez celú šírku (najviac 88 % výšky), od 768 px panel sprava 400 px (rozpočet
   * naživo v užšom okne)
   */
  vzhlad?: 'stred' | 'panel' | 'harok'
  /** šírka okna `stred`: `uzky` 480 px (predvolené), `siroky` 720 px */
  sirka?: 'uzky' | 'siroky'
  /** `data-rz` pre testy */
  rz?: string
}

/**
 * Modálny dialóg Vzhľadu B (krátke formuláre, údaje, Podrobnosti položky, panel asistenta / zostavy): natívny
 * `<dialog>` s `showModal()`, takže obsah pod ním je `inert` a focus ostáva v ňom. Biela plocha, polomer 12 px, mäkký
 * tieň (`tien` – §2: tieň iba pri dialógu, paneli a ponuke), podklad stmavený, žiadny nábeh.
 *
 * - Focus po otvorení: prvok s atribútom `data-autofocus` (napr. prvé pole), inak prvý ovládací prvok (krížik).
 * - Zatvorenie: krížik „Zavrieť“, Esc (cez spoločnú obsluhu aplikácie s prioritou dialógu – nezavrie nič pod ním)
 *   a klik na podklad. Po zatvorení sa focus vráti na prvok, ktorý dialóg otvoril.
 * - Nadpis je `h2` (prístupný názov), `popis` je prístupný popis.
 *
 * ```tsx
 * <Dialog otvoreny={o} onZavri={() => setO(false)} nadpis="Nová zákazka"
 *   paticka={<><Button variant="quiet" onClick={…}>Zrušiť</Button><Button type="submit" form="f">Založiť</Button></>}>
 *   <form id="f">…</form>
 * </Dialog>
 * ```
 */
/**
 * Pätka dialógu a panela: linka `line` cez celú šírku okna (ako horná linka spodnej lišty), tlačidlá vpravo, vedľajšie
 * vľavo od hlavného. Pre formulár v tele dialógu (stav tlačidiel patrí formuláru) daj triedu `PATA_DIALOGU_V_TELE`.
 */
export const PATA_DIALOGU = 'flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3 md:px-6'

/**
 * Tlačidlá formulára v tele dialógu (`Dialog` bez `paticka`) vo vzhľade pätky dialógu: záporný okraj ruší odsadenie
 * tela (px-5 / md:px-6, pb-5 / md:pb-6) – Nová zákazka, Klient a adresa, Zmeniť stav, Upraviť výraz.
 */
export const PATA_DIALOGU_V_TELE = `-mx-5 -mb-5 mt-6 md:-mx-6 md:-mb-6 ${PATA_DIALOGU}`

export function Dialog(props: DialogProps) {
  if (!props.otvoreny) return null
  return <OtvorenyDialog {...props} />
}

function OtvorenyDialog({ onZavri, nadpis, popis, children, paticka, vzhlad = 'stred', sirka = 'uzky', rz }: DialogProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const id = useId()
  useEsc(true, PRIORITA_ESC.nahlad, onZavri)

  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    const predtym = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!d.open) d.showModal()
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (d.open) d.close()
      if (predtym?.isConnected) predtym.focus({ preventScroll: true })
    }
  }, [])

  const panel = vzhlad === 'panel'
  const harok = vzhlad === 'harok'
  const maTelo = Children.toArray(children).length > 0
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-nadpis`}
      aria-describedby={popis ? `${id}-popis` : undefined}
      data-rz={rz}
      onCancel={(e) => {
        // Esc rieši spoločná obsluha (useEsc) – natívne zatvorenie by obišlo stav komponentu
        e.preventDefault()
        onZavri()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onZavri()
      }}
      className={cx(
        'max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgb(14_16_32/0.5)]',
        panel
          ? 'm-0 ml-auto h-dvh w-full md:w-[480px]'
          : harok
            ? 'mx-0 mb-0 mt-auto w-full md:m-0 md:ml-auto md:h-dvh md:w-[400px]'
            : 'm-auto w-[min(calc(100vw-32px),var(--sirka))]',
      )}
      style={panel || harok ? undefined : ({ '--sirka': sirka === 'siroky' ? '720px' : '480px' } as CSSProperties)}
    >
      <div
        className={cx(
          'flex flex-col bg-card tien',
          panel
            ? 'h-full md:rounded-l-card'
            : harok
              ? 'max-h-[88dvh] rounded-t-card md:h-full md:max-h-none md:rounded-l-card md:rounded-tr-none'
              : 'max-h-[calc(100dvh-32px)] rounded-card',
        )}
      >
        <header className={cx('flex items-start gap-3 px-5 pt-4 md:px-6 md:pt-5', !maTelo && 'pb-3 md:pb-4')}>
          <div className="min-w-0 flex-1 py-2.5">
            <h2 id={`${id}-nadpis`} className="text-lg font-extrabold leading-6 tracking-[-0.01em] wrap-break-word">
              {nadpis}
            </h2>
            {popis && (
              <p id={`${id}-popis`} className="mt-1 text-sm text-ink-2">
                {popis}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onZavri}
            aria-label="Zavrieť"
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            <Icon name="zavriet" />
          </button>
        </header>
        {maTelo && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-2 md:px-6 md:pb-6">{children}</div>}
        {paticka && <footer className={PATA_DIALOGU}>{paticka}</footer>}
      </div>
    </dialog>
  )
}
