import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '../db/klient.ts'
import { obmedzeniePokusov, pouzivatel, relacia, ucetPrihlasenia } from '../db/schema/index.ts'
import { vycistiDatabazu } from '../db/testy/pomocky.ts'
import { cookiesZOdpovede, novaIp, poziadavkaAuth, prihlas, zalozTestovacieho } from './testy/pomocky.ts'
import { tajomstvoZUri, totpKod } from './testy/totp.ts'
import { HLAVICKA_CESTY, HLAVICKA_SERVER_ACTION } from './cesty.ts'
import { obnovHesloZoServera, zalozPrvehoAdmina } from './prvy-admin.ts'
import { auth } from './server.ts'
import {
  aktivujPouzivatela,
  ChybaSpravyPouzivatelov,
  deaktivujPouzivatela,
  resetujHeslo,
  zalozPouzivatela,
  zmenRolu,
} from './sprava.ts'
import { ChybaPrihlasenia, ChybaPristupu, smieUpravovat, vyzadujPouzivatela, vyzadujRolu, vyzadujUpravu, ziskajPouzivatela } from './straz.ts'

// Serverové stráže čítajú hlavičky požiadavky cez next/headers – v teste ich podstrčíme.
const poziadavka = vi.hoisted(() => ({ hlavicky: new Headers() }))
vi.mock('next/headers', () => ({ headers: async () => poziadavka.hlavicky, cookies: async () => ({ set() {} }) }))

/** Nastaví „aktuálnu požiadavku“ pre stráže: cookies prihláseného používateľa a cestu z proxy. */
function akoPoziadavka(cookie: string | null, cesta = '/') {
  poziadavka.hlavicky = new Headers({ [HLAVICKA_CESTY]: cesta, 'x-forwarded-for': novaIp() })
  if (cookie) poziadavka.hlavicky.set('cookie', cookie)
}

/** Presmerovanie z next/navigation (výnimka s digest NEXT_REDIRECT;…;cieľ;…). */
async function ciel(akcia: Promise<unknown>): Promise<string | undefined> {
  try {
    await akcia
  } catch (chyba) {
    const digest = (chyba as { digest?: string }).digest
    if (digest?.startsWith('NEXT_REDIRECT')) return digest.split(';')[2]
    throw chyba
  }
  return undefined
}

async function kod(odpoved: Response): Promise<string | undefined> {
  return ((await odpoved.clone().json().catch(() => ({}))) as { code?: string }).code
}

afterAll(async () => {
  await zatvorDb()
})

beforeEach(async () => {
  await vycistiDatabazu()
  akoPoziadavka(null)
})

