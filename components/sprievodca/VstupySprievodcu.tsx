'use client'

import { cx } from '@/components/ui/cx'
import { POLIA, type ChybyFormulara, type DefiniciaPola, type FormularSprievodcu, type PoleFormulara } from '@/lib/sprievodca/formular'

/** Povinné polia (lib/sprievodca/formular.ts – `overFormular`). */
const POVINNE: ReadonlySet<PoleFormulara> = new Set(['typ', 'rozsah', 'plocha', 'standard'])

const ID_UPOZORNENIA_AI = 'rz-w-ai-pozor'

export type VstupySprievodcuProps = {
  formular: FormularSprievodcu
  chyby: ChybyFormulara
  chybaSuboru: string | null
  onZmena: (pole: PoleFormulara, hodnota: string) => void
  onPdf: (subor: File | null) => void
}

/**
 * Polia karty „Vstupy“ (Main:296–310): mriežka 2 stĺpce, od 768 px pole cez 1 stĺpec, inak cez oba; štítok 12 px,
 * box `h-11 rounded-xl bg-card-2`, jednotka vpravo. Typ objektu, rozsah a štandard ponúkajú hodnoty cez `datalist`
 * (R35). Pribudla Poznámka s nenápadným upozornením, že text a PDF dostane AI (bez osobných údajov klienta).
 * Hláška pri poli: `aria-invalid` + `aria-describedby`, box s červeným obrysom.
 */
export function VstupySprievodcu({ formular, chyby, chybaSuboru, onZmena, onPdf }: VstupySprievodcuProps) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      {POLIA.map((p) => (
        <PoleVstupu key={p.kluc} def={p} hodnota={formular[p.kluc]} chyba={chyby[p.kluc] ?? null} onZmena={(v) => onZmena(p.kluc, v)} />
      ))}
      <div className="col-span-2">
        <label className="block">
          <span className="block text-xs text-ink-2">Poznámka</span>
          <textarea
            data-w="poznamka"
            rows={3}
            value={formular.poznamka}
            onChange={(e) => onZmena('poznamka', e.target.value)}
            aria-invalid={chyby.poznamka ? true : undefined}
            aria-describedby={[chyby.poznamka ? 'rz-w-poznamka-chyba' : null, ID_UPOZORNENIA_AI].filter(Boolean).join(' ')}
            className={cx(
              'mt-1 block min-h-11 w-full resize-none rounded-xl bg-card-2 px-3 py-2.5 text-sm leading-5',
              chyby.poznamka && 'ring-2 ring-inset ring-error',
            )}
          />
        </label>
        {chyby.poznamka && (
          <p id="rz-w-poznamka-chyba" className="mt-1 text-xs font-medium text-error">
            {chyby.poznamka}
          </p>
        )}
        <p id={ID_UPOZORNENIA_AI} className="mt-1 text-xs text-ink-2">
          Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.
        </p>
      </div>
      <div className="col-span-2">
        <label className="block">
          <span className="block text-xs text-ink-2">PDF výkres</span>
          <input
            data-w="pdf"
            type="file"
            accept="application/pdf"
            onChange={(e) => onPdf(e.target.files?.[0] ?? null)}
            aria-invalid={chybaSuboru ? true : undefined}
            aria-describedby={[chybaSuboru ? 'rz-w-pdf-chyba' : null, ID_UPOZORNENIA_AI].filter(Boolean).join(' ')}
            className={cx(
              'mt-1 block w-full rounded-xl bg-card-2 p-1.5 text-sm text-ink-2 file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-card file:px-4 file:text-sm file:font-semibold file:text-ink',
              chybaSuboru && 'ring-2 ring-inset ring-error',
            )}
          />
        </label>
        {chybaSuboru && (
          <p id="rz-w-pdf-chyba" className="mt-1 text-xs font-medium text-error">
            {chybaSuboru}
          </p>
        )}
      </div>
    </div>
  )
}

function PoleVstupu({ def, hodnota, chyba, onZmena }: { def: DefiniciaPola; hodnota: string; chyba: string | null; onZmena: (v: string) => void }) {
  const id = `rz-w-${def.kluc}`
  return (
    <div className="col-span-2 md:col-span-1">
      <label className="block">
        <span className="block text-xs text-ink-2">{def.stitok}</span>
        <span className={cx('mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3', chyba && 'ring-2 ring-inset ring-error')}>
          <input
            id={id}
            data-w={def.kluc}
            type={def.typ}
            inputMode={def.inputMode}
            value={hodnota}
            onChange={(e) => onZmena(e.target.value)}
            autoComplete="off"
            list={def.moznosti ? `${id}-moznosti` : undefined}
            aria-required={POVINNE.has(def.kluc) ? true : undefined}
            aria-invalid={chyba ? true : undefined}
            aria-describedby={chyba ? `${id}-chyba` : undefined}
            className="w-full min-w-0 bg-transparent text-sm num"
          />
          <span className="shrink-0 text-sm text-ink-2">{def.jednotka}</span>
        </span>
      </label>
      {def.moznosti && (
        <datalist id={`${id}-moznosti`}>
          {def.moznosti.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      )}
      {chyba && (
        <p id={`${id}-chyba`} className="mt-1 text-xs font-medium text-error">
          {chyba}
        </p>
      )}
    </div>
  )
}
