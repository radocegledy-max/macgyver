import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { dotknuteEntity, type Davka, type Operacia, type VysledokUlozenia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { COOKIE_AKTIVNEJ } from './jadro/aktivna'
import { PRITOMNOST_MINUT, upravovaliDb } from './jadro/pritomnost'
import { nacitajVerziu, type NacitanaVerzia } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { novaVerziaDb, odosliVerziuDb, zalozZakazkuZoVzoruDb } from './jadro/zakazky'
import { nacitajStavZakazky } from './pritomnost'
import { cookiesAplikacie, prihlasenyAko } from './testy/poziadavka'
import { ulozDavku } from './ukladanie'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

/**
 * Kolo k23 (a-A3, a-B6): kto zákazku pred chvíľou upravoval (história zmien – iný používateľ, tá istá zákazka,
 * posledných 15 minút) a stav zákazky pre rám (čerstvý rozpočet, verzia, ktorú by otvorila stránka, odoslaná a novšia
 * verzia).
 */

let eva: TestovaciPouzivatel & { cookie: string }
let jan: TestovaciPouzivatel & { cookie: string }
let zakazkaId: string
let verziaId: string

async function pouzivatel(meno: string) {
  const u = await zalozTestovacieho('rozpoctar')
  await db().execute(sql`update pouzivatel set meno = ${meno} where id = ${u.id}`)
  return { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
}

async function stav(): Promise<NacitanaVerzia> {
  return (await nacitajVerziu(db(), verziaId)) as NacitanaVerzia
}

function davka(s: NacitanaVerzia, operacie: Operacia[]): Davka {
  return {
    id: crypto.randomUUID(),
    verziaRozpoctuId: s.verzia.id,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
  }
}

function ok(v: VysledokUlozenia) {
  if (!v.ok) throw new Error(`Očakávané ok, prišlo ${v.dovod}`)
  return v
}

/** Zmena ako `kto` (prihlásený cez cookie relácie). */
async function zmen(kto: { cookie: string }, operacie: (s: NacitanaVerzia) => Operacia[]) {
  prihlasenyAko(kto.cookie)
  const s = await stav()
  ok(await ulozDavku(davka(s, operacie(s))))
}

const polozkaModulu = (s: NacitanaVerzia, kod: string) => {
  const p = s.rozpocet.moduly.find((m) => m.kod === kod)?.polozky[0]
  if (!p) throw new Error(`Modul ${kod} nemá položku.`)
  return p
}

beforeAll(async () => {
  await vycistiDatabazu()
  eva = await pouzivatel('Eva Nováková')
  jan = await pouzivatel('Ján Kováč')
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
})

beforeEach(async () => {
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Prítomnosť' }, eva.id))
  zakazkaId = z.zakazkaId
  verziaId = z.verziaId
  cookiesAplikacie().clear()
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, zakazkaId)
  prihlasenyAko(eva.cookie)
})

afterAll(async () => {
  await zatvorDb()
})

describe('upravovaliDb – kto zákazku pred chvíľou upravoval', () => {
  it('iný používateľ s miestom poslednej zmeny (položka → konfigurátor, miestnosť → Výmery); vlastné zmeny nie', async () => {
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([])
    await zmen(eva, (s) => [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: polozkaModulu(s, 'stavba-praca').id, zmeny: { poznamka: 'Eva' } }])
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([])
    await zmen(jan, (s) => [{ typ: 'polozka.uprav', modul: 'dvere', id: polozkaModulu(s, 'dvere').id, zmeny: { poznamka: 'Ján' } }])
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([{ meno: 'Ján Kováč', kde: 'Dvere' }])
    // Ján pre Evu, Eva pre Jána
    expect(await upravovaliDb(db(), zakazkaId, jan.id)).toEqual([{ meno: 'Eva Nováková', kde: 'Stavba – práca' }])
    // posledná zmena rozhoduje o mieste: výmera / miestnosť = Výmery, DPH = Ponuka
    await zmen(jan, () => [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '81' } }])
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([{ meno: 'Ján Kováč', kde: 'Výmery' }])
    await zmen(jan, () => [{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } }])
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([{ meno: 'Ján Kováč', kde: 'Ponuka' }])
    await zmen(jan, () => [{ typ: 'modul.uprav', modul: 'okna', zmeny: { prirazka: '0.3' } }])
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([{ meno: 'Ján Kováč', kde: 'Okná' }])
  })

  it(`staršie zmeny ako ${PRITOMNOST_MINUT} minút a iná zákazka sa nerátajú`, async () => {
    await zmen(jan, (s) => [{ typ: 'polozka.uprav', modul: 'dvere', id: polozkaModulu(s, 'dvere').id, zmeny: { poznamka: 'Ján' } }])
    await db().execute(sql`update audit_log set kedy = now() - interval '16 minutes' where zakazka_id = ${zakazkaId}`)
    expect(await upravovaliDb(db(), zakazkaId, eva.id)).toEqual([])
    const ina = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Iná' }, eva.id))
    expect(await upravovaliDb(db(), ina.zakazkaId, eva.id)).toEqual([])
  })
})

