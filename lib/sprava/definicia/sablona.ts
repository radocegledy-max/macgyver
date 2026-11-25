/**
 * Šablóna názvu riadku v editore Správy ako „tokeny“ (docs/KONFIGURATOR-DYNAMICKY.md §3.4 `Sablona`): text, voľba
 * parametra, miestnosti, rozmer a text s podmienkou. Prevod šablóna ↔ tokeny, popis tokenu názvami (nie id) a
 * náhľad názvu na ukážkovom výskyte (predvolené voľby, Kúpeľňa a WC) cez `nazovZoSablony` enginu.
 */
import { hodnotyVyskytu, nazovZoSablony, predvolenaHodnota } from '@/lib/kalkulacia/konfigurator'
import type { CastSablony, Dlazdica, HodnotaParametra, Id, PodmienkaVyskytu, Sablona, TextyDefinicie } from '@/lib/kalkulacia/konfigurator/typy'
import { textPodmienky } from './texty'

export type Token =
  | { druh: 'text'; text: string }
  | { druh: 'parameter'; parameter: Id; tvar: 'nazov' | 'male'; predpona: string; vynechatNeutralnu: boolean }
  | { druh: 'miestnosti' }
  | { druh: 'rozmer' }
  | { druh: 'podmienka'; text: string; ak: PodmienkaVyskytu }
  /** názov materiálu (položka cenníka riadku skupiny materiálu) */
  | { druh: 'material' }

export function tokenZCasti(c: CastSablony): Token {
  if (typeof c === 'string') return { druh: 'text', text: c }
  if ('parameter' in c) return { druh: 'parameter', parameter: c.parameter, tvar: c.tvar, predpona: c.predpona, vynechatNeutralnu: c.vynechatNeutralnu }
  if ('miestnosti' in c) return { druh: 'miestnosti' }
  if ('rozmer' in c) return { druh: 'rozmer' }
  if ('material' in c) return { druh: 'material' }
  return { druh: 'podmienka', text: c.text, ak: c.ak }
}

export function castZTokenu(t: Token): CastSablony {
  switch (t.druh) {
    case 'text':
      return t.text
    case 'parameter':
      return { parameter: t.parameter, tvar: t.tvar, predpona: t.predpona, vynechatNeutralnu: t.vynechatNeutralnu }
    case 'miestnosti':
      return { miestnosti: true }
    case 'rozmer':
      return { rozmer: true }
    case 'podmienka':
      return { text: t.text, ak: t.ak }
    case 'material':
      return { material: true }
  }
}

export function tokenyZoSablony(s: Sablona): Token[] {
  return s.map(tokenZCasti)
}

/**
 * Šablóna z tokenov: prázdne texty vypadnú, susedné texty sa zlúčia; bez jedinej časti ostane `nahradny` text
 * (schéma chce aspoň jednu časť).
 */
export function sablonaZTokenov(t: readonly Token[], nahradny: string): Sablona {
  const out: CastSablony[] = []
  for (const x of t) {
    const c = castZTokenu(x)
    if (typeof c === 'string') {
      if (c === '') continue
      const posledna = out[out.length - 1]
      if (typeof posledna === 'string') {
        out[out.length - 1] = posledna + c
        continue
      }
    }
    out.push(c)
  }
  return out.length > 0 ? out : [nahradny]
}

/** Popis tokenu na čipe: „Formát“, „Kladenie (malými)“, „miestnosti“, „rozmer“, „„, 1 stena“ keď …“. */
export function popisTokenu(t: Token, dl: Pick<Dlazdica, 'parametre'>): string {
  switch (t.druh) {
    case 'text':
      return `„${t.text}“`
    case 'parameter': {
      const p = dl.parametre.find((x) => x.id === t.parameter)
      return `${p?.nazov ?? 'parameter'}${t.tvar === 'male' ? ' (malými)' : ''}`
    }
    case 'miestnosti':
      return 'miestnosti'
    case 'rozmer':
      return 'rozmer'
    case 'podmienka':
      return `„${t.text}“ keď ${textPodmienky(dl, t.ak)}`
    case 'material':
      return 'názov položky cenníka'
  }
}

/** Ukážkové miestnosti náhľadu názvu (dve z celého bytu). */
export const UKAZKA_MIESTNOSTI = { nazvy: ['Kúpeľňa', 'WC'], pocetVsetkych: 7, vlastne: false } as const

/**
 * Náhľad názvu riadku: predvolené voľby dlaždice (prípadne `hodnoty` navyše), miestnosti Kúpeľňa a WC pri zdroji
 * z miestností, rozmer 4,00 × 2,60 m pri zdroji rozmer; `material` = názov materiálu riadku skupiny (položka cenníka).
 */
export function nahladNazvu(sablona: Sablona, dl: Dlazdica, texty: TextyDefinicie, hodnoty: Record<Id, HodnotaParametra> = {}, material?: string): string {
  const parametre: Record<Id, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = hodnoty[p.id] ?? predvolenaHodnota(p)
    if (h !== null) parametre[p.id] = h
  }
  return nazovZoSablony(sablona, {
    dlazdica: dl,
    hodnoty: hodnotyVyskytu({ vlastneVolby: {} }, dl, { parametre }),
    texty,
    miestnosti: dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'odvodene' ? UKAZKA_MIESTNOSTI : null,
    rozmer: dl.mnozstvo.druh === 'rozmer' ? { dlzka: dl.mnozstvo.dlzka, vyska: '2.6' } : null,
    ...(material !== undefined ? { material } : {}),
  }).trim()
}

/**
 * Názov novej položky cenníka pre voľbu: názov riadku dlaždice s touto voľbou bez miestností („Pokládka dlažby
 * 90 × 90 cm“) – asistent hľadá súvislosti podľa začiatku názvu; prázdny → „Dlažba 90 × 90“.
 */
export function nazovPolozkyVolby(dl: Dlazdica, texty: TextyDefinicie, parameter: Id, volba: Id): string {
  const bezMiestnosti: Dlazdica = { ...dl, mnozstvo: dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'odvodene' ? { druh: 'kusy', predvolene: '1' } : dl.mnozstvo }
  const nazov = nahladNazvu(dl.nazovRiadku, bezMiestnosti, texty, { [parameter]: volba })
  const p = dl.parametre.find((x) => x.id === parameter)
  const v = p && 'volby' in p ? (p.volby as { id: string; nazov: string }[]).find((x) => x.id === volba) : undefined
  return nazov || `${dl.nazov} ${v?.nazov ?? ''}`.trim()
}