describe('prihlásenie e-mailom a heslom', () => {
  it('registrácia je vypnutá', async () => {
    const odpoved = await poziadavkaAuth('/sign-up/email', {
      telo: { email: 'novy@test.sk', password: 'Dlhe-heslo-12345', name: 'Nový' },
    })
    expect(odpoved.ok).toBe(false)
    expect(await db().select().from(pouzivatel)).toEqual([])
  })

  it('správne heslo vytvorí reláciu v DB a bezpečnú cookie', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const { odpoved, cookie } = await prihlas(u.email, u.heslo)
    expect(odpoved.status).toBe(200)
    expect(cookie).toMatch(/^rozpocet\.session_token=/)
    const setCookie = odpoved.headers.getSetCookie().join('\n')
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
    const relacie = await db().select().from(relacia).where(eq(relacia.userId, u.id))
    expect(relacie).toHaveLength(1)
    expect(relacie[0]?.ipAddress).toMatch(/^10\./)

    akoPoziadavka(cookie)
    expect(await vyzadujPouzivatela()).toMatchObject({ id: u.id, rola: 'rozpoctar', musiZmenitHeslo: false, dvojfaktor: false })
  })

  it('heslo je v DB uložené ako hash', async () => {
    const u = await zalozTestovacieho('citatel')
    const [ucet] = await db().select().from(ucetPrihlasenia).where(eq(ucetPrihlasenia.userId, u.id))
    expect(ucet?.providerId).toBe('credential')
    expect(ucet?.password).toBeTruthy()
    expect(ucet?.password).not.toContain(u.heslo)
  })

  it('zlé heslo aj neexistujúci e-mail vrátia rovnakú chybu (neprezradí, či účet existuje)', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const zle = await prihlas(u.email, 'Nespravne-heslo-1')
    const neznamy = await prihlas('nikto@test.sk', 'Nespravne-heslo-1')
    expect(zle.odpoved.status).toBe(401)
    expect(neznamy.odpoved.status).toBe(401)
    expect(await kod(zle.odpoved)).toBe('INVALID_EMAIL_OR_PASSWORD')
    expect(await kod(neznamy.odpoved)).toBe('INVALID_EMAIL_OR_PASSWORD')
    expect(zle.cookie).toBe('')
  })

  it('deaktivovaný používateľ sa neprihlási a jeho relácie zaniknú', async () => {
    const admin = await zalozTestovacieho('admin')
    const u = await zalozTestovacieho('rozpoctar')
    const adminCookie = (await prihlas(admin.email, admin.heslo)).cookie
    const pouzivatelCookie = (await prihlas(u.email, u.heslo)).cookie

    akoPoziadavka(adminCookie)
    await deaktivujPouzivatela(u.id)

    expect(await db().select().from(relacia).where(eq(relacia.userId, u.id))).toEqual([])
    akoPoziadavka(pouzivatelCookie, '/zakazky')
    // stránka s cookie relácie, ktorá už neplatí: prihlásenie povie prečo (kolo k24 a-A3)
    expect(await ciel(vyzadujPouzivatela())).toBe('/prihlasenie?spat=%2Fzakazky&dovod=koniec')

    const znova = await prihlas(u.email, u.heslo)
    expect(znova.odpoved.status).toBe(403)
    expect(await kod(znova.odpoved)).toBe('BANNED_USER')
    expect(znova.cookie).toBe('')
    // zlé heslo deaktivovaného účtu nič neprezradí
    expect(await kod((await prihlas(u.email, 'Nespravne-heslo-1')).odpoved)).toBe('INVALID_EMAIL_OR_PASSWORD')

    akoPoziadavka(adminCookie)
    await aktivujPouzivatela(u.id)
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(200)
  })

  it('obmedzenie pokusov: po 5 pokusoch z jednej IP za minútu 429, iná IP môže ďalej (počítadlo v DB)', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const ip = novaIp()
    for (let i = 0; i < 5; i++) {
      expect((await prihlas(u.email, 'Nespravne-heslo-1', ip)).odpoved.status).toBe(401)
    }
    const blokovany = await prihlas(u.email, u.heslo, ip)
    expect(blokovany.odpoved.status).toBe(429)
    expect(Number(blokovany.odpoved.headers.get('x-retry-after'))).toBeGreaterThan(0)
    expect(blokovany.cookie).toBe('')

    const [zaznam] = await db().select().from(obmedzeniePokusov).where(eq(obmedzeniePokusov.key, `${ip}|/sign-in/email`))
    expect(zaznam?.count).toBe(5)

    // podvrhnutá ľavá časť X-Forwarded-For nepomôže: rozhoduje adresa, ktorú pripojil nginx (vpravo)
    const podvrh = await poziadavkaAuth('/sign-in/email', {
      telo: { email: u.email, password: u.heslo },
      ip: `203.0.113.7, ${ip}`,
    })
    expect(podvrh.status).toBe(429)

    expect((await prihlas(u.email, u.heslo, novaIp())).odpoved.status).toBe(200)
  })

  it('požiadavka z cudzieho pôvodu neprejde', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const odpoved = await poziadavkaAuth('/sign-in/email', {
      telo: { email: u.email, password: u.heslo },
      povod: 'https://utocnik.example',
    })
    expect(odpoved.status).toBe(403)
  })
})

