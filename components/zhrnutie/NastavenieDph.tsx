'use client'

import { useId, useState } from 'react'
import { buttonClass, ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { NumberInput } from '@/components/ui/NumberInput'
import { TRASY } from '@/lib/moduly'
import { POZNAMKA_PRENESENIA, zmenaPrenesenia, zmenaSadzby } from '@/lib/pohlady/zhrnutie'
import { useObchod, useRozpocet } from '@/lib/store/react'

/** Odkazy na stiahnutie ponuky a rozpočtu (sekundárne – hlavná cesta k ponuke je tlačidlo „Ponuka“). */
export const ODKAZY_EXPORTU = [
  { href: '/api/export/pdf', text: 'Ponuka PDF' },
  { href: '/api/export/xlsx', text: 'Rozpočet XLSX' },
] as const

/**
 * Nad rámec dizajnu (R21, export): riadok pod súčtami Zhrnutia v štýle lišty Stavby (Main:410–415).
 * „Sadzba DPH“ – pole v % ako „Prirážka modulu“, „Prenesenie daňovej povinnosti“ – zaškrtávacie políčko
 * ako v Sprievodcovi (Main:323), vpravo tlačidlo „Ponuka“ (obrazovka Ponuka pre klienta, Koncept 2 §5) a vedľa neho
 * sekundárne odkazy na stiahnutie PDF a XLSX (tlačidlá „link“). Zmena je operácia
 * `rozpocet.uprav` cez obchod (Späť, ukladanie). Rola Len na čítanie a odoslaná verzia: iba na čítanie.
 */
export function NastavenieDph({ sadzbaVPoli, prenesenie }: { sadzbaVPoli: string; prenesenie: boolean }) {
  const obchod = useObchod()
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const [chyba, setChyba] = useState<string | null>(null)
  const id = useId()

  const vykonaj = (operacie: Parameters<typeof obchod.vykonaj>[0]) => {
    const v = obchod.vykonaj(operacie)
    setChyba(v.ok ? null : v.chyba)
  }

  return (
    <div data-rz="dph-zakazky" className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <label htmlFor={`${id}-sadzba`} className="text-sm font-semibold">
          Sadzba DPH
        </label>
        <span className="flex h-11 items-center gap-1 rounded-xl bg-card-2 px-3">
          <NumberInput
            id={`${id}-sadzba`}
            data-k="dph:sadzba"
            value={sadzbaVPoli}
            readOnly={!upravy}
            aria-invalid={chyba !== null || undefined}
            aria-describedby={chyba ? `${id}-chyba` : undefined}
            onCommit={(text) => {
              const z = zmenaSadzby(obchod.stav().rozpocet, text)
              if (z.ok) vykonaj(z.operacie)
              else setChyba(z.chyba)
            }}
            className="w-12 bg-transparent text-right text-sm font-semibold num"
          />
          <span className="text-sm text-ink-2">%</span>
        </span>
        <label className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2 has-disabled:cursor-default has-disabled:hover:bg-transparent">
          <input
            type="checkbox"
            checked={prenesenie}
            disabled={!upravy}
            onChange={(e) => vykonaj(zmenaPrenesenia(obchod.stav().rozpocet, e.currentTarget.checked))}
            className="size-5 shrink-0 accent-(--g-ink) disabled:cursor-default"
          />
          Prenesenie daňovej povinnosti
        </label>
        <span className="flex flex-wrap items-center gap-x-1 gap-y-2 @tab:ml-auto">
          <ButtonLink href={TRASY.ponuka} variant="primary" size="md" className="mr-2">
            Ponuka
            <Icon name="sipkaVpravo" />
          </ButtonLink>
          {ODKAZY_EXPORTU.map((o) => (
            <a key={o.href} href={o.href} className={buttonClass({ variant: 'link', size: 'tight' })}>
              <Icon name="sipkaDole" size={14} strokeWidth={2.4} />
              {o.text}
            </a>
          ))}
        </span>
      </div>
      {prenesenie && <p className="mt-1 px-1 text-xs text-ink-2">{POZNAMKA_PRENESENIA}</p>}
      <div role="status">
        {chyba && (
          <p id={`${id}-chyba`} className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
            {chyba}
          </p>
        )}
      </div>
    </div>
  )
}
