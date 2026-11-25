/**
 * Vydaná ponuka je presná kópia toho, čo klient dostal (migrácia 0009): pri odoslaní sa uloží snímka hlavičky a textov
 * ponuky a logo; PDF aj náhľad uzamknutej verzie sa kreslia z nej. Po zmene údajov firmy, loga, textov ponuky,
 * klienta aj firmy zákazky (kolo k9) sa odoslaná verzia nezmení, nová verzia má nové údaje. Verzia odoslaná pred zavedením snímok berie
 * aktuálne údaje. Databáza snímku po uzamknutí nedovolí zmeniť.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { firma, logoPonuky, verziaRozpoctu } from '@/lib/db/schema'
import { nacitajPodkladyPonuky, nacitajPonukuPreKlienta } from '@/lib/klient/server'
import { dnesVBratislave, pridajDni } from '@/lib/klient/zostav'
import { nacitajPodkladyVerzie, nacitajPonukuVerzie } from '@/lib/pohlady/ponuka-verzie'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from './jadro/aktivna'
import { idLoga, platitelDphVerzie, snimkaZJson } from './jadro/snimka-ponuky'
import { novaVerziaDb, odosliVerziuDb, upravZakazkuDb, zalozPrazdnuZakazkuDb } from './jadro/zakazky'
import { pripravSpravu, type PouzivateliaTestu, type Rola } from './sprava/testy'
import { cookiesAplikacie } from './testy/poziadavka'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const aktivuj = (zakazkaId: string) => cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId, verziaId: null }))

const LOGO_A = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const LOGO_B = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

const FIRMA_A = { firmaNazov: 'Pôvodná firma s. r. o.', firmaAdresa: 'Pôvodná 1, 811 01 Bratislava', firmaIco: '11111111', firmaDic: '2020111111', firmaIcDph: 'SK2020111111' }
const FIRMA_B = { firmaNazov: 'Nová firma a. s.', firmaAdresa: 'Nová 9, 040 01 Košice', firmaIco: '22222222', firmaDic: '2020222222', firmaIcDph: 'SK2020222222' }

/** Kód chyby PostgreSQL (drizzle ju balí do `cause`). */
async function kodChyby(akcia: Promise<unknown>): Promise<string | undefined> {
  try {
    await akcia
  } catch (chyba) {
    const e = chyba as { code?: string; cause?: { code?: string } }
    return e.cause?.code ?? e.code
  }
  return undefined
}

