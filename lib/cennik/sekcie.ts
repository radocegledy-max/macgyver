/**
 * Cenník modulu po sekciách v poradí šablóny (kroky konfigurátora) a párovanie názvov sekcií. Názov sekcie sa páruje
 * bez ohľadu na veľkosť písmen a okrajové medzery (rovnako ako jedinečnosť v `sablona_sekcie`).
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import type { SablonaSekcieCennika } from './typy'

/** Kľúč názvu sekcie na párovanie: orezaný, malými písmenami („ Práce búracie “ = „práce búracie“). */
export function klucSekcie(nazov: string): string {
  return nazov.trim().toLocaleLowerCase('sk')
}

export type SkupinaCennika<T> = {
  /** kľúč skupiny (`klucSekcie`, pri nezaradených prázdny) */
  kluc: string
  /** názov sekcie (zo šablóny, inak z položiek); nezaradené = prázdny */
  nazov: string
  /** id šablóny sekcie; null = sekcia mimo šablóny alebo nezaradené */
  sablonaId: string | null
  nezaradene: boolean
  polozky: T[]
}

const porovnajNazvy = (a: string, b: string) => a.localeCompare(b, 'sk')

/**
 * Zoskupí položky cenníka modulu do sekcií: najprv sekcie šablóny v jej poradí (aj prázdne – sú to kroky
 * konfigurátora), potom sekcie, ktoré majú položky, ale šablóna ich nemá (podľa názvu), nakoniec „nezaradené“
 * (prázdna sekcia), iba ak v nich niečo je. V skupine sú položky podľa `poradie`, potom názvu.
 */
export function zoskupDoSekcii<T extends { sekcia: string; poradie: number; nazov: string }>(
  polozky: readonly T[],
  sablona: readonly SablonaSekcieCennika[],
): SkupinaCennika<T>[] {
  const skupiny = new Map<string, SkupinaCennika<T>>()
  for (const s of [...sablona].sort((a, b) => a.poradie - b.poradie || porovnajNazvy(a.nazov, b.nazov))) {
    const kluc = klucSekcie(s.nazov)
    if (!skupiny.has(kluc)) skupiny.set(kluc, { kluc, nazov: s.nazov.trim(), sablonaId: s.id, nezaradene: false, polozky: [] })
  }
  const mimo = new Map<string, SkupinaCennika<T>>()
  const nezaradene: SkupinaCennika<T> = { kluc: '', nazov: '', sablonaId: null, nezaradene: true, polozky: [] }
  for (const p of polozky) {
    const kluc = klucSekcie(p.sekcia)
    if (kluc === '') {
      nezaradene.polozky.push(p)
      continue
    }
    const skupina = skupiny.get(kluc) ?? mimo.get(kluc)
    if (skupina) skupina.polozky.push(p)
    else mimo.set(kluc, { kluc, nazov: p.sekcia.trim(), sablonaId: null, nezaradene: false, polozky: [p] })
  }
  const vysledok = [...skupiny.values(), ...[...mimo.values()].sort((a, b) => porovnajNazvy(a.nazov, b.nazov))]
  if (nezaradene.polozky.length > 0) vysledok.push(nezaradene)
  for (const s of vysledok) s.polozky.sort((a, b) => a.poradie - b.poradie || porovnajNazvy(a.nazov, b.nazov))
  return vysledok
}

/**
 * Sekcia zákazky, ktorá zodpovedá sekcii cenníka (podľa názvu); viac rovnomenných → prvá v poradí. Null = zákazka
 * takú sekciu nemá (konfigurátor ju pri prvom výbere pridá operáciou `sekcia.pridaj`).
 */
export function sekciaZakazky<S extends { id: string; nazov: string; poradie: number }>(sekcie: readonly S[], nazov: string): S | null {
  const kluc = klucSekcie(nazov)
  if (kluc === '') return null
  return [...sekcie].sort((a, b) => a.poradie - b.poradie).find((s) => klucSekcie(s.nazov) === kluc) ?? null
}

/** Názvy sekcií šablóny, ktoré zákazka (modul) ešte nemá – v poradí šablóny. */
export function chybajuceSekcie(sablona: readonly SablonaSekcieCennika[], sekcie: readonly { nazov: string }[]): string[] {
  const ma = new Set(sekcie.map((s) => klucSekcie(s.nazov)))
  return [...sablona]
    .sort((a, b) => a.poradie - b.poradie || porovnajNazvy(a.nazov, b.nazov))
    .filter((s) => {
      const kluc = klucSekcie(s.nazov)
      if (kluc === '' || ma.has(kluc)) return false
      ma.add(kluc)
      return true
    })
    .map((s) => s.nazov.trim())
}

/**
 * Operácie `sekcia.pridaj` (na koniec modulu) pre sekcie šablóny, ktoré modul zákazky ešte nemá – napr. po použití
 * plánu sprievodcu. `sekcie` = kód modulu → názvy šablóny v poradí; neznámy modul sa preskočí.
 */
export function operacieChybajucichSekcii(
  rozpocet: Rozpocet,
  sekcie: Readonly<Record<string, readonly string[]>>,
  noveId: () => string,
): Operacia[] {
  const ops: Operacia[] = []
  for (const m of rozpocet.moduly) {
    const sablona = (sekcie[m.kod] ?? []).map((nazov, i) => ({ id: String(i), nazov, poradie: i }))
    for (const nazov of chybajuceSekcie(sablona, m.sekcie)) ops.push({ typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: noveId(), nazov } })
  }
  return ops
}
