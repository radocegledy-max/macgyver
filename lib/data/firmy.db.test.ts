/**
 * Firmy, ktoré vystavujú ponuku (kolo k9) – server actions nad testovacou DB: iba Admin, validácia, súbežná úprava,
 * AuditLog (logo bez obsahu), výsledok VIES pri IČ DPH, logo (PNG, SVG → PNG), kópia, predvolená, deaktivácia,
 * zmazanie iba nepoužitej, výber pre zákazky a ponuka (náhľad / PDF) z firmy zákazky.
 */
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, firma, zakazka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { zatvorPrehliadac } from '@/lib/export/pdf/prehliadac'
import { nacitajPodkladyPonuky } from '@/lib/klient/server'
import { HLASKY_LOGA } from '@/lib/nastavenia/logo'
import { historiaZmien } from '@/lib/sprava/akcie'
import { citajSubor } from '@/lib/testy/data'
import {
  cislovanieFiriem,
  detailFirmy,
  firmyNaVyber,
  nahrajLogoFirmy,
  nastavAktivnuFirmu,
  nastavPredvolenuFirmu,
  odstranLogoFirmy,
  ulozTextyPonukyFirmy,
  ulozUdajeFirmy,
  vytvorKopiuFirmy,
  zalozFirmu,
  zmazFirmu,
  zoznamFiriem,
} from './firmy'
import { citajAudit } from './jadro/audit'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { VZOR_ZAKAZKA_ID } from './jadro/zakazky'
import { ok } from './sprava/testy'
import { cookiesAplikacie, prihlasenyAko } from './testy/poziadavka'
import { aktivujZakazku, upravZakazku, zalozZakazku } from './zakazky'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/srv/macguyver/browsers'

const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia) => prihlasenyAko(pouzivatelia[rola].cookie)

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const FIRMA = { nazov: 'MacGuyver s. r. o.', adresa: 'Hlavná 1\n811 01 Bratislava', ico: '12345678', dic: '2020123456', icDph: 'SK2020123456' }
const PRAZDNA = { nazov: '', adresa: '', ico: '', dic: '', icDph: '' }
const VIES = { stav: 'platne' as const, icDph: 'SK2020123456', kedy: '2026-11-24T10:00:00.000Z', nazov: 'MACGUYVER s. r. o.', adresa: 'Hlavná 1\n811 01 Bratislava' }

async function predvolena() {
  const [f] = await db().select().from(firma).where(eq(firma.predvolena, true))
  return f!
}

function formular(id: string, subor: Blob | null, v: number, nazov = 'logo.png'): FormData {
  const f = new FormData()
  if (subor) f.set('logo', new File([subor], nazov))
  f.set('id', id)
  f.set('verzia', String(v))
  return f
}

/** Firmy späť na stav po migrácii: jedna prázdna predvolená, všetky zákazky ju majú. */
async function obnovFirmy() {
  const p = await predvolena()
  await db().update(zakazka).set({ firmaId: p.id })
  await db().execute(sql`delete from firma where not predvolena`)
  await db().update(firma).set({ ...PRAZDNA, vies: null, logo: null, logoTyp: null, ponukaUvod: '', ponukaZaver: '', ponukaPlatnostDni: 30 }).where(eq(firma.id, p.id))
  await db().delete(auditLog).where(eq(auditLog.entita, 'firma'))
}

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

beforeEach(async () => {
  cookiesAplikacie().clear()
  await obnovFirmy()
  ako('admin')
  await aktivujZakazku(VZOR_ZAKAZKA_ID)
})

afterAll(async () => {
  await obnovFirmy()
  await zatvorPrehliadac()
  await zatvorDb()
})