describe('vynútená zmena hesla', () => {
  it('kým nezmení dočasné heslo, pustí ho iba na zmenu hesla', async () => {
    const u = await zalozTestovacieho('rozpoctar', { musiZmenitHeslo: true })
    const { odpoved, cookie } = await prihlas(u.email, u.heslo)
    expect(odpoved.status).toBe(200)

    akoPoziadavka(cookie, '/')
    expect(await ciel(vyzadujPouzivatela())).toBe('/zmena-hesla')
    expect(await ciel(vyzadujRolu('rozpoctar'))).toBe('/zmena-hesla')
    expect(await smieUpravovat()).toBe(false)
    expect(await vyzadujPouzivatela({ povolitZmenuHesla: true })).toMatchObject({ id: u.id, musiZmenitHeslo: true })

    // ostatné API Better Auth sú zablokované
    const dvojfaktor = await poziadavkaAuth('/two-factor/enable', { telo: { password: u.heslo }, cookie })
    expect(dvojfaktor.status).toBe(403)
    expect(await kod(dvojfaktor)).toBe('MUSI_ZMENIT_HESLO')

    // rovnaké heslo nestačí
    const rovnake = await poziadavkaAuth('/change-password', {
      telo: { currentPassword: u.heslo, newPassword: u.heslo, revokeOtherSessions: true },
      cookie,
    })
    expect(rovnake.status).toBe(400)
    expect(await kod(rovnake)).toBe('NOVE_HESLO_ROVNAKE')

    const kratke = await poziadavkaAuth('/change-password', {
      telo: { currentPassword: u.heslo, newPassword: 'kratke', revokeOtherSessions: true },
      cookie,
    })
    expect(await kod(kratke)).toBe('PASSWORD_TOO_SHORT')
    const zleSucasne = await poziadavkaAuth('/change-password', {
      telo: { currentPassword: 'Nie-je-to-moje-heslo', newPassword: 'Nove-dlhe-heslo-2026', revokeOtherSessions: true },
      cookie,
    })
    expect(await kod(zleSucasne)).toBe('INVALID_PASSWORD')
    // neúspešné pokusy príznak nezrušia
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, u.id)))[0]?.musiZmenitHeslo).toBe(true)

    const zmena = await poziadavkaAuth('/change-password', {
      telo: { currentPassword: u.heslo, newPassword: 'Nove-dlhe-heslo-2026', revokeOtherSessions: true },
      cookie,
    })
    expect(zmena.status).toBe(200)
    const [riadok] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, u.id))
    expect(riadok?.musiZmenitHeslo).toBe(false)

    akoPoziadavka(cookiesZOdpovede(zmena, cookie))
    expect(await vyzadujPouzivatela()).toMatchObject({ id: u.id, musiZmenitHeslo: false })
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(401)
    expect((await prihlas(u.email, 'Nove-dlhe-heslo-2026')).odpoved.status).toBe(200)
  })
})

describe('roly a stráže', () => {
  it('neprihláseného presmeruje na prihlásenie s návratom na pôvodnú cestu', async () => {
    akoPoziadavka(null, '/modul/stavba-praca?x=1')
    expect(await ziskajPouzivatela()).toBeNull()
    expect(await ciel(vyzadujPouzivatela())).toBe('/prihlasenie?spat=%2Fmodul%2Fstavba-praca%3Fx%3D1')
    expect(await ciel(vyzadujRolu('admin'))).toMatch(/^\/prihlasenie/)
    expect(await smieUpravovat()).toBe(false)
    akoPoziadavka('rozpocet.session_token=podvrhnuty.token', '/')
    expect(await ziskajPouzivatela()).toBeNull()
  })

  it('admin, rozpočtár a Len na čítanie', async () => {
    const cookies: Record<string, string> = {}
    for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
      const u = await zalozTestovacieho(rola)
      cookies[rola] = (await prihlas(u.email, u.heslo)).cookie
    }

    akoPoziadavka(cookies.admin!)
    expect((await vyzadujRolu('admin')).rola).toBe('admin')
    expect(await smieUpravovat()).toBe(true)
    expect((await vyzadujUpravu()).rola).toBe('admin')

    akoPoziadavka(cookies.rozpoctar!)
    await expect(vyzadujRolu('admin')).rejects.toBeInstanceOf(ChybaPristupu)
    expect((await vyzadujRolu('admin', 'rozpoctar')).rola).toBe('rozpoctar')
    expect(await smieUpravovat()).toBe(true)
    await expect(zalozPouzivatela({ email: 'x@test.sk', meno: 'X', rola: 'citatel' })).rejects.toBeInstanceOf(ChybaPristupu)

    akoPoziadavka(cookies.citatel!)
    expect((await vyzadujPouzivatela()).rola).toBe('citatel')
    expect(await smieUpravovat()).toBe(false)
    await expect(vyzadujUpravu()).rejects.toBeInstanceOf(ChybaPristupu)
    // ani priamo cez API Better Auth (plugin admin overí oprávnenie)
    const pokus = await poziadavkaAuth('/admin/create-user', {
      telo: { email: 'y@test.sk', password: 'Dlhe-heslo-12345', name: 'Y', role: 'admin' },
      cookie: cookies.citatel!,
    })
    expect(pokus.status).toBe(403)
  })
})

