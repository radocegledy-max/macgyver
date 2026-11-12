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
  // text nič nemení – smie aj pri odoslanej (uzamknutej) verzii, ale iba s právom upravovať (náklady AI);
  // prihlásenie a právo ešte pred streamom (401 / 403)
  const p = await kontextAktivnejZakazky({ zapis: false })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  if (!(await smieUpravovat(p.pouzivatel))) return chybaJson(403, HLASKY.pristup)
  return streamujNdjson<VysledokGenerovania>(
    async (udalost, signal) => {
      const k = { ...p.k, udalost, signal }
      if (vstup.typ === 'zhrnutie_zmien') {
        const porovnanie = await porovnajVerzie(String(vstup.staraVerziaId), String(vstup.novaVerziaId))
        if (!porovnanie.ok) return { stav: 'chyba', sprava: porovnanie.sprava }
        return generuj(k, vstup, porovnanie.porovnanie)
      }
      return generuj(k, vstup)
    },
    { signal: poziadavka.signal, kde: 'generuj' },
  )
}
