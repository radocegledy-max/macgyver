'use client'

import { Pole } from '@/components/ui/Pole'
import { chybaObsadenejPredpony, chybaTvaruPredpony, firmaSPredponou, MAX_PREDPONA, ukazkaCisla, upravPredponu, type CislovanieFiriem } from '@/lib/firmy/cislovanie'

/**
 * Chyba predpony ešte pred uložením (rovnaké hlášky ako server): zlý tvar alebo predpona inej firmy. `firmaId` = firma
 * v úprave (pri založení null).
 */
export function chybaPredponyVoFormulari(predpona: string, cislovanie: CislovanieFiriem, firmaId: string | null): string | null {
  const tvar = chybaTvaruPredpony(predpona)
  if (tvar) return tvar
  const ina = firmaSPredponou(cislovanie, predpona, firmaId)
  return ina ? chybaObsadenejPredpony(predpona, ina.nazov) : null
}

export type PolePredponyProps = {
  /** predpona tak, ako sa uloží (veľké písmená, bez diakritiky) */
  value: string
  onChange: (predpona: string) => void
  cislovanie: CislovanieFiriem
  /** chyba zo servera alebo z kontroly formulára (prednosť pred ukážkou) */
  chyba?: string
  /**
   * predpona, s ktorou sa číslo naozaj pridelí (pri založení s prázdnou predponou, ktorú už má iná firma, návrh);
   * predvolene `value`
   */
  pouzita?: string
  /** firma už existuje – pod poľom aj „zmena platí iba pre nové zákazky“ */
  existujuca?: boolean
  className?: string
}

/**
 * Pole **Predpona čísla ponuky** (kolo k10, Správa → Firmy a ponuka – úprava firmy aj Nová firma): píše sa veľkými
 * písmenami bez diakritiky (úprava hneď pri písaní), najviac 6 znakov A – Z a 0 – 9. Pod poľom vždy ukážka „Ďalšia
 * ponuka dostane číslo AB-2026-001/1.“ (z počítadiel radu predpony v tomto roku), pri existujúcej firme aj veta, že
 * zmena platí iba pre nové zákazky. Chyba (zlý tvar, predpona inej firmy) nahradí ukážku.
 */
export function PolePredpony({ value, onChange, cislovanie, chyba, pouzita = value, existujuca = false, className }: PolePredponyProps) {
  const napoveda = `${ukazkaCisla(cislovanie, pouzita)}${existujuca ? ' Zmena platí iba pre nové zákazky – existujúce si číslo nechajú.' : ''}`
  return (
    <Pole
      popis="Predpona čísla ponuky"
      value={value}
      onChange={(e) => onChange(upravPredponu(e.currentTarget.value))}
      chyba={chyba}
      napoveda={<span data-rz="ukazka-cisla">{napoveda}</span>}
      maxLength={MAX_PREDPONA}
      autoCapitalize="characters"
      spellCheck={false}
      placeholder="bez predpony"
      className={className}
      data-rz="predpona-cisla"
    />
  )
}
