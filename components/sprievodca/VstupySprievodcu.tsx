'use client'

import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { Pole, TextovePole, TRIEDA_STITKU } from '@/components/ui/Pole'
import { PoleDatumu } from '@/components/ui/PoleDatumu'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { POLIA, ZASTUPNY_POZNAMKY, zvolenyNavrh, type ChybyFormulara, type DefiniciaPola, type FormularSprievodcu, type PoleFormulara } from '@/lib/sprievodca/formular'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { POVINNE_POLIA } from './zadanie'

const ID_UPOZORNENIA_AI = 'rz-w-ai-pozor'

const HLAVNE = POLIA.filter((p) => POVINNE_POLIA.has(p.kluc))
const DALSIE = POLIA.filter((p) => !POVINNE_POLIA.has(p.kluc))

export type VstupySprievodcuProps = {
  formular: FormularSprievodcu
  chyby: ChybyFormulara
  chybaSuboru: string | null
  /** názov vybraného PDF (null = nevybrané) */
  nazovPdf: string | null
  onZmena: (pole: PoleFormulara, hodnota: string) => void
  onPdf: (subor: File | null) => void
  /** „Ďalšie údaje (nepovinné)“ rozbalené (riadi sprievodca – chyba v nich ich rozbalí) */
  dalsieOtvorene: boolean
  onDalsie: (otvorene: boolean) => void
}

/**
 * Vstupy sprievodcu v boxe formulára (Vzhľad B §4.8): hneď viditeľné sú iba povinné polia – typ objektu, rozsah,
 * plocha a štandard; typ, rozsah a štandard majú pod poľom návrhy na klik (tlačidlá s `aria-pressed`, vyplnia text,
 * ktorý sa dá prepísať) a `datalist` (R35). Ostatné (výška, počty miestností, rozpočet klienta, termín, poznámka,
 * PDF výkres) sú pod tichým „Ďalšie údaje (nepovinné)“ za linkou. Polia sú `components/ui/Pole` (štítok nad poľom, 44 px, chyba
 * rámikom a hláškou pod poľom – `aria-invalid`, `aria-describedby`); termín je pole dátumu D. M. RRRR s kalendárom,
 * PDF výber súboru po slovensky. Háčiky `data-w="<pole>"` (focus na prvé chybné pole, testy).
 */
export function VstupySprievodcu({ formular, chyby, chybaSuboru, nazovPdf, onZmena, onPdf, dalsieOtvorene, onDalsie }: VstupySprievodcuProps) {
  const idPdf = useId()
  return (
    <div>
      <div className="flex flex-col gap-6 px-5 py-5">
        {HLAVNE.map((p) => (
          <PoleVstupu key={p.kluc} def={p} hodnota={formular[p.kluc]} chyba={chyby[p.kluc] ?? null} onZmena={(v) => onZmena(p.kluc, v)} />
        ))}
      </div>
      <Rozbalenie
        nazov="Ďalšie údaje (nepovinné)"
        popis="výška, miestnosti, rozpočet, termín, poznámka, PDF výkres"
        otvorene={dalsieOtvorene}
        onPrepni={onDalsie}
        rz="dalsie-udaje"
        className="border-t border-line-2 px-3 py-1.5"
        triedaTlacidla="text-[14px] text-ink hover:text-ink"
        triedaObsahu="px-2 pb-4 pt-3"
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
          {DALSIE.map((p) => (
            <PoleVstupu key={p.kluc} def={p} hodnota={formular[p.kluc]} chyba={chyby[p.kluc] ?? null} onZmena={(v) => onZmena(p.kluc, v)} />
          ))}
        </div>
        <TextovePole
          popis="Poznámka"
          data-w="poznamka"
          rows={3}
          value={formular.poznamka}
          onChange={(e) => onZmena('poznamka', e.target.value)}
          placeholder={ZASTUPNY_POZNAMKY}
          chyba={chyby.poznamka}
          aria-describedby={ID_UPOZORNENIA_AI}
          className="mt-5"
        />
        <div className="mt-5 flex flex-col gap-1.5">
          <label htmlFor={idPdf} className={TRIEDA_STITKU}>
            PDF výkres
          </label>
          <VyberSuboru
            id={idPdf}
            data-w="pdf"
            accept="application/pdf"
            nazovSuboru={nazovPdf}
            onChange={(e) => onPdf(e.target.files?.[0] ?? null)}
            aria-invalid={chybaSuboru ? true : undefined}
            aria-describedby={[chybaSuboru ? 'rz-w-pdf-chyba' : null, ID_UPOZORNENIA_AI].filter(Boolean).join(' ')}
            className={cx(chybaSuboru && 'ring-2 ring-inset ring-error')}
          />
          {chybaSuboru && (
            <span id="rz-w-pdf-chyba" className="text-sm font-medium text-error">
              {chybaSuboru}
            </span>
          )}
        </div>
        <p id={ID_UPOZORNENIA_AI} className="mt-3 text-sm font-medium text-ink-2">
          Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.
        </p>
      </Rozbalenie>
    </div>
  )
}

