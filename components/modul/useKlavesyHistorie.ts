'use client'

import { useEffect } from 'react'
import { useObchod } from '@/lib/store/react'

/** Či sa práve upravuje textové pole (Ctrl Z vtedy môže patriť poľu – Main:1186). */
export function upravujeSaPole(prvok: Element | null): boolean {
  if (prvok instanceof HTMLTextAreaElement) return !prvok.readOnly
  return prvok instanceof HTMLInputElement && !prvok.readOnly && !['range', 'checkbox', 'radio', 'button'].includes(prvok.type)
}

/** Pole, ktorého písanie sa sleduje (stačí text – testy podajú obyčajný objekt). */
export type PoleSTextom = { readonly value: string }

/**
 * Sledovanie rozpísanej zmeny textových polí (kolo k19 B4). Pole má rozpísanú zmenu, keď sa doň od vstupu (focus) alebo
 * od Enter (potvrdenie) písalo, v poli je stále text, ktorý napísal používateľ (aplikácia ho po potvrdení nenahradila
 * uloženou hodnotou – „4,5“ → „4,50“), a ten sa líši od textu spred písania (Ctrl Z prehliadača ho celý nevrátil).
 */
export type SledovaniePisania = {
  /** focus do poľa alebo Enter: nič rozpísané (hodnota = potvrdená) */
  potvrdene(pole: PoleSTextom): void
  /** pred zmenou textu písaním (`beforeinput`): zapamätá text spred písania, ak sa od potvrdenia ešte nepísalo */
  predPisanim(pole: PoleSTextom): void
  /** po zmene textu písaním, vložením alebo Ctrl Z prehliadača (`input`) */
  poPisani(pole: PoleSTextom): void
  rozpisane(pole: PoleSTextom): boolean
}

export function sledovaniePisania(): SledovaniePisania {
  // pred = text spred písania (null = písanie bez `beforeinput` – neznámy), po = text po poslednom písaní
  const stav = new WeakMap<PoleSTextom, { pred: string | null; po: string }>()
  return {
    potvrdene(pole) {
      stav.delete(pole)
    },
    predPisanim(pole) {
      if (!stav.has(pole)) stav.set(pole, { pred: pole.value, po: pole.value })
    },
    poPisani(pole) {
      const s = stav.get(pole)
      if (s) s.po = pole.value
      else stav.set(pole, { pred: null, po: pole.value })
    },
    rozpisane(pole) {
      const s = stav.get(pole)
      return s !== undefined && pole.value === s.po && pole.value !== s.pred
    },
  }
}

/** Kláves, o ktorom sa rozhoduje (časť `KeyboardEvent`). */
export type KlavesHistorie = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing' | 'defaultPrevented'>

/**
 * Komu patrí Ctrl/Cmd + Z (Späť) a Ctrl/Cmd + Shift + Z (Znova): histórii zákazky, keď focus nie je v textovom poli
 * alebo je v poli bez rozpísanej zmeny (napísané a potvrdené Enter, Tab do ďalšieho poľa – kolo k19 B4); poľu
 * (prehliadaču), keď je zmena v poli rozpísaná, alebo je pole v dialógu (Späť pod dialógom by menilo zákazku, ktorú
 * nevidno). Iný kláves → null.
 */
export function cinKlavesu(e: KlavesHistorie, pole: { textove: boolean; rozpisane: boolean; vDialogu: boolean }): 'spat' | 'znova' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || e.key.toLowerCase() !== 'z' || e.defaultPrevented) return null
  if (pole.textove && (pole.rozpisane || pole.vDialogu)) return null
  return e.shiftKey ? 'znova' : 'spat'
}

/**
 * Ctrl/Cmd + Z = Späť, Ctrl/Cmd + Shift + Z = Znova (R24) nad obchodom rozpočtu – mimo polí aj v poli bez rozpísanej
 * zmeny (`cinKlavesu`); rozpísaná zmena ostáva natívnemu Späť v poli. Krok 1, Skladanie (aj tabuľka) a Výmery zákazky
 * (zmena výmery z obrazovky Výmery ide do tej istej histórie).
 */
export function useKlavesyHistorie(): void {
  const obchod = useObchod()
  useEffect(() => {
    const sledovanie = sledovaniePisania()
    const pole = (ciel: EventTarget | null) => (ciel instanceof HTMLInputElement || ciel instanceof HTMLTextAreaElement ? ciel : null)
    const naFocus = (e: FocusEvent) => {
      const p = pole(e.target)
      if (p) sledovanie.potvrdene(p)
    }
    const predPisanim = (e: Event) => {
      const p = pole(e.target)
      if (p) sledovanie.predPisanim(p)
    }
    const poPisani = (e: Event) => {
      const p = pole(e.target)
      if (p) sledovanie.poPisani(p)
    }
    const naKlaves = (e: KeyboardEvent) => {
      // Enter v jednoriadkovom poli potvrdí (čísla, názov miestnosti, bunka tabuľky); v textarea je to nový riadok
      if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement) {
        sledovanie.potvrdene(e.target)
        return
      }
      const aktivny = document.activeElement
      const textove = upravujeSaPole(aktivny)
      const cin = cinKlavesu(e, {
        textove,
        rozpisane: textove && sledovanie.rozpisane(aktivny as HTMLInputElement | HTMLTextAreaElement),
        vDialogu: textove && aktivny?.closest('[role="dialog"], dialog') != null,
      })
      if (!cin) return
      e.preventDefault()
      if (cin === 'znova') obchod.znova()
      else obchod.spat()
    }
    document.addEventListener('focusin', naFocus, true)
    document.addEventListener('beforeinput', predPisanim, true)
    document.addEventListener('input', poPisani, true)
    document.addEventListener('keydown', naKlaves)
    return () => {
      document.removeEventListener('focusin', naFocus, true)
      document.removeEventListener('beforeinput', predPisanim, true)
      document.removeEventListener('input', poPisani, true)
      document.removeEventListener('keydown', naKlaves)
    }
  }, [obchod])
}