describe('nacitajStavZakazky – stav zákazky pre rám', () => {
  it('čerstvý rozpočet a verzie riadkov iba na žiadosť; ľudia; verzia z voľby v prehliadači', async () => {
    await zmen(jan, (s) => [{ typ: 'polozka.uprav', modul: 'dvere', id: polozkaModulu(s, 'dvere').id, zmeny: { poznamka: 'Ján' } }])
    prihlasenyAko(eva.cookie)
    const bez = await nacitajStavZakazky(verziaId)
    expect(bez).toMatchObject({ zakazkaId, aktivnaVerziaId: verziaId, rezim: 'uprava', cislo: 1, odoslal: null, novsia: null, upravovali: [{ meno: 'Ján Kováč', kde: 'Dvere' }], stav: null })
    const s = await stav()
    const so = await nacitajStavZakazky(verziaId, { sObsahom: true })
    expect(so?.stav).toEqual({ rozpocet: s.rozpocet, verzie: s.verzieRiadkov })
    // neznáma alebo neplatná verzia
    expect(await nacitajStavZakazky(crypto.randomUUID())).toBeNull()
    expect(await nacitajStavZakazky('nie-uuid')).toBeNull()
    // voľba v prehliadači ukazuje na inú zákazku – rám zákazku sám nemení
    const ina = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Iná' }, eva.id))
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, ina.zakazkaId)
    expect((await nacitajStavZakazky(verziaId))?.aktivnaVerziaId).toBeNull()
    // prihlásenie skončilo (kolo k24 a-A3): nič, žiadne presmerovanie – neuložené zmeny v prehliadači ostanú
    prihlasenyAko(null)
    expect(await nacitajStavZakazky(verziaId, { sObsahom: true })).toBeNull()
  })

  it('odoslaná verzia a novšia: kto odoslal, kto vytvoril novšiu, stránka by otvorila novšiu; voľba verzie ju pripne', async () => {
    await db().transaction((tx) => odosliVerziuDb(tx, verziaId, jan.id))
    prihlasenyAko(eva.cookie)
    expect(await nacitajStavZakazky(verziaId)).toMatchObject({ rezim: 'zamknute', odoslal: 'Ján Kováč', novsia: null, aktivnaVerziaId: verziaId })
    const nova = await db().transaction((tx) => novaVerziaDb(tx, zakazkaId, jan.id))
    const o = await nacitajStavZakazky(verziaId)
    expect(o).toMatchObject({ rezim: 'zamknute', cislo: 1, novsia: { cislo: 2, stav: 'rozpracovana', vytvoril: 'Ján Kováč' }, aktivnaVerziaId: nova.id })
    // pripnutá voľba (ako po odpovedi „uzamknutá“) – stránka ostane v tejto verzii
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, `${zakazkaId}.${verziaId}`)
    expect((await nacitajStavZakazky(verziaId))?.aktivnaVerziaId).toBe(verziaId)
    // nová verzia sa dá meniť
    expect((await nacitajStavZakazky(nova.id))?.rezim).toBe('uprava')
  })

  it('staršia neodoslaná verzia je „stara“, Čitateľ „iba-citanie“', async () => {
    const nova = await db().transaction((tx) => novaVerziaDb(tx, zakazkaId, jan.id))
    expect(await nacitajStavZakazky(verziaId)).toMatchObject({ rezim: 'stara', odoslal: null, novsia: { cislo: 2, vytvoril: 'Ján Kováč' } })
    const citatel = await zalozTestovacieho('citatel')
    prihlasenyAko((await prihlas(citatel.email, citatel.heslo)).cookie)
    expect((await nacitajStavZakazky(nova.id))?.rezim).toBe('iba-citanie')
  })
})
