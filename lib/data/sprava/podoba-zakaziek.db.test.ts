/**
 * Kolo k24 b-B3 (R8, strana editora) nad testovacou DB: `zakazkyNaStarejPodobe(kod)` menuje rozpracované zákazky, ktoré
 * si po uložení definície nechajú starú podobu – modul na inej revízii než aktívnej s obsahom z dlaždíc. Prázdny
 * konfigurátor, odoslaná verzia, archivovaná zákazka a vzor firmy sa nemenujú. Iba Admin.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { nacitajDefiniciuSpravy, ulozDefiniciu, zakazkyNaStarejPodobe } from '@/lib/sprava/akcie-definicie'
import { premenujKrok } from '@/lib/sprava/definicia/upravy'
import { cenyKatalogovDb } from '../jadro/definicie'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { zakazkyNaStarejPodobeDb } from './podoba-zakaziek'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'stavba-praca'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async () => ok(await nacitajDefiniciuSpravy(KOD)).data

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Zákazka zo vzoru; `sObsahom` = rýchly štart v module 01 (pripne aktívnu revíziu), inak konfigurátor bez dlaždíc. */
async function zakazka01(nazov: string, definiciaId: string, def: DefiniciaKonfiguratora, sObsahom: boolean): Promise<string> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const prazdny: KonfigModulu = { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const konfig = sObsahom ? konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdny, s.rozpocet.miestnosti, s.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()) : prazdny
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def))
  const ops = operacieKonfiguratora(s.rozpocet, { [definiciaId]: def }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })
  if (ops.length === 0) return zakazkaId
  const v = await ulozDavkuDb(
    db(),
    {
      id: crypto.randomUUID(),
      verziaRozpoctuId: s.verzia.id,
      operacie: ops,
      ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])),
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby sa neuložili: ${v.dovod}`)
  return zakazkaId
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('zákazky na starej podobe (k24 b-B3)', () => {
  it('pred novou podobou nikto; po nej rozpracované s obsahom – bez prázdnych, odoslaných, archivovaných a vzoru', async () => {
    const d = await nacitaj()
    const def = d.definicia!
    const r = await zakazka01('K24 R – rozpracovaná', d.definiciaId!, def, true)
    await zakazka01('K24 P – prázdny konfigurátor', d.definiciaId!, def, false)
    const o = await zakazka01('K24 O – odoslaná', d.definiciaId!, def, true)
    const a = await zakazka01('K24 A – archivovaná', d.definiciaId!, def, true)
    await db().update(verziaRozpoctu).set({ stav: 'odoslana', uzamknutaKedy: new Date() }).where(eq(verziaRozpoctu.zakazkaId, o))
    await db().update(zakazka).set({ archivovanaKedy: new Date() }).where(eq(zakazka.id, a))
    // všetky sú na aktívnej revízii – nikto si „starú“ nenechá
    expect(ok(await zakazkyNaStarejPodobe(KOD)).zakazky).toEqual([])

    // nová podoba (revíziu používajú zákazky): starú si nechá iba rozpracovaná s obsahom
    const krok = def.kroky[0]!
    const v = ok(await ulozDefiniciu(KOD, { ...def, kroky: def.kroky.map((k) => (k.id === krok.id ? premenujKrok(k, `${k.nazov} a odvoz`) : k)) }, d.verziaRiadku!))
    expect(v.novaRevizia).toBe(true)
    expect(ok(await zakazkyNaStarejPodobe(KOD)).zakazky).toEqual([{ nazov: 'K24 R – rozpracovaná', verzia: 1 }])
    // vzor firmy sa nemenuje, hoci je na starej podobe s obsahom (ak ho má)
    const vzor = await zakazkyNaStarejPodobeDb(db(), KOD)
    expect(vzor.map((z) => z.nazov)).not.toContain((await db().select({ nazov: zakazka.nazov }).from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID)))[0]?.nazov ?? '-')
    expect(r).toBeTruthy()
    // ďalšia úprava novej (nepoužitej) revízie – zákazka na starej podobe sa menuje ďalej (b-B6)
    const d2 = await nacitaj()
    const v2 = ok(await ulozDefiniciu(KOD, { ...d2.definicia!, kroky: d2.definicia!.kroky.map((k, i) => (i === 0 ? premenujKrok(k, 'Búranie') : k)) }, d2.verziaRiadku!))
    expect(v2.novaRevizia).toBe(false)
    expect(ok(await zakazkyNaStarejPodobe(KOD)).zakazky.map((z) => z.nazov)).toEqual(['K24 R – rozpracovaná'])
  })

  it('neznámy konfigurátor a iná rola odmietnuté; konfigurátor bez nastavenia = nikto', async () => {
    expect(await zakazkyNaStarejPodobe('nie-je')).toMatchObject({ ok: false })
    ako('rozpoctar')
    expect(await zakazkyNaStarejPodobe(KOD)).toMatchObject({ ok: false })
    ako('admin')
    expect(await zakazkyNaStarejPodobeDb(db(), 'neznamy-modul')).toEqual([])
  })
})
