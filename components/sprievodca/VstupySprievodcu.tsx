'use client'

import { cx } from '@/components/ui/cx'
import { PoleDatumu } from '@/components/ui/PoleDatumu'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { POLIA, ZASTUPNY_POZNAMKY, zvolenyNavrh, type ChybyFormulara, type DefiniciaPola, type FormularSprievodcu, type PoleFormulara } from '@/lib/sprievodca/formular'

/** Povinné polia (lib/sprievodca/formular.ts – `overFormular`). */
const POVINNE: ReadonlySet<PoleFormulara> = new Set(['typ', 'rozsah', 'plocha', 'standard'])

const ID_UPOZORNENIA_AI = 'rz-w-ai-pozor'

export type VstupySprievodcuProps = {
  formular: FormularSprievodcu
  chyby: ChybyFormulara
  chybaSuboru: string | null
  /** názov vybraného PDF (null = nevybrané) */
  nazovPdf: string | null
  onZmena: (pole: PoleFormulara, hodnota: string) => void
  onPdf: (subor: File | null) => void
}

/**
 * Polia karty „Vstupy“ (Main:296–310): mriežka 2 stĺpce, od 768 px pole cez 1 stĺpec, inak cez oba; štítok 12 px,
 * box `h-11 rounded-xl bg-card-2`, jednotka vpravo. Typ objektu, rozsah a štandard majú pod poľom návrhy na klik
 * (tlačidlá s `aria-pressed`, vyplnia text, ktorý sa dá prepísať) a `datalist` (R35); ostatné polia ukážkový zástupný
 * text. Pribudla Poznámka s nenápadným upozornením, že text a PDF dostane AI (bez osobných údajov klienta).
 * Hláška pri poli: `aria-invalid` + `aria-describedby`, box s červeným obrysom. Termín je pole dátumu D. M. RRRR
 * s kalendárom (`PoleDatumu`), PDF výkres výber súboru po slovensky (`VyberSuboru`) – nezávisle od jazyka prehliadača.
 */
export function VstupySprievodcu({ formular, chyby, chybaSuboru, nazovPdf, onZmena, onPdf }: VstupySprievodcuProps) {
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
            placeholder={ZASTUPNY_POZNAMKY}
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
          <VyberSuboru
            data-w="pdf"
            accept="application/pdf"
            nazovSuboru={nazovPdf}
            onChange={(e) => onPdf(e.target.files?.[0] ?? null)}
            aria-invalid={chybaSuboru ? true : undefined}
            aria-describedby={[chybaSuboru ? 'rz-w-pdf-chyba' : null, ID_UPOZORNENIA_AI].filter(Boolean).join(' ')}
            className={cx('mt-1', chybaSuboru && 'ring-2 ring-inset ring-error')}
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
  if (def.typ === 'date') {
    // neplatný text ide do formulára – overenie ho odmietne s hláškou pri poli (nikdy sa ticho nezmení na „bez termínu“)
    return (
      <div className="col-span-2 md:col-span-1">
        <label htmlFor={id} className="block text-xs text-ink-2">
          {def.stitok}
        </label>
        <PoleDatumu
          id={id}
          data-w={def.kluc}
          value={hodnota}
          onChange={onZmena}
          onNeplatny={onZmena}
          chyba={chyba}
          className="mt-1 h-11 rounded-xl bg-card-2 pl-3"
          triedaPola="text-sm num"
        />
      </div>
    )
  }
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
            placeholder={def.zastupny}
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
        <>
          <datalist id={`${id}-moznosti`}>
            {def.moznosti.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <Navrhy def={def} hodnota={hodnota} onZmena={onZmena} />
        </>
      )}
      {chyba && (
        <p id={`${id}-chyba`} className="mt-1 text-xs font-medium text-error">
          {chyba}
        </p>
      )}
    </div>
  )
}

/**
 * Návrhy hodnôt pod poľom (typ objektu, rozsah, štandard): malé tlačidlá v štýle čipov; zvolený návrh má farbu
 * skupiny a `aria-pressed`. Klik vyplní pole – text sa dá ďalej upraviť alebo napísať úplne iný.
 */
function Navrhy({ def, hodnota, onZmena }: { def: DefiniciaPola; hodnota: string; onZmena: (v: string) => void }) {
  const zvoleny = zvolenyNavrh(def.moznosti ?? [], hodnota)
  return (
    <div role="group" aria-label={`Návrhy – ${def.stitok}`} data-w={`navrhy-${def.kluc}`} className="mt-1.5 flex flex-wrap gap-1.5">
      {(def.moznosti ?? []).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={m === zvoleny}
          onClick={() => onZmena(m)}
          className={cx(
            'inline-flex min-h-9 items-center rounded-lg px-2.5 text-[13px] font-medium',
            m === zvoleny ? 'bg-(--g-soft) text-(--g-ink)' : 'bg-card-2 text-ink-2 hover:text-ink',
          )}
        >
          {m}
        </button>
      ))}
    </div>
  )
}