function PoleVstupu({ def, hodnota, chyba, onZmena }: { def: DefiniciaPola; hodnota: string; chyba: string | null; onZmena: (v: string) => void }) {
  const id = `rz-w-${def.kluc}`
  if (def.typ === 'date') {
    // neplatný text ide do formulára – overenie ho odmietne s hláškou pri poli (nikdy sa ticho nezmení na „bez termínu“)
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className={TRIEDA_STITKU}>
          {def.stitok}
        </label>
        <PoleDatumu
          id={id}
          data-w={def.kluc}
          value={hodnota}
          onChange={onZmena}
          onNeplatny={onZmena}
          chyba={chyba}
          className="min-h-11 rounded-xl bg-card pl-3 ramik-pola"
          triedaChyby="shadow-[inset_0_0_0_2px_var(--color-error)]!"
          triedaPola="text-base num"
        />
      </div>
    )
  }
  const povinne = POVINNE_POLIA.has(def.kluc)
  return (
    <div className={cx('min-w-0', def.kluc === 'plocha' && 'sm:max-w-60')}>
      <Pole
        id={id}
        data-w={def.kluc}
        popis={def.stitok}
        type={def.typ}
        inputMode={def.inputMode}
        value={hodnota}
        onChange={(e) => onZmena(e.target.value)}
        placeholder={def.zastupny}
        list={def.moznosti ? `${id}-moznosti` : undefined}
        aria-required={povinne ? true : undefined}
        jednotka={def.jednotka || undefined}
        chyba={chyba}
        className="num"
      />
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
    </div>
  )
}

/**
 * Návrhy hodnôt pod poľom (typ objektu, rozsah, štandard): tlačidlá 44 px s rámikom; zvolený návrh má plochu
 * a rámik akcentu (ako vybraná dlaždica) a `aria-pressed`. Klik vyplní pole – text sa dá ďalej upraviť alebo
 * napísať úplne iný.
 */
function Navrhy({ def, hodnota, onZmena }: { def: DefiniciaPola; hodnota: string; onZmena: (v: string) => void }) {
  const zvoleny = zvolenyNavrh(def.moznosti ?? [], hodnota)
  return (
    <div role="group" aria-label={`Návrhy – ${def.stitok}`} data-w={`navrhy-${def.kluc}`} className="mt-2 flex flex-wrap gap-2">
      {(def.moznosti ?? []).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={m === zvoleny}
          onClick={() => onZmena(m)}
          className={cx(
            'inline-flex min-h-11 items-center rounded-xl px-3.5 text-[14px] font-bold transition-colors duration-150',
            m === zvoleny ? 'bg-vybrany text-accent-ink ramik-vybrany' : 'bg-card text-ink-2 ramik-pola hover:bg-card-2 hover:text-ink',
          )}
        >
          {m}
        </button>
      ))}
    </div>
  )
}
