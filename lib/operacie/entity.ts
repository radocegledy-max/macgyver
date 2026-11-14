/**
 * Entity, ktorých sa dávka dotýka (server podľa nich kontroluje verzie riadkov a píše AuditLog),
 * a zlučovanie po sebe idúcich úprav tej istej entity.
 */
import type { Operacia } from './typy'

/** Kľúč entity: „polozka:<id>“, „sekcia:<id>“, „vymera:<kód>“, „miestnost:<kód>“, „modul:<kód>“ alebo „rozpocet“. */
export type KlucEntity = string

export type TypEntity = 'polozka' | 'sekcia' | 'vymera' | 'miestnost' | 'modul' | 'rozpocet'

export const klucPolozky = (id: string): KlucEntity => `polozka:${id}`
export const klucSekcie = (id: string): KlucEntity => `sekcia:${id}`
export const klucVymery = (kod: string): KlucEntity => `vymera:${kod}`
/** Miestnosť verzie (kód je vo verzii jedinečný a pri kópii verzie sa nemení). */
export const klucMiestnosti = (kod: string): KlucEntity => `miestnost:${kod}`
/** Modul – aj voľby dynamického konfigurátora (`konfig.nastav`) sú v riadku modulu. */
export const klucModulu = (kod: string): KlucEntity => `modul:${kod}`
export const KLUC_ROZPOCTU: KlucEntity = 'rozpocet'

/** Rozloží kľúč entity na typ a id („polozka:stavba-praca-r25“ → polozka, stavba-praca-r25). */
export function rozlozKluc(kluc: KlucEntity): { typ: TypEntity; id: string } {
  const i = kluc.indexOf(':')
  if (i < 0) return { typ: 'rozpocet', id: '' }
  return { typ: kluc.slice(0, i) as TypEntity, id: kluc.slice(i + 1) }
}

/** Kľúč entity, ktorú operácia mení (pridáva, mení, presúva alebo odstraňuje). */
export function klucOperacie(op: Operacia): KlucEntity {
  switch (op.typ) {
    case 'polozka.uprav':
    case 'polozka.odstran':
    case 'polozka.presun':
      return klucPolozky(op.id)
    case 'polozka.pridaj':
      return klucPolozky(op.polozka.id)
    case 'sekcia.pridaj':
      return klucSekcie(op.sekcia.id)
    case 'sekcia.uprav':
    case 'sekcia.odstran':
      return klucSekcie(op.id)
    case 'vymera.pridaj':
      return klucVymery(op.vymera.kod)
    case 'vymera.uprav':
    case 'vymera.odstran':
      return klucVymery(op.kod)
    case 'modul.uprav':
    case 'konfig.nastav':
      return klucModulu(op.modul)
    case 'rozpocet.uprav':
      return KLUC_ROZPOCTU
    case 'miestnost.pridaj':
      return klucMiestnosti(op.miestnost.kod)
    case 'miestnost.uprav':
    case 'miestnost.odstran':
      return klucMiestnosti(op.kod)
  }
}

/** Dotknuté entity dávky v poradí prvého výskytu, bez opakovania. */
export function dotknuteEntity(operacie: readonly Operacia[]): KlucEntity[] {
  return [...new Set(operacie.map(klucOperacie))]
}

type Uprava = Extract<Operacia, { zmeny: object }>

function jeUprava(op: Operacia): op is Uprava {
  return 'zmeny' in op
}

/**
 * Zlúči po sebe idúce úpravy tej istej entity do jednej (neskoršia hodnota poľa vyhráva). Výsledok má rovnaký účinok
 * ako vstup – používa sa pri ťahaní posuvníka (jeden krok histórie) a pred odoslaním rýchlych zmien tej istej bunky.
 */
export function zlucOperacie(operacie: readonly Operacia[]): Operacia[] {
  const out: Operacia[] = []
  for (const op of operacie) {
    const posledna = out[out.length - 1]
    if (posledna && jeUprava(posledna) && jeUprava(op) && posledna.typ === op.typ && klucOperacie(posledna) === klucOperacie(op)) {
      out[out.length - 1] = { ...posledna, zmeny: { ...posledna.zmeny, ...op.zmeny } } as Operacia
    } else {
      out.push(op)
    }
  }
  return out
}
