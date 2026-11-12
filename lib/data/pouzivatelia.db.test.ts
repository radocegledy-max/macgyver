/**
 * Používatelia (server actions nad testovacou DB): iba Admin, založenie s dočasným heslom (zobrazí sa raz, do auditu
 * nejde), zmena roly, reset hesla, deaktivácia (neprihlási sa, relácie zaniknú) a aktivácia, poistky posledného
 * admina (aplikácia aj trigger v DB), posledné prihlásenie a AuditLog.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { HLASKA_POSLEDNY_ADMIN } from '@/lib/auth/sprava'
import { poziadavkaAuth, prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, pouzivatel, relacia } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { kodChybyDb } from './odpovede'
import {
  aktivujPouzivatelaVSprave,
  deaktivujPouzivatelaVSprave,
  resetujHesloPouzivatela,
  zalozNovehoPouzivatela,
  zmenRoluPouzivatela,
  zoznamPouzivatelov,
} from './pouzivatelia'
import { prihlasenyAko } from './testy/poziadavka'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia) => prihlasenyAko(pouzivatelia[rola].cookie)

async function auditPouzivatela(id: string) {
  return db().select().from(auditLog).where(eq(auditLog.entitaId, id)).orderBy(auditLog.id)
}

beforeAll(async () => {
  await vycistiDatabazu()
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

beforeEach(() => {
  ako('admin')
})

afterAll(async () => {
  await zatvorDb()
})

describe('oprávnenie', () => {
  it('Rozpočtár a Len na čítanie dostanú „nemáte oprávnenie“ a nič sa nezmení', async () => {
    const ciel = pouzivatelia.citatel.id
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      const pristup = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
      expect(await zoznamPouzivatelov()).toEqual(pristup)
      expect(await zalozNovehoPouzivatela({ meno: 'X', email: 'x@test.sk', rola: 'admin' })).toEqual(pristup)
      expect(await zmenRoluPouzivatela(ciel, 'admin')).toEqual(pristup)
      expect(await resetujHesloPouzivatela(ciel)).toEqual(pristup)
      expect(await deaktivujPouzivatelaVSprave(ciel)).toEqual(pristup)
      expect(await aktivujPouzivatelaVSprave(ciel)).toEqual(pristup)
    }
    const [c] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, ciel))
    expect(c).toMatchObject({ role: 'citatel', banned: false })
    expect(await db().select().from(pouzivatel).where(eq(pouzivatel.email, 'x@test.sk'))).toEqual([])
  })
})

describe('zoznam a založenie', () => {
  it('zoznam: meno, e-mail, rola, stav, 2FA, posledné prihlásenie; „vy“ pri prihlásenom adminovi', async () => {
    const v = await zoznamPouzivatelov()
    if (!v.ok) throw new Error(v.sprava)
    const ja = v.pouzivatelia.find((p) => p.ja)
    expect(ja).toMatchObject({ email: pouzivatelia.admin.email, rola: 'admin', aktivny: true, dvojfaktor: false, musiZmenitHeslo: false })
    // prihlásenie v beforeAll zapísalo čas
    expect(Date.now() - new Date(ja?.poslednePrihlasenie ?? 0).getTime()).toBeLessThan(5 * 60_000)
  })

  it('dočasné heslo vráti raz, do auditu nejde; nový používateľ sa ním prihlási a musí si ho zmeniť', async () => {
    const v = await zalozNovehoPouzivatela({ meno: ' Jana Nová ', email: 'Jana.Nova@Test.sk', rola: 'rozpoctar' })
    if (!v.ok) throw new Error(v.sprava)
    expect(v.novy).toMatchObject({ meno: 'Jana Nová', email: 'jana.nova@test.sk', rola: 'rozpoctar' })
    expect(v.docasneHeslo).toMatch(/^[\w]{4}(-[\w]{4}){3}$/)
    const zoZoznamu = v.pouzivatelia.find((p) => p.id === v.novy.id)
    expect(zoZoznamu).toMatchObject({ aktivny: true, musiZmenitHeslo: true, poslednePrihlasenie: null })

    const audit = await auditPouzivatela(v.novy.id)
    expect(audit.map((a) => [a.entita, a.operacia, a.pole, a.ktoId])).toEqual([['pouzivatel', 'pouzivatel.zaloz', null, pouzivatelia.admin.id]])
    expect(audit[0]?.novaHodnota).toEqual({ meno: 'Jana Nová', email: 'jana.nova@test.sk', rola: 'rozpoctar' })
    const vsetko = await db().execute<{ t: string }>(sql`select coalesce(string_agg(nova_hodnota::text, ' '), '') as t from audit_log`)
    expect(vsetko.rows[0]?.t).not.toContain(v.docasneHeslo)

    const prve = await prihlas('jana.nova@test.sk', v.docasneHeslo)
    expect(prve.odpoved.status).toBe(200)
    const [riadok] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, v.novy.id))
    expect(riadok?.musiZmenitHeslo).toBe(true)
    expect(riadok?.poslednePrihlasenie).not.toBeNull()
  })

  it('neplatný e-mail a existujúci e-mail: hláška, nič sa nezaloží', async () => {
    expect(await zalozNovehoPouzivatela({ meno: 'X', email: 'zly-email', rola: 'citatel' })).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Zadajte platný e-mail.',
    })
    expect(await zalozNovehoPouzivatela({ meno: '', email: 'nikto@test.sk', rola: 'citatel' })).toMatchObject({ ok: false, sprava: 'Zadajte meno.' })
    expect(await zalozNovehoPouzivatela({ meno: 'Iná', email: pouzivatelia.citatel.email, rola: 'citatel' })).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Používateľ s týmto e-mailom už existuje.',
    })
  })
})

describe('zmena roly, reset hesla, deaktivácia', () => {
  it('zmena roly s auditom; neznáma rola a neexistujúci používateľ', async () => {
    const u = await zalozTestovacieho('citatel')
    const v = await zmenRoluPouzivatela(u.id, 'rozpoctar')
    if (!v.ok) throw new Error(v.sprava)
    expect(v.pouzivatelia.find((p) => p.id === u.id)?.rola).toBe('rozpoctar')
    const audit = await auditPouzivatela(u.id)
    expect(audit.map((a) => [a.operacia, a.pole, a.staraHodnota, a.novaHodnota])).toEqual([['pouzivatel.rola', 'rola', 'citatel', 'rozpoctar']])
    expect(await zmenRoluPouzivatela(u.id, 'boh' as 'admin')).toEqual({ ok: false, dovod: 'neplatne', sprava: 'Neznáma rola.' })
    expect(await zmenRoluPouzivatela('neexistuje', 'admin')).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })

  it('reset hesla: nové dočasné heslo raz, staré neplatí, relácie zaniknú, heslo nie je v audite', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(200)
    const v = await resetujHesloPouzivatela(u.id)
    if (!v.ok) throw new Error(v.sprava)
    expect(await db().select().from(relacia).where(eq(relacia.userId, u.id))).toEqual([])
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(401)
    expect((await prihlas(u.email, v.docasneHeslo)).odpoved.status).toBe(200)
    expect(v.pouzivatelia.find((p) => p.id === u.id)?.musiZmenitHeslo).toBe(true)
    const audit = await auditPouzivatela(u.id)
    expect(audit.map((a) => [a.operacia, a.pole, a.novaHodnota])).toEqual([['pouzivatel.reset_hesla', 'heslo', 'dočasné heslo']])
    expect(JSON.stringify(audit)).not.toContain(v.docasneHeslo)
  })

  it('deaktivácia: neprihlási sa, relácie zaniknú; aktivácia vráti prístup; obe v audite', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const { cookie } = await prihlas(u.email, u.heslo)
    expect(cookie).not.toBe('')
    const v = await deaktivujPouzivatelaVSprave(u.id)
    if (!v.ok) throw new Error(v.sprava)
    expect(v.pouzivatelia.find((p) => p.id === u.id)?.aktivny).toBe(false)
    expect(await db().select().from(relacia).where(eq(relacia.userId, u.id))).toEqual([])
    expect((await poziadavkaAuth('/get-session', { cookie })).status).toBe(200)
    expect(await (await poziadavkaAuth('/get-session', { cookie })).json()).toBeNull()
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(403)

    const a = await aktivujPouzivatelaVSprave(u.id)
    expect(a.ok && a.pouzivatelia.find((p) => p.id === u.id)?.aktivny).toBe(true)
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(200)
    expect((await auditPouzivatela(u.id)).map((x) => [x.operacia, x.staraHodnota, x.novaHodnota])).toEqual([
      ['pouzivatel.deaktivuj', false, true],
      ['pouzivatel.aktivuj', true, false],
    ])
  })
})

describe('poistky', () => {
  it('vlastný účet: nedeaktivuje sa, heslo sa neresetuje; posledný aktívny admin si rolu neodoberie', async () => {
    const ja = pouzivatelia.admin.id
    expect(await deaktivujPouzivatelaVSprave(ja)).toEqual({ ok: false, dovod: 'neplatne', sprava: 'Vlastný účet nemôžete deaktivovať.' })
    expect(await resetujHesloPouzivatela(ja)).toEqual({ ok: false, dovod: 'neplatne', sprava: 'Vlastné heslo si zmeňte v časti Môj účet.' })

    // ostatní admini z predchádzajúcich testov → deaktivovať, aby bol tento jediný aktívny
    const ini = await db().select().from(pouzivatel).where(eq(pouzivatel.role, 'admin'))
    for (const p of ini) if (p.id !== ja && !p.banned) await deaktivujPouzivatelaVSprave(p.id)
    expect(await zmenRoluPouzivatela(ja, 'rozpoctar')).toEqual({ ok: false, dovod: 'neplatne', sprava: HLASKA_POSLEDNY_ADMIN })
    const [stale] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, ja))
    expect(stale?.role).toBe('admin')
  })

  it('trigger v DB: posledného aktívneho admina nezmení ani priamy zápis (RZ002)', async () => {
    const ja = pouzivatelia.admin.id
    for (const zmena of [{ role: 'citatel' }, { banned: true }] as const) {
      const chyba = await db()
        .update(pouzivatel)
        .set(zmena)
        .where(eq(pouzivatel.id, ja))
        .then(
          () => null,
          (e: unknown) => e,
        )
      expect(kodChybyDb(chyba)).toBe('RZ002')
    }
  })

  it('pri druhom aktívnom adminovi si admin rolu odoberie a stratí prístup k správe', async () => {
    const druhy = await zalozTestovacieho('admin')
    const v = await zmenRoluPouzivatela(pouzivatelia.admin.id, 'rozpoctar')
    expect(v.ok).toBe(true)
    expect(await zoznamPouzivatelov()).toMatchObject({ ok: false, dovod: 'pristup' })

    // druhý admin vráti rolu prvému
    prihlasenyAko((await prihlas(druhy.email, druhy.heslo)).cookie)
    expect((await zmenRoluPouzivatela(pouzivatelia.admin.id, 'admin')).ok).toBe(true)
  })
})