describe('server action – koniec prihlásenia nepresmeruje (kolo k24 a-A3)', () => {
  /** „Aktuálna požiadavka“ je volanie server action (hlavička Next-Action). */
  function akoServerAction(cookie: string | null, cesta = '/modul/stavba-praca') {
    akoPoziadavka(cookie, cesta)
    poziadavka.hlavicky.set(HLAVICKA_SERVER_ACTION, 'a1b2c3')
  }

  it('platná relácia: používateľ ako na stránke', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    akoServerAction((await prihlas(u.email, u.heslo)).cookie)
    expect(await vyzadujPouzivatela()).toMatchObject({ id: u.id, rola: 'rozpoctar' })
    expect(await smieUpravovat()).toBe(true)
  })

  it('bez cookie, zmazaná relácia, vypršaná relácia, deaktivovaný účet, dočasné heslo → výnimka ChybaPrihlasenia (nie presmerovanie)', async () => {
    akoServerAction(null)
    expect(await ziskajPouzivatela()).toBeNull()
    await expect(vyzadujPouzivatela()).rejects.toBeInstanceOf(ChybaPrihlasenia)
    await expect(vyzadujRolu('admin')).rejects.toThrow('Prihlásenie skončilo – prihláste sa znova.')

    const u = await zalozTestovacieho('rozpoctar')
    const cookie = (await prihlas(u.email, u.heslo)).cookie
    await db().delete(relacia).where(eq(relacia.userId, u.id))
    akoServerAction(cookie)
    expect(await ziskajPouzivatela()).toBeNull()
    await expect(vyzadujUpravu()).rejects.toBeInstanceOf(ChybaPrihlasenia)

    const v = await zalozTestovacieho('rozpoctar')
    const cookieV = (await prihlas(v.email, v.heslo)).cookie
    await db().update(relacia).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(relacia.userId, v.id))
    akoServerAction(cookieV)
    expect(await ziskajPouzivatela()).toBeNull()
    // relácia v DB ostala – server action ju nemaže (Better Auth by pri tom zmazal aj cookie)
    expect(await db().select().from(relacia).where(eq(relacia.userId, v.id))).toHaveLength(1)

    const w = await zalozTestovacieho('rozpoctar')
    const cookieW = (await prihlas(w.email, w.heslo)).cookie
    await db().update(pouzivatel).set({ banned: true }).where(eq(pouzivatel.id, w.id))
    akoServerAction(cookieW)
    expect(await ziskajPouzivatela()).toBeNull()

    const d = await zalozTestovacieho('rozpoctar', { musiZmenitHeslo: true })
    akoServerAction((await prihlas(d.email, d.heslo)).cookie)
    await expect(vyzadujPouzivatela()).rejects.toBeInstanceOf(ChybaPrihlasenia)
    expect(await vyzadujPouzivatela({ povolitZmenuHesla: true })).toMatchObject({ id: d.id, musiZmenitHeslo: true })
  })
})

