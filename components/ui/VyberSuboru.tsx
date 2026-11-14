'use client'

import { useId, useRef, useState, type ChangeEvent, type ComponentProps, type DragEvent, type Ref } from 'react'
import { cx } from './cx'

export type VyberSuboruProps = Omit<ComponentProps<'input'>, 'type' | 'className' | 'value' | 'ref' | 'multiple'> & {
  /**
   * `pole` – tichý box s bielym tlačidlom s rámikom (formuláre: sprievodca, logo, Excel zákazky);
   * `hlavne` – hlavné (čierne) tlačidlo bez boxu (import cenníka)
   */
  vzhlad?: 'pole' | 'hlavne'
  /** okraj obalu (`mt-1`, `mt-3`) */
  className?: string
  /** názov vybraného súboru zvonka (`null` = nevybraný) – keď formulár výber sám vymaže; bez neho podľa posledného výberu */
  nazovSuboru?: string | null
  /** súbor sa dá na pole aj pretiahnuť (predvolene áno; import cenníka má vlastnú plochu na pretiahnutie) */
  pretiahnutie?: boolean
  ref?: Ref<HTMLInputElement>
}

const TLACIDLO = {
  pole: 'min-h-11 rounded-xl bg-card px-4 text-[14px] font-bold text-ink ramik-pola hover:bg-card-2',
  hlavne: 'min-h-11 rounded-xl bg-accent px-4 text-[14px] font-bold text-na-akcente hover:bg-accent-hover',
} as const

const OBAL = {
  pole: 'rounded-xl border border-dashed border-ramik-2 bg-card p-1.5 text-sm font-medium text-ink-2',
  hlavne: 'text-sm font-medium text-ink-2',
} as const

/**
 * Výber súboru po slovensky bez ohľadu na jazyk prehliadača (natívne pole píše „Choose File / No file chosen“ podľa
 * prehliadača): tlačidlo „Vybrať súbor“ a vedľa názov vybraného súboru alebo „Nie je vybraný žiadny súbor“.
 * Natívny `input type="file"` ostáva v DOM (vizuálne skrytý, s `accept`, menom zo štítku formulára) – berie focus
 * Tabom a otvára výber Enterom aj Medzerníkom, čítačka prečíta štítok a ako popis stav výberu; obrys focusu má
 * viditeľné tlačidlo. Klik na tlačidlo aj na názov otvorí výber, súbor sa dá na pole aj pretiahnuť.
 */
export function VyberSuboru({
  vzhlad = 'pole',
  className,
  nazovSuboru,
  pretiahnutie = true,
  ref,
  id,
  onChange,
  disabled,
  'aria-describedby': describedBy,
  ...rest
}: VyberSuboruProps) {
  const vlastneId = useId()
  const idPola = id ?? vlastneId
  const idStavu = `${idPola}-stav`
  const vstup = useRef<HTMLInputElement | null>(null)
  const [vybrany, setVybrany] = useState<string | null>(null)
  const [tahanie, setTahanie] = useState(false)
  const nazov = nazovSuboru === undefined ? vybrany : nazovSuboru

  const nastavRef = (el: HTMLInputElement | null) => {
    vstup.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }

  const zmena = (e: ChangeEvent<HTMLInputElement>) => {
    setVybrany(e.currentTarget.files?.[0]?.name ?? null)
    onChange?.(e)
  }

  const pustenie = (e: DragEvent<HTMLDivElement>) => {
    setTahanie(false)
    const subor = e.dataTransfer.files[0]
    const pole = vstup.current
    if (!pretiahnutie || !subor || !pole || disabled) return
    e.preventDefault()
    const prenos = new DataTransfer()
    prenos.items.add(subor)
    pole.files = prenos.files
    pole.dispatchEvent(new Event('change', { bubbles: true }))
  }

  return (
    <div
      className={cx('relative flex min-w-0 items-center gap-3', OBAL[vzhlad], tahanie && 'ring-2 ring-accent', className)}
      // klik kdekoľvek v poli otvorí výber (aj keď je pole v <label> – predvolená akcia štítku sa zruší, inak by sa
      // výber otvoril dvakrát); klik, ktorý pošle samotné pole, sa neopakuje
      onClick={(e) => {
        if (e.target === vstup.current) return
        e.preventDefault()
        vstup.current?.click()
      }}
      onDragOver={(e) => {
        if (!pretiahnutie || disabled || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setTahanie(true)
      }}
      onDragLeave={() => setTahanie(false)}
      onDrop={pustenie}
    >
      <input
        {...rest}
        ref={nastavRef}
        id={idPola}
        type="file"
        disabled={disabled}
        aria-describedby={[describedBy, idStavu].filter(Boolean).join(' ')}
        onChange={zmena}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cx(
          'inline-flex shrink-0 cursor-pointer items-center peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-disabled:cursor-default peer-disabled:opacity-50',
          TLACIDLO[vzhlad],
        )}
      >
        Vybrať súbor
      </span>
      <span id={idStavu} aria-hidden="true" className="min-w-0 truncate">
        {nazov ?? 'Nie je vybraný žiadny súbor'}
      </span>
    </div>
  )
}