/** Údaje predvolenej firmy (od kola k9 firma zákazky namiesto Nastavení) – mená polí ako v starých Nastaveniach. */
async function nastav(h: {
  firmaNazov?: string
  firmaAdresa?: string
  firmaIco?: string
  firmaDic?: string
  firmaIcDph?: string
  firmaLogo?: Buffer | null
  firmaLogoTyp?: string | null
  ponukaUvod?: string
  ponukaZaver?: string
  ponukaPlatnostDni?: number
}) {
  await db()
    .update(firma)
    .set({
      nazov: h.firmaNazov,
      adresa: h.firmaAdresa,
      ico: h.firmaIco,
      dic: h.firmaDic,
      icDph: h.firmaIcDph,
      logo: h.firmaLogo,
      logoTyp: h.firmaLogoTyp,
      ponukaUvod: h.ponukaUvod,
      ponukaZaver: h.ponukaZaver,
      ponukaPlatnostDni: h.ponukaPlatnostDni,
    })
    .where(eq(firma.predvolena, true))
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(async () => {
  ako('rozpoctar')
  await nastav({ ...FIRMA_A, firmaLogo: LOGO_A, firmaLogoTyp: 'image/png', ponukaUvod: 'Úvod pôvodný', ponukaZaver: 'Záver pôvodný', ponukaPlatnostDni: 14 })
  await db().update(firma).set({ platitelDph: true }).where(eq(firma.predvolena, true))
})

afterAll(async () => {
  await nastav({ firmaNazov: '', firmaAdresa: '', firmaIco: '', firmaDic: '', firmaIcDph: '', firmaLogo: null, firmaLogoTyp: null, ponukaUvod: '', ponukaZaver: '', ponukaPlatnostDni: 30 })
  await zatvorDb()
})

/** Prázdna zákazka s klientom (aktívna), jej verzia 1 odoslaná. */
async function odoslanaZakazka(nazov: string, { neplatitel = false }: { neplatitel?: boolean } = {}) {
  if (neplatitel) await db().update(firma).set({ platitelDph: false }).where(eq(firma.predvolena, true))
  const z = await db().transaction((tx) =>
    zalozPrazdnuZakazkuDb(tx, { nazov, klient: { meno: 'Ján Pôvodný', adresa: 'Stará 1, Trnava', ico: '33333333', icDph: 'SK2020333333' } }, pouzivatelia.rozpoctar.id),
  )
  aktivuj(z.zakazkaId)
  await db().transaction((tx) => odosliVerziuDb(tx, z.verziaId, pouzivatelia.rozpoctar.id))
  return z
}

/** Zmení všetko, čo hlavička ponuky berie mimo položiek: firmu, logo, texty, platnosť, názov zákazky a klienta. */
async function zmenVsetko(zakazkaId: string) {
  await nastav({ ...FIRMA_B, firmaLogo: LOGO_B, firmaLogoTyp: 'image/png', ponukaUvod: 'Úvod nový', ponukaZaver: 'Záver nový', ponukaPlatnostDni: 45 })
  await db().transaction((tx) =>
    upravZakazkuDb(tx, zakazkaId, { nazov: 'Premenovaná zákazka', klient: { meno: 'Eva Nová', adresa: 'Nová 3, Žilina', ico: '44444444', icDph: '' } }, pouzivatelia.rozpoctar.id),
  )
}

const HLAVICKA_A = {
  firma: { nazov: FIRMA_A.firmaNazov, adresa: FIRMA_A.firmaAdresa, ico: FIRMA_A.firmaIco, dic: FIRMA_A.firmaDic, icDph: FIRMA_A.firmaIcDph, logo: { typ: 'image/png', base64: LOGO_A.toString('base64') } },
  klient: 'Ján Pôvodný',
  adresa: 'Stará 1, Trnava',
  odberatel: { ico: '33333333', dic: '', icDph: 'SK2020333333' },
  platnostDni: 14,
}

describe('snímka hlavičky a textov pri odoslaní', () => {
  it('odoslanie uloží snímku (iba údaje pre klienta) a logo podľa obsahu; rozpracovaná verzia snímku nemá', async () => {
    const z = await odoslanaZakazka('Snímka – uloženie')
    const [v] = await db().select().from(verziaRozpoctu).where(eq(verziaRozpoctu.id, z.verziaId))
    expect(v?.snimkaPonuky).toEqual({
      format: 1,
      firma: { nazov: FIRMA_A.firmaNazov, adresa: FIRMA_A.firmaAdresa, ico: FIRMA_A.firmaIco, dic: FIRMA_A.firmaDic, icDph: FIRMA_A.firmaIcDph },
      zakazka: 'Snímka – uloženie',
      klient: 'Ján Pôvodný',
      adresa: 'Stará 1, Trnava',
      odberatel: { ico: '33333333', dic: '', icDph: 'SK2020333333' },
      platitelDph: true,
      platnostDni: 14,
      texty: { uvod: 'Úvod pôvodný', zaver: 'Záver pôvodný' },
    })
    // strážca: snímka nemá kam uložiť nič interné (nákup, prirážku, dodávateľa, interné poznámky, e-mail, telefón)
    expect(Object.keys(v?.snimkaPonuky ?? {}).sort()).toEqual(['adresa', 'firma', 'format', 'klient', 'odberatel', 'platitelDph', 'platnostDni', 'texty', 'zakazka'])
    expect(JSON.stringify(v?.snimkaPonuky)).not.toMatch(/nakup|prirazk|zisk|marz|dodavatel|poznamk|email|telefon/i)
    expect(v?.snimkaLogoId).toBe(idLoga('image/png', LOGO_A))
    const loga = await db().select().from(logoPonuky).where(eq(logoPonuky.id, v?.snimkaLogoId as string))
    expect(loga).toHaveLength(1)
    expect(Buffer.from(loga[0]!.data).equals(LOGO_A)).toBe(true)

    // druhé odoslanie s tým istým logom ho neuloží znova
    const v2 = await db().transaction((tx) => novaVerziaDb(tx, z.zakazkaId, null))
    expect(v2.snimkaPonuky).toBeNull()
    expect(v2.snimkaLogoId).toBeNull()
    await db().transaction((tx) => odosliVerziuDb(tx, v2.id, null))
    const [{ pocet } = { pocet: 0 }] = await db().select({ pocet: sql<number>`count(*)::int` }).from(logoPonuky)
    expect(pocet).toBe(1)
  })

  it('po zmene firmy, loga, textov, platnosti a klienta ostane odoslaná verzia rovnaká (PDF verzie aj aktívna); nová verzia má nové údaje', async () => {
    const z = await odoslanaZakazka('Snímka – zmeny')
    const pred = await nacitajPonukuVerzie(z.verziaId)
    const aktivnaPred = await nacitajPonukuPreKlienta()
    expect(pred?.ponuka.hlavicka).toMatchObject({ ...HLAVICKA_A, zakazka: 'Snímka – zmeny' })
    expect(pred?.ponuka.texty).toEqual({ uvod: 'Úvod pôvodný', zaver: 'Záver pôvodný' })

    await zmenVsetko(z.zakazkaId)

    const po = await nacitajPonukuVerzie(z.verziaId)
    expect(po?.ponuka).toEqual(pred?.ponuka)
    expect(await nacitajPonukuPreKlienta()).toEqual(aktivnaPred)
    const podklady = await nacitajPodkladyPonuky()
    expect(podklady?.zoSnimky).toBe(true)
    expect(podklady?.hlavicka.platnostDo).toBe(pridajDni(dnesVBratislave(), 14))
    // názov súboru PDF podľa čísla ponuky; názov zákazky zo snímky
    expect(po?.subor).toMatchObject({ zakazka: 'Snímka – zmeny', verzia: 1 })

    // nová verzia (rozpracovaná) = aktuálne údaje
    await db().transaction((tx) => novaVerziaDb(tx, z.zakazkaId, null))
    aktivuj(z.zakazkaId)
    const nova = await nacitajPodkladyPonuky()
    expect(nova?.zoSnimky).toBe(false)
    expect(nova?.hlavicka).toMatchObject({
      firma: { nazov: FIRMA_B.firmaNazov, adresa: FIRMA_B.firmaAdresa, ico: FIRMA_B.firmaIco, logo: { typ: 'image/png', base64: LOGO_B.toString('base64') } },
      klient: 'Eva Nová',
      adresa: 'Nová 3, Žilina',
      odberatel: { ico: '44444444', dic: '', icDph: '' },
      zakazka: 'Premenovaná zákazka',
      platnostDni: 45,
      verzia: 2,
    })
    expect(nova?.texty).toEqual({ uvod: 'Úvod nový', zaver: 'Záver nový' })
    // stará verzia stále so snímkou
    expect((await nacitajPodkladyVerzie(z.verziaId))?.hlavicka).toMatchObject(HLAVICKA_A)
  })

  it('zmena firmy zákazky po odoslaní: odoslaná verzia ostane na snímke, nová verzia má novú firmu', async () => {
    const z = await odoslanaZakazka('Snímka – iná firma')
    const pred = await nacitajPonukuVerzie(z.verziaId)
    const [druha] = await db().insert(firma).values({ nazov: 'Druhá firma s. r. o.', ico: '55555555', ponukaUvod: 'Úvod druhej', poradie: 1, predponaCisla: 'DF' }).returning()
    await db().transaction((tx) => upravZakazkuDb(tx, z.zakazkaId, { firmaId: druha!.id }, pouzivatelia.rozpoctar.id))
    expect((await nacitajPonukuVerzie(z.verziaId))?.ponuka).toEqual(pred?.ponuka)
    await db().transaction((tx) => novaVerziaDb(tx, z.zakazkaId, null))
    aktivuj(z.zakazkaId)
    const nova = await nacitajPodkladyPonuky()
    expect(nova?.hlavicka.firma).toMatchObject({ nazov: 'Druhá firma s. r. o.', ico: '55555555', adresa: '[ADRESA FIRMY]', logo: null })
    expect(nova?.texty).toEqual({ uvod: 'Úvod druhej', zaver: '' })
    // pri odoslaní ide do snímky firma zákazky (druhá), nie predvolená
    await db().transaction(async (tx) => odosliVerziuDb(tx, (await novaVerziaDb(tx, z.zakazkaId, null)).id, null))
    const [posledna] = await db().select({ s: verziaRozpoctu.snimkaPonuky }).from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, z.zakazkaId)).orderBy(sql`cislo desc`).limit(1)
    expect(posledna?.s?.firma.nazov).toBe('Druhá firma s. r. o.')
    await db().execute(sql`update zakazka set firma_id = predvolena_firma_id() where firma_id = ${druha!.id}`)
    await db().delete(firma).where(eq(firma.id, druha!.id))
  })

  it('logo odstránené z firmy: odoslaná ponuka má logo ďalej; odoslaná bez loga ostane bez loga', async () => {
    const s = await odoslanaZakazka('Snímka – logo')
    await nastav({ firmaLogo: null, firmaLogoTyp: null })
    expect((await nacitajPodkladyVerzie(s.verziaId))?.hlavicka.firma.logo).toEqual({ typ: 'image/png', base64: LOGO_A.toString('base64') })
    const bez = await odoslanaZakazka('Snímka – bez loga')
    await nastav({ firmaLogo: LOGO_B, firmaLogoTyp: 'image/png' })
    expect((await nacitajPodkladyVerzie(bez.verziaId))?.hlavicka.firma.logo).toBeNull()
  })

  it('verzia odoslaná pred zavedením snímok (bez snímky) berie aktuálne údaje – nič sa nedopĺňa', async () => {
    const z = await odoslanaZakazka('Snímka – stará verzia')
    // simulácia stavu pred migráciou 0009 (trigger uzamknutia sa obíde iba v teste)
    await db().execute(sql`alter table verzia_rozpoctu disable trigger strazit_uzamknutie`)
    await db().update(verziaRozpoctu).set({ snimkaPonuky: null, snimkaLogoId: null }).where(eq(verziaRozpoctu.id, z.verziaId))
    await db().execute(sql`alter table verzia_rozpoctu enable trigger strazit_uzamknutie`)
    await zmenVsetko(z.zakazkaId)
    const p = await nacitajPodkladyVerzie(z.verziaId)
    expect(p?.zoSnimky).toBe(false)
    expect(p?.hlavicka).toMatchObject({ klient: 'Eva Nová', adresa: 'Nová 3, Žilina', platnostDni: 45, firma: { nazov: FIRMA_B.firmaNazov } })
    expect(p?.texty).toEqual({ uvod: 'Úvod nový', zaver: 'Záver nový' })
  })

  it('databáza snímku ani logo uzamknutej verzie nedovolí zmeniť; snímka bez uzamknutia a logo bez snímky neprejdú', async () => {
    const z = await odoslanaZakazka('Snímka – strážca')
    expect(await kodChyby(db().update(verziaRozpoctu).set({ snimkaPonuky: null }).where(eq(verziaRozpoctu.id, z.verziaId)))).toBe('RZ001')
    expect(await kodChyby(db().update(verziaRozpoctu).set({ snimkaLogoId: null }).where(eq(verziaRozpoctu.id, z.verziaId)))).toBe('RZ001')
    // stav (schválená) a interná poznámka sa meniť smú
    await db().update(verziaRozpoctu).set({ stav: 'schvalena', poznamka: 'klient súhlasí' }).where(eq(verziaRozpoctu.id, z.verziaId))
    // logo odoslanej ponuky je nemenné a nedá sa zmazať, kým naň verzia odkazuje
    const id = idLoga('image/png', LOGO_A)
    expect(await kodChyby(db().update(logoPonuky).set({ typ: 'image/jpeg' }).where(eq(logoPonuky.id, id)))).toBe('RZ001')
    expect(await kodChyby(db().delete(logoPonuky).where(eq(logoPonuky.id, id)))).toBe('23503')
    // rozpracovaná verzia snímku mať nesmie (check), logo bez snímky tiež nie
    const v2 = await db().transaction((tx) => novaVerziaDb(tx, z.zakazkaId, null))
    expect(await kodChyby(db().update(verziaRozpoctu).set({ snimkaPonuky: { format: 1 } as never }).where(eq(verziaRozpoctu.id, v2.id)))).toBe('23514')
    expect(await kodChyby(db().update(verziaRozpoctu).set({ snimkaLogoId: id }).where(eq(verziaRozpoctu.id, v2.id)))).toBe('23514')
  })

  it('snímka z JSON: neznámy formát alebo nie objekt = bez snímky; chýbajúce polia prázdne, platnosť predvolená', () => {
    expect(snimkaZJson(null)).toBeNull()
    expect(snimkaZJson('x')).toBeNull()
    expect(snimkaZJson({ format: 2 })).toBeNull()
    expect(snimkaZJson({ format: 1, firma: { nazov: 'F', ico: 5 }, platnostDni: -3, interne: 'nie' })).toEqual({
      format: 1,
      firma: { nazov: 'F', adresa: '', ico: '', dic: '', icDph: '' },
      zakazka: '',
      klient: '',
      adresa: '',
      // snímka pred kolom k9 IČO / DIČ / IČ DPH klienta nemá
      odberatel: { ico: '', dic: '', icDph: '' },
      // snímka pred kolom k10 údaj o platiteľovi DPH nemá = platiteľ
      platitelDph: true,
      platnostDni: 30,
      texty: { uvod: '', zaver: '' },
    })
    expect(snimkaZJson({ format: 1, platitelDph: false })?.platitelDph).toBe(false)
    expect(snimkaZJson({ format: 1, platitelDph: 'nie' })?.platitelDph).toBe(true)
  })

  it('neplatiteľ DPH (kolo k10): odoslaná verzia ostáva bez DPH aj po zapnutí platiteľa a zmene firmy; staršia snímka = platiteľ', async () => {
    const z = await odoslanaZakazka('Snímka – neplatiteľ', { neplatitel: true })
    const [v] = await db().select().from(verziaRozpoctu).where(eq(verziaRozpoctu.id, z.verziaId))
    expect(v?.snimkaPonuky?.platitelDph).toBe(false)
    const pred = await nacitajPonukuVerzie(z.verziaId)
    expect([pred?.ponuka.platitelDph, pred?.ponuka.zhrnutie?.sumy.dph]).toEqual([false, '0.00'])
    await db().update(firma).set({ platitelDph: true }).where(eq(firma.predvolena, true))
    expect((await nacitajPonukuVerzie(z.verziaId))?.ponuka).toEqual(pred?.ponuka)
    // platitelDphVerzie: odoslaná podľa snímky (bez údaja = platiteľ), rozpracovaná podľa firmy
    expect(platitelDphVerzie({ uzamknutaKedy: new Date(), snimkaPonuky: v?.snimkaPonuky }, true)).toBe(false)
    expect(platitelDphVerzie({ uzamknutaKedy: new Date(), snimkaPonuky: { format: 1 } }, false)).toBe(true)
    expect(platitelDphVerzie({ uzamknutaKedy: new Date(), snimkaPonuky: null }, false)).toBe(true)
    expect(platitelDphVerzie({ uzamknutaKedy: null, snimkaPonuky: null }, false)).toBe(false)
  })
})