describe('správa používateľov (admin)', () => {
  it('založenie s dočasným heslom, zmena roly, reset hesla', async () => {
    const admin = await zalozTestovacieho('admin')
    akoPoziadavka((await prihlas(admin.email, admin.heslo)).cookie)

    const novy = await zalozPouzivatela({ email: ' Jana.Nova@Test.sk ', meno: 'Jana Nová', rola: 'rozpoctar' })
    expect(novy).toMatchObject({ email: 'jana.nova@test.sk', meno: 'Jana Nová', rola: 'rozpoctar' })
    expect(novy.docasneHeslo).toMatch(/^[\w]{4}(-[\w]{4}){3}$/)
    const [riadok] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, novy.id))
    expect(riadok).toMatchObject({ role: 'rozpoctar', musiZmenitHeslo: true, emailVerified: true, banned: false })

    await expect(zalozPouzivatela({ email: 'jana.nova@test.sk', meno: 'Iná', rola: 'citatel' })).rejects.toThrow(
      'Používateľ s týmto e-mailom už existuje.',
    )
    await expect(zalozPouzivatela({ email: 'zly-email', meno: 'X', rola: 'citatel' })).rejects.toBeInstanceOf(
      ChybaSpravyPouzivatelov,
    )

    await zmenRolu(novy.id, 'citatel')
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, novy.id)))[0]?.role).toBe('citatel')
    // vlastnú rolu admina si odoberie iba pri inom aktívnom adminovi – poistky posledného admina: lib/data/pouzivatelia.db.test.ts
    await expect(deaktivujPouzivatela(admin.id)).rejects.toThrow('Vlastný účet nemôžete deaktivovať.')

    // nový používateľ sa prihlási dočasným heslom a zmení ho
    const prve = await prihlas(novy.email, novy.docasneHeslo)
    expect(prve.odpoved.status).toBe(200)
    const zmena = await poziadavkaAuth('/change-password', {
      telo: { currentPassword: novy.docasneHeslo, newPassword: 'Janine-nove-heslo-1', revokeOtherSessions: true },
      cookie: prve.cookie,
    })
    expect(zmena.status).toBe(200)

    // reset hesla adminom: staré relácie zaniknú, staré heslo neplatí, opäť musí zmeniť heslo
    const { docasneHeslo } = await resetujHeslo(novy.id)
    expect(await db().select().from(relacia).where(eq(relacia.userId, novy.id))).toEqual([])
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, novy.id)))[0]?.musiZmenitHeslo).toBe(true)
    expect((await prihlas(novy.email, 'Janine-nove-heslo-1')).odpoved.status).toBe(401)
    expect((await prihlas(novy.email, docasneHeslo)).odpoved.status).toBe(200)
  })

  it('prvý admin pri nasadení: heslo vygeneruje, druhé spustenie nič nezmení', async () => {
    const prvy = await zalozPrvehoAdmina(auth(), db(), { email: 'Admin@Firma.sk', meno: 'Hlavný Admin' })
    expect(prvy.stav).toBe('zalozeny')
    if (prvy.stav !== 'zalozeny') return
    const druhy = await zalozPrvehoAdmina(auth(), db(), { email: 'admin@firma.sk', meno: 'Iné meno' })
    expect(druhy).toEqual({ stav: 'existuje', id: prvy.id, email: 'admin@firma.sk', rola: 'admin' })

    const [riadok] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, prvy.id))
    expect(riadok).toMatchObject({ name: 'Hlavný Admin', role: 'admin', musiZmenitHeslo: true })
    const { cookie } = await prihlas('admin@firma.sk', prvy.docasneHeslo)
    akoPoziadavka(cookie)
    expect(await ciel(vyzadujRolu('admin'))).toBe('/zmena-hesla')
  })

  it('obnova hesla zo servera: nové dočasné heslo, staré neplatí, relácie zaniknú, zmena hesla je povinná', async () => {
    const u = await zalozTestovacieho('admin')
    await prihlas(u.email, u.heslo)
    expect(await db().select().from(relacia).where(eq(relacia.userId, u.id))).toHaveLength(1)

    const vysledok = await obnovHesloZoServera(auth(), db(), `  ${u.email.toUpperCase()} `)
    expect(vysledok).toMatchObject({ stav: 'obnovene', id: u.id, email: u.email, rola: 'admin' })
    if (vysledok.stav !== 'obnovene') return
    expect(vysledok.docasneHeslo).toMatch(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/)
    expect(await db().select().from(relacia).where(eq(relacia.userId, u.id))).toEqual([])
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, u.id)))[0]?.musiZmenitHeslo).toBe(true)
    expect((await prihlas(u.email, u.heslo)).odpoved.status).toBe(401)

    const { cookie, odpoved } = await prihlas(u.email, vysledok.docasneHeslo)
    expect(odpoved.status).toBe(200)
    akoPoziadavka(cookie)
    expect(await ciel(vyzadujRolu('admin'))).toBe('/zmena-hesla')
  })

  it('obnova hesla zo servera: neznámy e-mail nič nezmení', async () => {
    expect(await obnovHesloZoServera(auth(), db(), 'nikto@firma.sk')).toEqual({ stav: 'neexistuje', email: 'nikto@firma.sk' })
  })
})

