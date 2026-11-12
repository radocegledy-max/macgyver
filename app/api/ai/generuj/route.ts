import { generuj } from '@/lib/ai/generovanie'
import { HLASKY } from '@/lib/ai/hlasky'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { VstupGenerovania, VysledokGenerovania } from '@/lib/ai/typy'
import { smieUpravovat } from '@/lib/auth/straz'
import { porovnajVerzie } from '@/lib/data/verzie'

/**
 * POST /api/ai/generuj – text ponuky, poznámky modulu, sprievodný e-mail alebo zhrnutie zmien, stream NDJSON
 * (`UdalostGenerovania`; text prichádza po kúskoch v udalostiach `text`, celý v `vysledok`). Telo = `VstupGenerovania`.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  let vstup: VstupGenerovania
  try {
    vstup = (await poziadavka.json()) as VstupGenerovania
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť JSON.')
  }
  if (!vstup || !['text_ponuky', 'poznamky', 'email', 'zhrnutie_zmien'].includes(vstup.typ)) return chybaJson(422, 'Neznámy typ textu.')
  return streamujNdjson<VysledokGenerovania>(
    async (udalost, signal) => {
      // text nič nemení – smie aj pri odoslanej (uzamknutej) verzii, ale iba s právom upravovať (náklady AI)
      const p = await kontextAktivnejZakazky({ zapis: false, udalost, signal })
      if (!p.ok) return { stav: 'chyba', sprava: p.sprava }
      if (!(await smieUpravovat(p.pouzivatel))) return { stav: 'chyba', sprava: HLASKY.pristup }
      if (vstup.typ === 'zhrnutie_zmien') {
        const porovnanie = await porovnajVerzie(String(vstup.staraVerziaId), String(vstup.novaVerziaId))
        if (!porovnanie.ok) return { stav: 'chyba', sprava: porovnanie.sprava }
        return generuj(p.k, vstup, porovnanie.porovnanie)
      }
      return generuj(p.k, vstup)
    },
    { signal: poziadavka.signal, kde: 'generuj' },
  )
}
