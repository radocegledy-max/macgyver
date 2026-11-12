/**
 * Ručná správa sekcií v konfigurátore (ANALYZA R57) – čisté funkcie pre UI: texty potvrdenia a oznámení pre čítačky,
 * kam ide focus po odstránení sekcie a pohyb šípkami v ponuke ⋯ sekcie. Operácie sú v `lib/operacie/sekcie.ts`.
 */
import { plural } from '@/lib/kalkulacia'

/** Otázka potvrdenia pri neprázdnej sekcii: „Odstrániť sekciu „Práce búracie“ a jej 6 položiek?“ */
export function otazkaOdstranenia(nazov: string, pocet: number): string {
  return `Odstrániť sekciu „${nazov}“ a jej ${plural(pocet, 'položku', 'položky', 'položiek')}?`
}

export type AkciaSekcie =
  | { druh: 'pridana'; nazov: string }
  | { druh: 'premenovana'; nazov: string }
  | { druh: 'odstranena'; nazov: string; pocet: number }

/** Oznámenie pre čítačky po akcii so sekciou (tichý `role="status"`). */
export function oznamSekcie(a: AkciaSekcie): string {
  switch (a.druh) {
    case 'pridana':
      return `Pridaná sekcia „${a.nazov}“.`
    case 'premenovana':
      return `Sekcia je premenovaná na „${a.nazov}“.`
    case 'odstranena':
      return a.pocet > 0
        ? `Sekcia „${a.nazov}“ je odstránená aj s ${plural(a.pocet, 'položkou', 'položkami', 'položkami')}. Späť ju vráti.`
        : `Sekcia „${a.nazov}“ je odstránená. Späť ju vráti.`
  }
}

/**
 * Kam ide focus po odstránení sekcie: na nasledujúcu sekciu; za poslednou na „Pridať sekciu“ (null).
 * `poradie` = id sekcií modulu v poradí pred odstránením.
 */
export function sekciaPoOdstraneni(poradie: readonly string[], id: string): string | null {
  const i = poradie.indexOf(id)
  return i >= 0 ? (poradie[i + 1] ?? null) : null
}

/**
 * Pohyb v ponuke ⋯ (vzor menu WAI-ARIA): ↓ / → ďalšia voľba, ↑ / ← predchádzajúca (cyklicky), Home prvá, End posledná.
 * `index` −1 = focus mimo volieb (↓ prvá, ↑ posledná). Iný kláves → null (ponuka ho nespracuje).
 */
export function posunVPonuke(kluc: string, index: number, pocet: number): number | null {
  if (pocet <= 0) return null
  switch (kluc) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (index + 1) % pocet
    case 'ArrowUp':
    case 'ArrowLeft':
      return index <= 0 ? pocet - 1 : index - 1
    case 'Home':
      return 0
    case 'End':
      return pocet - 1
    default:
      return null
  }
}