describe('oprávnenie', () => {
  it('Rozpočtár a Len na čítanie: Správu firiem nevidia ani nemenia; výber firmy vidí každý', async () => {
    const p = await predvolena()
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      const pristup = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
      expect(await zoznamFiriem()).toEqual(pristup)
      expect(await detailFirmy(p.id)).toEqual(pristup)
      expect(await zalozFirmu(FIRMA)).toEqual(pristup)
      expect(await ulozUdajeFirmy(p.id, FIRMA, p.verziaRiadku)).toEqual(pristup)
      expect(await ulozTextyPonukyFirmy(p.id, { uvod: 'x', zaver: '', platnostDni: 30 }, p.verziaRiadku)).toEqual(pristup)
      expect(await nahrajLogoFirmy(formular(p.id, new Blob([PNG]), p.verziaRiadku))).toEqual(pristup)
      expect(await odstranLogoFirmy(p.id, p.verziaRiadku)).toEqual(pristup)
      expect(await vytvorKopiuFirmy(p.id)).toEqual(pristup)
      expect(await nastavPredvolenuFirmu(p.id)).toEqual(pristup)
      expect(await nastavAktivnuFirmu(p.id, false)).toEqual(pristup)
      expect(await zmazFirmu(p.id)).toEqual(pristup)
      expect(ok(await firmyNaVyber()).firmy).toEqual([{ id: p.id, nazov: 'Firma bez názvu', aktivna: true, predvolena: true, platitelDph: true }])
      expect(await cislovanieFiriem()).toEqual(pristup)
    }
    expect((await predvolena()).verziaRiadku).toBe(p.verziaRiadku)
    expect(await db().select().from(auditLog).where(eq(auditLog.entita, 'firma'))).toEqual([])
  })
})

