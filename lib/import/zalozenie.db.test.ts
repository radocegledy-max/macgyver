/**
 * Založenie zákazky z pôvodného firemného zošita `docs/zdroj/ROZPOCET_VZOR.xlsx` (kolo k20 A1): náhľad aj uloženie,
 * nielen náhľad – Excel v ňom uložil cenu s plávajúcou čiarkou („30.800000000000004“) a zákazka sa nedala založiť.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { zatvorDb } from '@/lib/db/klient'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { nacitajAktivnyRozpocet } from '@/lib/data/rozpocet'
import { prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { nahladImportu, zalozZakazkuZExcelu } from '@/lib/data/zakazky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { citajSubor } from '@/lib/testy/data'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const POVODNY = citajSubor('docs/zdroj/ROZPOCET_VZOR.xlsx')

function formular(polia: Record<string, string> = {}): FormData {
  const f = new FormData()
  f.set('subor', new File([POVODNY as BlobPart], 'ROZPOCET_VZOR.xlsx'))
  for (const [k, v] of Object.entries(polia)) f.set(k, v)
  return f
}

beforeAll(async () => {
  await vycistiDatabazu()
  const u = await zalozTestovacieho('rozpoctar')
  prihlasenyAko((await prihlas(u.email, u.heslo)).cookie)
})

afterAll(async () => {
  await zatvorDb()
})

describe('zákazka z pôvodného ROZPOCET_VZOR.xlsx', () => {
  it('náhľad sľúbi súčet a založená zákazka ho má (pevná cena z opravy vzorca na 4 desatinné miesta)', async () => {
    const nahlad = await nahladImportu(formular())
    if (!nahlad.ok) throw new Error(nahlad.sprava)
    expect(nahlad.pocetPoloziek).toBe(365)
    expect(nahlad.sumy).toMatchObject({ bezDph: '65651.15' })
    expect(nahlad.problemy.some((p) => p.kod === 'chybnyVzorecRiadka' && p.text.includes('30,80'))).toBe(true)

    const z = await zalozZakazkuZExcelu(formular({ nazov: 'Pôvodný Excel' }))
    if (!z.ok) throw new Error(z.sprava)
    expect(z.problemy).toEqual(nahlad.problemy)
    const a = await nacitajAktivnyRozpocet()
    expect(a.zakazka).toMatchObject({ id: z.zakazkaId, nazov: 'Pôvodný Excel' })
    const v = vypocitajZakazku(a.rozpocet)
    expect([v.dph.zaklad, v.dph.sDph, v.zisk.zaokruhlene]).toEqual([nahlad.sumy.bezDph, nahlad.sumy.sDph, nahlad.sumy.zisk])
    expect(a.rozpocet.moduly.reduce((n, m) => n + m.polozky.length, 0)).toBe(365)
    const hreben = a.rozpocet.moduly.flatMap((m) => m.polozky).find((p) => p.predmet.startsWith('hrebeň prepojovací 1F'))
    expect(hreben).toMatchObject({ rezim: 'fixed', pevnaCena: '30.8' })
  })
})
