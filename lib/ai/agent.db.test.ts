/**
 * Agent mimo konfigurátora (účel `agent`, kolo k10) nad testovacou databázou s mock AI: návrh z nástrojov
 * (konfigurátory, miestnosti so zosúladením dynamického konfigurátora) s rozdielom z enginu, uloženie po prijatí
 * prejde strážcom, súkromie (do modelu nejde klient ani názov zákazky), AI vypnutá → pokojná veta bez volania.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { naplnSpravu } from '@/lib/data/jadro/naplnenie-spravy'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { nastavenia } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { dotknuteEntity } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { sql } from 'drizzle-orm'

import { NASTROJE_AGENTA, vykonajPrikazAgenta } from './agent'
import { BEH } from './konfiguracia'
import { nastavTransport } from './klient'
import { vytvorMock } from './mock'
import { kontextAktivnejZakazky } from './poziadavka'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let verziaId: string
const NAZOV = 'Byt Pokusná 7'
const KLIENT = 'Jana Pokusná'

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db())
  const u = await zalozTestovacieho('rozpoctar')
  prihlasenyAko((await prihlas(u.email, u.heslo)).cookie)
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: NAZOV, klient: { meno: KLIENT, adresa: 'Tajná 1' } }, u.id))
  verziaId = z.verziaId
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
})

afterAll(async () => {
  nastavTransport(null)
  await zatvorDb()
})

describe('agent s AI (mock)', () => {
  it('účel agent má úsporné nastavenie ako poradca a vlastné nástroje s miestnosťami', () => {
    expect(BEH.agent).toEqual(BEH.poradca)
    expect(NASTROJE_AGENTA.map((n) => n.nazov)).toContain('navrhni_miestnosti')
    expect(NASTROJE_AGENTA.map((n) => n.nazov)).not.toContain('navrhni_cenu')
  })

  it('návrh z nástrojov s rozdielom z enginu; po prijatí sa uloží (miestnosti zosúladené)', async () => {
    const p = await kontextAktivnejZakazky({ zapis: true })
    if (!p.ok) throw new Error(p.sprava)
    const ciel = p.k.rozpocet!.moduly.find((x) => x.kod === 'calunenie')!
    const m = vytvorMock([
      {
        ucel: 'agent',
        obsahuje: '<prikaz>pridaj kúpeľňu a zapni čalúnenie',
        kroky: [
          {
            nastroje: [
              { nazov: 'navrhni_moduly', vstup: { moduly: [{ kod: ciel.kod, zapnuty: !ciel.zapnuty, dovod: 'Klient to chce.' }] } },
              { nazov: 'navrhni_miestnosti', vstup: { miestnosti: [{ nazov: 'Kúpeľňa 2', dlzka: '2', sirka: 2.5 }], dovod: 'Druhá kúpeľňa.' } },
            ],
          },
          { text: 'Zapínam Čalúnenie a pridávam druhú kúpeľňu 2 × 2,5 m.' },
        ],
      },
    ])
    nastavTransport(m)
    const v = await vykonajPrikazAgenta(p.k, 'vymery', 'pridaj kúpeľňu a zapni čalúnenie', { definicie: p.aktivny.definicie })
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    expect(v.ai).toBe(true)
    expect(v.navrh.operacie.some((o) => o.typ === 'miestnost.pridaj')).toBe(true)
    expect(v.navrh.operacie.some((o) => o.typ === 'modul.uprav')).toBe(true)
    expect(v.riadky.map((r) => r.popis)).toEqual(expect.arrayContaining(['predaj zákazky', 'zapnuté konfigurátory', 'miestnosti']))
    // súkromie: klient ani názov zákazky do modelu nejdú
    const poslane = JSON.stringify(m.volania.map((x) => x.params))
    expect(poslane).not.toContain(KLIENT)
    expect(poslane).not.toContain(NAZOV)
    expect(m.volania[0]?.ucel).toBe('agent')
    // prijatie = dávka so zdrojom ai a id návrhu; strážca dynamického konfigurátora ju prijme
    const s = (await nacitajVerziu(db(), verziaId))!
    const u = await ulozDavku({
      id: crypto.randomUUID(),
      verziaRozpoctuId: verziaId,
      operacie: v.navrh.operacie,
      ocakavaneVerzie: Object.fromEntries(dotknuteEntity(v.navrh.operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
      zdroj: 'ai',
      spatZnova: null,
      navrhId: v.navrh.id,
    })
    expect(u.ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!
    expect(po.rozpocet.miestnosti.map((x) => x.nazov)).toContain('Kúpeľňa 2')
    expect(po.rozpocet.moduly.find((x) => x.kod === ciel.kod)?.zapnuty).toBe(!ciel.zapnuty)
  })

  it('otázka bez zmeny → odpoveď; AI vypnutá → pokojná veta bez volania', async () => {
    const m = vytvorMock([{ ucel: 'agent', kroky: [{ text: 'Výmery doplníte v kroku Výmery.' }] }])
    nastavTransport(m)
    const p = await kontextAktivnejZakazky({ zapis: true })
    if (!p.ok) throw new Error(p.sprava)
    expect(await vykonajPrikazAgenta(p.k, 'ponuka', 'kde sú výmery?')).toEqual({ stav: 'odpoved', text: 'Výmery doplníte v kroku Výmery.' })
    expect(await vykonajPrikazAgenta(p.k, 'ponuka', '  ')).toMatchObject({ stav: 'nerozpoznany' })
    await db().update(nastavenia).set({ aiZapnute: false }).where(eq(nastavenia.id, 1))
    const pocet = m.volania.length
    const v = await vykonajPrikazAgenta(p.k, 'ponuka', 'pridaj kúpeľňu')
    expect(v).toMatchObject({ stav: 'vypnute' })
    expect('sprava' in v && v.sprava).toBe('AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.')
    expect(m.volania.length).toBe(pocet)
    await db().update(nastavenia).set({ aiZapnute: true }).where(eq(nastavenia.id, 1))
  })
})