describe('údaje firmy', () => {
  it('uloží, zapíše audit (kto, staré → nové) a PDF ich dostane namiesto zástupných textov', async () => {
    const pred = await nacitajPodkladyPonuky()
    expect(pred?.hlavicka.firma.ico).toBe('[IČO]')
    const p = await predvolena()

    const v = await ulozUdajeFirmy(p.id, { ...FIRMA, ico: '12 345 678', icDph: 'sk 2020123456' }, p.verziaRiadku)
    if (!v.ok) throw new Error(v.sprava)
    expect(v.firma.udaje).toEqual(FIRMA)
    expect(v.firma.zmenene.kto).toBe('Test admin')
    expect(v.firma.verziaRiadku).toBe(p.verziaRiadku + 1)

    expect((await nacitajPodkladyPonuky())?.hlavicka.firma).toMatchObject({ nazov: FIRMA.nazov, ico: FIRMA.ico, dic: FIRMA.dic, icDph: FIRMA.icDph })

    const audit = await citajAudit(db(), and(eq(auditLog.entita, 'firma'), eq(auditLog.operacia, 'firma.udaje')))
    expect(audit.map((a) => [a.pole, a.stara, a.nova, a.kto?.id, a.zdroj]).sort()).toEqual(
      [
        ['adresa', '', FIRMA.adresa, pouzivatelia.admin.id, 'rucne'],
        ['dic', '', FIRMA.dic, pouzivatelia.admin.id, 'rucne'],
        ['icDph', '', FIRMA.icDph, pouzivatelia.admin.id, 'rucne'],
        ['ico', '', FIRMA.ico, pouzivatelia.admin.id, 'rucne'],
        ['nazov', '', FIRMA.nazov, pouzivatelia.admin.id, 'rucne'],
      ].sort(),
    )
    // rovnaké údaje znova = žiadna zmena ani audit
    expect((await ulozUdajeFirmy(p.id, FIRMA, v.firma.verziaRiadku)).ok).toBe(true)
    expect(await db().select().from(auditLog).where(eq(auditLog.operacia, 'firma.udaje'))).toHaveLength(5)
  })

  it('výsledok VIES sa uloží iba k tomu istému IČ DPH; zmena IČ DPH ho zruší', async () => {
    const p = await predvolena()
    let f = ok(await ulozUdajeFirmy(p.id, { ...FIRMA, vies: VIES }, p.verziaRiadku)).firma
    expect(f.vies).toEqual(VIES)
    // iný formulár bez výsledku a s rovnakým číslom = výsledok ostane
    f = ok(await ulozUdajeFirmy(p.id, { ...FIRMA, nazov: 'MacGuyver, s. r. o.' }, f.verziaRiadku)).firma
    expect(f.vies).toEqual(VIES)
    f = ok(await ulozUdajeFirmy(p.id, { ...FIRMA, icDph: 'SK2020000001' }, f.verziaRiadku)).firma
    expect(f.vies).toBeNull()
    f = ok(await ulozUdajeFirmy(p.id, { ...FIRMA, icDph: 'SK2020000001', vies: VIES }, f.verziaRiadku)).firma
    expect(f.vies).toBeNull()
    const audit = await db().select({ nova: auditLog.novaHodnota }).from(auditLog).where(and(eq(auditLog.entita, 'firma'), eq(auditLog.pole, 'vies')))
    expect(audit.map((a) => a.nova)).toEqual([VIES, null])
  })

  it('neplatné údaje a stará verzia: slovenská hláška, nič sa neuloží; konflikt s menom toho, kto zmenil', async () => {
    const p = await predvolena()
    expect(await ulozUdajeFirmy(p.id, { ...PRAZDNA, dic: '12' }, p.verziaRiadku)).toEqual({ ok: false, dovod: 'neplatne', sprava: 'DIČ má 10 číslic, napríklad 2012345678.', pole: 'dic' })
    expect(await ulozUdajeFirmy(p.id, PRAZDNA, 0)).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await ulozUdajeFirmy(crypto.randomUUID(), PRAZDNA, 1)).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect((await ulozUdajeFirmy(p.id, { ...PRAZDNA, nazov: 'Prvá' }, p.verziaRiadku)).ok).toBe(true)
    expect(await ulozUdajeFirmy(p.id, { ...PRAZDNA, nazov: 'Druhá' }, p.verziaRiadku)).toMatchObject({
      ok: false,
      dovod: 'konflikt',
      sprava: expect.stringMatching(/^Firmu „Prvá“ medzitým zmenil Test admin \(.+\)\. Načítajte ho znova\.$/),
    })
    expect((await predvolena()).nazov).toBe('Prvá')
  })

  it('texty ponuky firmy (predvolená platnosť 30 dní) idú do hlavičky a textov ponuky; verzia riadku firmy, validácia, iba Admin', async () => {
    const p = await predvolena()
    expect(ok(await detailFirmy(p.id)).firma.texty).toEqual({ uvod: '', zaver: '', platnostDni: 30 })
    const t = ok(await ulozTextyPonukyFirmy(p.id, { uvod: ' Dobrý deň,\r\nposielame. ', zaver: 'Ďakujeme.', platnostDni: 14 }, p.verziaRiadku)).firma
    expect(t.texty).toEqual({ uvod: 'Dobrý deň,\nposielame.', zaver: 'Ďakujeme.', platnostDni: 14 })
    expect(t.verziaRiadku).toBeGreaterThan(p.verziaRiadku)
    const podklady = await nacitajPodkladyPonuky()
    expect(podklady?.texty).toEqual({ uvod: 'Dobrý deň,\nposielame.', zaver: 'Ďakujeme.' })
    expect(podklady?.hlavicka.platnostDni).toBe(14)
    expect(await ulozTextyPonukyFirmy(p.id, { uvod: '', zaver: '', platnostDni: 30 }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(await ulozTextyPonukyFirmy(p.id, { uvod: '', zaver: '', platnostDni: 0 }, t.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Platnosť ponuky je 1 až 365 dní.' })
    ako('citatel')
    expect(await ulozTextyPonukyFirmy(p.id, { uvod: '', zaver: '', platnostDni: 30 }, t.verziaRiadku)).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})

describe('logo', { timeout: 60_000 }, () => {
  it('PNG: uloží, audit iba typ, veľkosť a odtlačok; PDF dostane logo; odstránenie vráti [LOGO FIRMY]', async () => {
    const p = await predvolena()
    const v = ok(await nahrajLogoFirmy(formular(p.id, new Blob([PNG]), p.verziaRiadku)))
    expect(v.firma.logo).toEqual({ typ: 'image/png', base64: PNG.toString('base64'), bajtov: PNG.byteLength })
    expect((await nacitajPodkladyPonuky())?.hlavicka.firma.logo).toEqual({ typ: 'image/png', base64: PNG.toString('base64') })
    const [a] = await db().select().from(auditLog).where(eq(auditLog.operacia, 'firma.logo'))
    expect(a).toMatchObject({ pole: 'logo', staraHodnota: null, novaHodnota: { typ: 'image/png', bajtov: PNG.byteLength, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) } })
    const o = ok(await odstranLogoFirmy(p.id, v.firma.verziaRiadku))
    expect(o.firma.logo).toBeNull()
    expect((await nacitajPodkladyPonuky())?.hlavicka.firma.logo).toBeNull()
  })

  it('SVG sa uloží ako PNG (bez skriptu); zlý typ, veľký a chýbajúci súbor – hláška', async () => {
    const p = await predvolena()
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><script>alert(1)</script><rect width="40" height="20" fill="red"/></svg>'
    const v = ok(await nahrajLogoFirmy(formular(p.id, new Blob([svg]), p.verziaRiadku, 'logo.svg')))
    expect(v.firma.logo?.typ).toBe('image/png')
    expect(Buffer.from(v.firma.logo?.base64 ?? '', 'base64').toString('latin1')).not.toContain('script')
    const r = v.firma.verziaRiadku
    expect(await nahrajLogoFirmy(formular(p.id, new Blob(['GIF89a']), r, 'logo.gif'))).toEqual({ ok: false, dovod: 'neplatne', sprava: HLASKY_LOGA.typ })
    expect(await nahrajLogoFirmy(formular(p.id, new Blob([new Uint8Array(600 * 1024)]), r))).toEqual({ ok: false, dovod: 'neplatne', sprava: HLASKY_LOGA.velke })
    expect(await nahrajLogoFirmy(formular(p.id, null, r))).toEqual({ ok: false, dovod: 'neplatne', sprava: HLASKY_LOGA.prazdne })
    expect(await nahrajLogoFirmy(formular('zle', new Blob([PNG]), r))).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect((await predvolena()).verziaRiadku).toBe(r)
  })
})

describe('viac firiem', () => {
  it('Pridať firmu: začína prázdna (kolo k10 – texty sa nepreberajú), platiteľ DPH, predpona zadaná alebo návrh z názvu', async () => {
    const p = await predvolena()
    expect(p).toMatchObject({ platitelDph: true, predponaCisla: '' })
    const u = ok(await ulozUdajeFirmy(p.id, FIRMA, p.verziaRiadku)).firma
    ok(await nahrajLogoFirmy(formular(p.id, new Blob([PNG]), u.verziaRiadku)))
    const t = ok(await detailFirmy(p.id)).firma
    ok(await ulozTextyPonukyFirmy(p.id, { uvod: 'Úvod A', zaver: 'Záver A', platnostDni: 21 }, t.verziaRiadku))
    // zadaná predpona (malými písmenami, s diakritikou) sa uloží veľkými bez diakritiky
    const nova = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Tretia s. r. o.', predponaCisla: ' tš ' })).firma
    expect(nova).toMatchObject({
      udaje: { ...PRAZDNA, nazov: 'Tretia s. r. o.' },
      logo: null,
      vies: null,
      texty: { uvod: '', zaver: '', platnostDni: 30 },
      platitelDph: true,
      predponaCisla: 'TS',
      predvolena: false,
    })
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.operacia, 'firma.zaloz'), eq(auditLog.entitaId, nova.id)))
    expect(a?.novaHodnota).toMatchObject({ nazov: 'Tretia s. r. o.', platitelDph: true, predponaCisla: 'TS', texty: { uvod: '', zaver: '', platnostDni: 30 } })
    // obsadená predpona = chyba pri poli; prázdna, keď ju má predvolená firma = návrh z názvu; bez zadania návrh
    expect(await zalozFirmu({ ...PRAZDNA, nazov: 'Iná', predponaCisla: 'ts' })).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Predponu TS už má firma „Tretia s. r. o.“ – zvoľte inú.',
      pole: 'predponaCisla',
    })
    expect(await zalozFirmu({ ...PRAZDNA, nazov: 'Zlá', predponaCisla: 'A-B' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'predponaCisla' })
    const bezPredpony = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Tretia stavebná', predponaCisla: '' })).firma
    expect(bezPredpony.predponaCisla).toBe('TS2')
    const navrh = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Štvrtá Firma' })).firma
    expect([navrh.predponaCisla, navrh.platitelDph]).toEqual(['SF', true])
    const neplatitel = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Piata', platitelDph: false })).firma
    expect(neplatitel).toMatchObject({ platitelDph: false, predponaCisla: 'P' })
    expect(ok(await zoznamFiriem()).firmy).toHaveLength(5)
    for (const f of [bezPredpony, navrh, neplatitel]) ok(await zmazFirmu(f.id))
    expect(ok(await zoznamFiriem()).firmy).toHaveLength(2)
    // História zmien: predmet záznamu = názov firmy (prázdny = „Firma bez názvu“)
    const historia = ok(await historiaZmien({ entita: 'firma', naStranu: 50 })).polozky
    expect(historia.find((z) => z.entitaId === nova.id)?.nazovEntity).toBe('Tretia s. r. o.')
    expect(historia.find((z) => z.entitaId === p.id && z.operacia === 'firma.ponuka')?.nazovEntity).toBe(FIRMA.nazov)
  })

  it('nová firma a kópia (údaje, logo, texty, VIES), predvolená, deaktivácia, zmazanie iba nepoužitej', async () => {
    const p = await predvolena()
    const s = ok(await ulozUdajeFirmy(p.id, { ...FIRMA, vies: VIES }, p.verziaRiadku)).firma
    ok(await nahrajLogoFirmy(formular(p.id, new Blob([PNG]), s.verziaRiadku)))
    const t = ok(await detailFirmy(p.id)).firma
    ok(await ulozTextyPonukyFirmy(p.id, { uvod: 'Úvod A', zaver: 'Záver A', platnostDni: 21 }, t.verziaRiadku))

    const nova = ok(await zalozFirmu({ ...PRAZDNA, nazov: ' Druhá firma a. s. ', icDph: 'SK2020000001' })).firma
    expect(nova).toMatchObject({ udaje: { nazov: 'Druhá firma a. s.', icDph: 'SK2020000001' }, aktivna: true, predvolena: false, pocetZakaziek: 0, texty: { uvod: '', zaver: '', platnostDni: 30 } })
    const kopia = ok(await vytvorKopiuFirmy(p.id)).firma
    expect(kopia).toMatchObject({
      udaje: { ...FIRMA, nazov: 'MacGuyver s. r. o. (kópia)' },
      logo: { typ: 'image/png', base64: PNG.toString('base64') },
      texty: { uvod: 'Úvod A', zaver: 'Záver A', platnostDni: 21 },
      vies: VIES,
      platitelDph: true,
      // kópia dostane vlastný návrh predpony (prvé dve slová názvu kópie)
      predponaCisla: 'MS',
      aktivna: true,
      predvolena: false,
    })
    expect(nova.predponaCisla).toBe('DF')
    const zoznam = ok(await zoznamFiriem()).firmy
    expect(zoznam.map((f) => [f.udaje.nazov, f.predvolena, f.pocetZakaziek > 0])).toEqual([
      ['MacGuyver s. r. o.', true, true],
      ['Druhá firma a. s.', false, false],
      ['MacGuyver s. r. o. (kópia)', false, false],
    ])

    // predvolená: iba aktívna; predvolenú nejde deaktivovať ani zmazať
    expect(await nastavAktivnuFirmu(p.id, false)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('predvolená') })
    expect(await zmazFirmu(p.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('predvolená') })
    const deakt = ok(await nastavAktivnuFirmu(nova.id, false, nova.verziaRiadku)).firma
    expect(deakt.aktivna).toBe(false)
    expect(await nastavPredvolenuFirmu(nova.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('neaktívna') })
    expect(ok(await nastavPredvolenuFirmu(kopia.id)).firmy.filter((f) => f.predvolena).map((f) => f.id)).toEqual([kopia.id])
    // nová zákazka bez výberu dostane novú predvolenú; neaktívnu firmu výber ponúkne iba zákazke, ktorá ju má
    const z = ok(await zalozZakazku({ nazov: 'Zákazka s kópiou' }))
    const [riadok] = await db().select({ firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.id, z.zakazkaId))
    expect(riadok?.firmaId).toBe(kopia.id)
    expect(ok(await firmyNaVyber()).firmy.map((f) => [f.nazov, f.aktivna, f.predvolena])).toEqual([
      ['MacGuyver s. r. o.', true, false],
      ['Druhá firma a. s.', false, false],
      ['MacGuyver s. r. o. (kópia)', true, true],
    ])

    // zmazanie: použitá nie (stačí deaktivovať), nepoužitá áno
    expect(await zmazFirmu(p.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('vystavuje ponuky') })
    expect(ok(await zmazFirmu(nova.id)).firmy.map((f) => f.id)).toEqual([p.id, kopia.id])
    const audit = await db().select({ op: auditLog.operacia, pole: auditLog.pole }).from(auditLog).where(eq(auditLog.entita, 'firma'))
    expect(audit.map((a) => a.op)).toEqual(expect.arrayContaining(['firma.zaloz', 'firma.kopia', 'firma.deaktivuj', 'firma.predvolena', 'firma.zmaz']))
    await db().delete(zakazka).where(eq(zakazka.id, z.zakazkaId))
    await db().update(firma).set({ predvolena: false }).where(eq(firma.id, kopia.id))
    await db().update(firma).set({ predvolena: true }).where(eq(firma.id, p.id))
  })

  it('úprava: platiteľ DPH a predpona čísla (jedinečná, aj prázdna) idú do Histórie zmien; kópia kopíruje neplatiteľa', async () => {
    const p = await predvolena()
    const druha = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Druhá firma a. s.' })).firma
    const vypnuta = ok(await ulozUdajeFirmy(druha.id, { ...druha.udaje, platitelDph: false }, druha.verziaRiadku)).firma
    expect(vypnuta).toMatchObject({ platitelDph: false, predponaCisla: 'DF' })
    expect(ok(await firmyNaVyber()).firmy.find((f) => f.id === druha.id)?.platitelDph).toBe(false)
    // predpona: obsadená prázdna (predvolená), zlý tvar, platná zmena; vynechaná sa nemení
    expect(await ulozUdajeFirmy(druha.id, { ...druha.udaje, predponaCisla: '' }, vypnuta.verziaRiadku)).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Bez predpony je už firma „Firma bez názvu“ – zadajte predponu.',
      pole: 'predponaCisla',
    })
    expect(await ulozUdajeFirmy(druha.id, { ...druha.udaje, predponaCisla: 'ABCDEFG' }, vypnuta.verziaRiadku)).toMatchObject({
      ok: false,
      sprava: 'Predpona môže mať najviac 6 znakov.',
      pole: 'predponaCisla',
    })
    const zmenena = ok(await ulozUdajeFirmy(druha.id, { ...druha.udaje, predponaCisla: 'df2' }, vypnuta.verziaRiadku)).firma
    expect(zmenena.predponaCisla).toBe('DF2')
    expect(ok(await ulozUdajeFirmy(druha.id, { ...druha.udaje, nazov: 'Druhá' }, zmenena.verziaRiadku)).firma).toMatchObject({ predponaCisla: 'DF2', platitelDph: false })
    expect(await ulozUdajeFirmy(p.id, { ...PRAZDNA, nazov: p.nazov, predponaCisla: 'DF2' }, p.verziaRiadku)).toMatchObject({ ok: false, pole: 'predponaCisla' })
    const audit = await db()
      .select({ pole: auditLog.pole, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
      .from(auditLog)
      .where(and(eq(auditLog.entitaId, druha.id), eq(auditLog.operacia, 'firma.udaje')))
    expect(audit.filter((a) => a.pole === 'platitelDph' || a.pole === 'predponaCisla')).toEqual([
      { pole: 'platitelDph', stara: true, nova: false },
      { pole: 'predponaCisla', stara: 'DF', nova: 'DF2' },
    ])
    const kopia = ok(await vytvorKopiuFirmy(druha.id)).firma
    expect(kopia).toMatchObject({ platitelDph: false, predponaCisla: 'DK' })
    ok(await zmazFirmu(kopia.id))
    ok(await zmazFirmu(druha.id))
  })

  it('ponuka sa kreslí z firmy zákazky – zmena firmy v zákazke prekreslí hlavičku, logo aj texty', async () => {
    const p = await predvolena()
    ok(await ulozUdajeFirmy(p.id, FIRMA, p.verziaRiadku))
    const druha = ok(await zalozFirmu({ ...PRAZDNA, nazov: 'Druhá firma a. s.', ico: '87654321' })).firma
    ok(await ulozTextyPonukyFirmy(druha.id, { uvod: 'Úvod druhej', zaver: '', platnostDni: 10 }, druha.verziaRiadku))
    expect((await nacitajPodkladyPonuky())?.hlavicka.firma.nazov).toBe(FIRMA.nazov)
    const [vzor] = await db().select({ v: zakazka.verziaRiadku }).from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    ako('rozpoctar')
    expect(await upravZakazku(VZOR_ZAKAZKA_ID, { firmaId: druha.id }, vzor!.v)).toMatchObject({ ok: true, firmaId: druha.id })
    const po = await nacitajPodkladyPonuky()
    expect(po?.hlavicka.firma).toMatchObject({ nazov: 'Druhá firma a. s.', ico: '87654321', dic: '[DIČ]', logo: null })
    expect(po?.texty).toEqual({ uvod: 'Úvod druhej', zaver: '' })
    expect(po?.hlavicka.platnostDni).toBe(10)
    // čitateľ firmu zákazky nemení
    ako('citatel')
    expect(await upravZakazku(VZOR_ZAKAZKA_ID, { firmaId: p.id })).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})
