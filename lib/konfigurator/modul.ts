/**
 * Konfigurátor modulu (ANALYZA R49 – R52) – čisté funkcie nad výsledkom enginu, spoločné pre všetkých 18 modulov:
 * predvolene otvorené sekcie, položky s upozornením (skoky z hlavičky a z rozcestníka) a položky modulov v palete Ctrl K.
 */
import type { Rozpocet, Skupina, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'

/**
 * Predvolene otvorené sekcie (Handoff:188, R51): sekcie s upozornením – obsahujú položku, ktorú engine hlási (bez ceny,
 * bez množstva, mimo súčtu, prirážka pod minimom, chybná väzba). Modul bez takej sekcie otvorí prvú sekciu.
 */
export function predvoleneOtvoreneSekcie(vm: VysledokModulu): Set<string> {
  const sUpozornenim = new Set(vm.upozornenia.flatMap((u) => (u.polozkaId ? [u.polozkaId] : [])))
  const otvorene = new Set(vm.sekcie.filter((s) => s.polozky.some((id) => sUpozornenim.has(id))).map((s) => s.sekciaId))
  const prva = vm.sekcie[0]
  if (otvorene.size === 0 && prva) otvorene.add(prva.sekciaId)
  return otvorene
}

/**
 * Prístupné názvy sekcií (`<section aria-label>`, región): názov sekcie. Ak má modul viac sekcií s rovnakým názvom
 * (Dvere: dve „Interiérové dvere“), dostanú aj poradové číslo z hlavičky sekcie („03 Interiérové dvere“), aby boli
 * regióny pre čítačky rozlíšiteľné (zásada axe `landmark-unique`). Jedinečné názvy (Stavba) ostávajú bez zmeny.
 */
export function nazvyRegionovSekcii(sekcie: readonly { sekciaId: string; nazov: string }[]): Map<string, string> {
  const pocet = new Map<string, number>()
  for (const s of sekcie) pocet.set(s.nazov, (pocet.get(s.nazov) ?? 0) + 1)
  return new Map(sekcie.map((s, i) => [s.sekciaId, (pocet.get(s.nazov) ?? 0) > 1 ? `${String(i + 1).padStart(2, '0')} ${s.nazov}` : s.nazov]))
}

/** Pole, do ktorého ide focus po skoku na položku s upozornením. */
export type PoleUpozornenia = 'mnozstvo' | 'nakup'

/**
 * Položky s upozornením „bez ceny“ alebo „bez množstva“ v poradí modulu (R52) a pole, ktoré treba doplniť ako prvé:
 * chýbajúce množstvo má prednosť (stav modulu je vtedy „chýbajú množstvá“), inak Nákup / MJ.
 */
export function polozkySUpozornenim(vm: VysledokModulu): { id: string; pole: PoleUpozornenia }[] {
  return vm.poradiePoloziek.flatMap((id) => {
    const v = vm.polozky[id]
    if (!v || (!v.bezCeny && !v.bezMnozstva)) return []
    return [{ id, pole: v.bezMnozstva ? ('mnozstvo' as const) : ('nakup' as const) }]
  })
}

export type PolozkaModuluVPalete = {
  kod: string
  id: string
  /** číslo modulu (štítok vľavo) */
  cislo: number
  /** „Položka · Dvere“ */
  druh: string
  skupina: Skupina
  /** predmet položky; nová položka bez názvu „Nová položka“ */
  nazov: string
}

/**
 * Položky všetkých modulov pre paletu Ctrl K (Main:1515–1517, R52): moduly v poradí čísel, položky v poradí modulu.
 * Výber položky otvorí jej modul a skočí na riadok.
 */
export function polozkyModulovVPalete(rozpocet: Pick<Rozpocet, 'moduly'>, vysledok: Pick<VysledokZakazky, 'moduly'>): PolozkaModuluVPalete[] {
  return MODULY.flatMap((k) => {
    const m = rozpocet.moduly.find((x) => x.kod === k.kod)
    const vm = vysledok.moduly[k.kod]
    if (!m || !vm) return []
    const predmet = new Map(m.polozky.map((p) => [p.id, p.predmet]))
    return vm.poradiePoloziek.map((id) => ({
      kod: k.kod,
      id,
      cislo: k.cislo,
      druh: `Položka · ${k.nazov}`,
      skupina: k.skupina,
      nazov: predmet.get(id) || 'Nová položka',
    }))
  })
}