describe('dvojstupňové overenie (TOTP)', () => {
  it('zapnutie, prihlásenie s kódom, záložný kód a vypnutie', async () => {
    const u = await zalozTestovacieho('rozpoctar')
    const { cookie } = await prihlas(u.email, u.heslo)

    const zapnutie = await poziadavkaAuth('/two-factor/enable', { telo: { password: u.heslo }, cookie })
    expect(zapnutie.status).toBe(200)
    const { totpURI, backupCodes } = (await zapnutie.json()) as { totpURI: string; backupCodes: string[] }
    expect(totpURI).toMatch(/^otpauth:\/\/totp\/MacGuyver/)
    expect(backupCodes).toHaveLength(10)
    const tajomstvo = tajomstvoZUri(totpURI)

    // kým nie je overený prvý kód, 2FA nie je zapnuté
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, u.id)))[0]?.twoFactorEnabled).toBe(false)
    const overenie = await poziadavkaAuth('/two-factor/verify-totp', { telo: { code: totpKod(tajomstvo) }, cookie })
    expect(overenie.status).toBe(200)
    expect((await db().select().from(pouzivatel).where(eq(pouzivatel.id, u.id)))[0]?.twoFactorEnabled).toBe(true)

    // prihlásenie: najprv heslo → výzva na druhý krok, bez relácie
    const krok1 = await prihlas(u.email, u.heslo)
    expect(krok1.odpoved.status).toBe(200)
    expect(krok1.telo).toMatchObject({ twoFactorRedirect: true })
    expect(krok1.cookie).not.toMatch(/session_token/)

    const zlyKod = await poziadavkaAuth('/two-factor/verify-totp', { telo: { code: '000000' }, cookie: krok1.cookie })
    expect(zlyKod.status).toBe(401)
    expect(await kod(zlyKod)).toBe('INVALID_CODE')

    const krok2 = await poziadavkaAuth('/two-factor/verify-totp', { telo: { code: totpKod(tajomstvo) }, cookie: krok1.cookie })
    expect(krok2.status).toBe(200)
    const cookieRelacie = cookiesZOdpovede(krok2, krok1.cookie)
    expect(cookieRelacie).toMatch(/rozpocet\.session_token=/)
    akoPoziadavka(cookieRelacie)
    expect(await vyzadujPouzivatela()).toMatchObject({ id: u.id, dvojfaktor: true })

    // záložný kód
    const krok1b = await prihlas(u.email, u.heslo)
    const zalozny = await poziadavkaAuth('/two-factor/verify-backup-code', {
      telo: { code: backupCodes[0] },
      cookie: krok1b.cookie,
    })
    expect(zalozny.status).toBe(200)

    // vypnutie
    const vypnutie = await poziadavkaAuth('/two-factor/disable', { telo: { password: u.heslo }, cookie: cookieRelacie })
    expect(vypnutie.status).toBe(200)
    expect((await prihlas(u.email, u.heslo)).telo).not.toMatchObject({ twoFactorRedirect: true })
  })
})
