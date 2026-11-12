import { zamietniNavrh } from '@/lib/ai/akcie'
import { pamatAsistenta, zmenPamat } from '@/lib/asistent/pamat'
import type { Obchod } from '@/lib/store'

/**
 * Zamietnutie návrhu (duchový riadok, návrhy cien, výsledok príkazu): z obchodu hneď, na serveri na pozadí (návrh tam
 * ostane „zamietnutý“ – PROMPT bod 6). Pri návrhu ceny si asistent položku zapamätá, aby jej cenu znova nenavrhol.
 */
export function zamietniNavrhVsade(obchod: Obchod, navrhId: string, polozkaId?: string): void {
  obchod.zamietniNavrh(navrhId)
  if (polozkaId) zmenPamat(pamatAsistenta(obchod), (p) => p.zamietnute.add(polozkaId))
  zamietniNavrh(navrhId).catch(() => {
    // zamietnutie na serveri je iba záznam – v obchode je návrh preč tak či tak
  })
}
