/**
 * Párovanie položiek zákazky s cenníkom: ktoré položky modulu sú z cenníka (`katalogPolozkaId`), ktoré „mimo
 * cenníka“ (import, AI, ručne pridané) a návrh existujúcej položky cenníka pri „Uložiť do cenníka“.
 */
import { normalizuj } from '@/lib/ai/text'
import type { Polozka } from '@/lib/kalkulacia'
import { rovnakaMj } from './polozka'

export type DovodMimoCennika =
  /** položka nemá odkaz na cenník */
  | 'bezOdkazu'
  /** odkaz vedie na položku, ktorá v zozname cenníka nie je (archivovaná, iný modul) */
  | 'mimoZoznamu'

export type ParovanieModulu = {
  /** katalogPolozkaId → id položiek zákazky v poradí modulu (jedna položka cenníka môže byť v zákazke viackrát) */
  podlaCennika: Record<string, string[]>
  /** položky zákazky mimo cenníka v poradí modulu */
  mimoCennika: { polozkaId: string; dovod: DovodMimoCennika }[]
}

/**
 * Rozdelí položky modulu na tie z cenníka (odkaz na položku zo zoznamu `cennik`) a mimo cenníka. `cennik` = id
 * položiek cenníka modulu, ktoré konfigurátor ukazuje (aktívne).
 */
export function parovanieModulu(
  polozky: readonly Pick<Polozka, 'id' | 'katalogPolozkaId'>[],
  cennik: ReadonlySet<string>,
): ParovanieModulu {
  const podlaCennika: Record<string, string[]> = {}
  const mimoCennika: ParovanieModulu['mimoCennika'] = []
  for (const p of polozky) {
    if (p.katalogPolozkaId === null) mimoCennika.push({ polozkaId: p.id, dovod: 'bezOdkazu' })
    else if (!cennik.has(p.katalogPolozkaId)) mimoCennika.push({ polozkaId: p.id, dovod: 'mimoZoznamu' })
    else (podlaCennika[p.katalogPolozkaId] ??= []).push(p.id)
  }
  return { podlaCennika, mimoCennika }
}

/** Kľúč párovania predmetu s cenníkom: normalizovaný názov a MJ (rovnako ako seed páruje Excel s katalógom). */
export function klucPredmetu(nazov: string, mj: string): string {
  return `${normalizuj(nazov)}\u0000${mj.trim().toLowerCase()}`
}

/**
 * Položka cenníka s rovnakým názvom (bez diakritiky, veľkosti písmen a interpunkcie) a MJ ako položka zákazky –
 * návrh „Aktualizovať cenník touto cenou“ namiesto novej položky. Viac zhôd → prvá; žiadna → null.
 */
export function najdiVCenniku<T extends { id: string; nazov: string; mj: string }>(
  polozka: Pick<Polozka, 'predmet' | 'mj'>,
  cennik: readonly T[],
): T | null {
  const nazov = normalizuj(polozka.predmet)
  if (nazov === '') return null
  return cennik.find((c) => normalizuj(c.nazov) === nazov && rovnakaMj(c.mj, polozka.mj)) ?? null
}
