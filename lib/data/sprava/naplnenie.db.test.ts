/**
 * Naplnenie Správy zo vzorovej zákazky (lib/data/jadro/naplnenie-spravy.ts) nad testovacou databázou: čo doplní,
 * idempotencia (druhé spustenie nič nezmení), ručne zmenené hodnoty sa neprepíšu, odkazy položiek vzoru na cenník,
 * databáza bez vzoru.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka, mernaJednotka, nastavenieModulu, polozka, sablonaMiestnosti, sablonaSekcie, zakazka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { MODULY } from '@/lib/moduly'
import { citajSubor } from '@/lib/testy/data'
import { kodyMiestnosti, naplnSpravu, popisNaplnenia, porovnajKodyMiestnosti, terminPreNovuZakazku } from '../jadro/naplnenie-spravy'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { VZOR_ZAKAZKA_ID } from '../jadro/zakazky'

async function pripravVzor() {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
}

const katalogPodlaNazvu = async (nazov: string) => {
  const [k] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov))
  if (!k) throw new Error(`Položka cenníka „${nazov}“ nie je.`)
  return k
}

/** Stav všetkých tabuliek, ktoré naplnenie mení (na porovnanie pred a po). */
async function snimka() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    sekcie: await db().select().from(sablonaSekcie).orderBy(asc(sablonaSekcie.id)),
    mj: await db().select().from(mernaJednotka).orderBy(asc(mernaJednotka.znacka)),
    miestnosti: await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    polozky: await db().select({ id: polozka.id, k: polozka.katalogPolozkaId, v: polozka.verziaRiadku }).from(polozka).orderBy(asc(polozka.id)),
  }
}

afterAll(async () => {
  await zatvorDb()
})

describe('pomocné funkcie', () => {
  it('kódy miestností z údaja a ich prirodzené poradie', () => {
    expect(kodyMiestnosti('1.03 a 1.04')).toEqual(['1.03', '1.04'])
    expect(kodyMiestnosti('1.02, 2.02')).toEqual(['1.02', '2.02'])
    expect(kodyMiestnosti('chodba')).toEqual([])
    expect(['2.01', '1.10', '1.2', '1.02', '1.2.1'].sort(porovnajKodyMiestnosti)).toEqual(['1.02', '1.2', '1.2.1', '1.10', '2.01'])
    expect(porovnajKodyMiestnosti('1.01', '1.01')).toBe(0)
  })

  it('termín vzoru pre novú zákazku: dohodou s textom, bez dátumov jednej zákazky', () => {
    expect(terminPreNovuZakazku({ rezim: 'datumy', od: '2026-03-01', do: '2026-04-15', text: '  cca 6 týždňov ' })).toEqual({ rezim: 'dohoda', od: null, do: null, text: 'cca 6 týždňov' })
  })
})

describe('naplnenie zo vzorovej zákazky', () => {
  beforeAll(pripravVzor)

  it('doplní cenník, šablóny sekcií a miestností, merné jednotky a nastavenia konfigurátorov', async () => {
    const v = await naplnSpravu(db())
    expect(v).toEqual({
      vzor: true,
      cennik: { polozky: 349, sekcia: 349, udaje: 123, poradie: 349, predvolenaVazba: 17 },
      odkazy: 0,
      odkazyBezZhody: 0,
      sablonySekcii: { nove: 48, moduly: 18 },
      merneJednotky: 9,
      sablonyMiestnosti: 8,
      nastaveniaModulov: 18,
      predvoleneTexty: { moduly: 18, poznamky: 5, terminy: 11, platby: 18 },
    })
    expect(popisNaplnenia(v)).toEqual([
      'cenník: 349 položiek (sekcia 349, údaje 123, poradie 349, predvolená väzba 17)',
      'šablóny sekcií: 48 v 18 moduloch',
      'merné jednotky: 9',
      'šablóny miestností: 8',
      'nastavenia konfigurátorov: 18',
      'predvolené texty konfigurátorov: 18 (poznámky 5, termín 11, splátky 18)',
    ])

    // položka cenníka podľa prvého výskytu vo vzore: sekcia, údaje bez miestnosti a interných kľúčov, poradie, väzba
    const zarubna = await katalogPodlaNazvu('ZÁRUBŇA OBLÔŽKOVÁ')
    expect(zarubna).toMatchObject({
      sekcia: 'Interiérové dvere',
      udaje: { popis: '110', rozmer: '1970x600', vyrobca: 'Solodoor', kodProduktu: 'CPL 60 biela' },
      poradie: 8,
      predvolenaVazba: null,
    })
    expect(await katalogPodlaNazvu('Stierkovanie stien - sadrová omietka')).toMatchObject({ sekcia: 'Práce murárske', predvolenaVazba: 'steny' })
    expect((await katalogPodlaNazvu('Doprava')).udaje).toEqual({})

    // dvere: dve rovnomenné sekcie vzoru sú v šablóne raz
    const dvere = await db().select().from(sablonaSekcie).where(eq(sablonaSekcie.modulKod, 'dvere')).orderBy(asc(sablonaSekcie.poradie))
    expect(dvere.map((s) => [s.poradie, s.nazov])).toEqual([
      [1, 'Vstupné dvere bezpečnostné'],
      [2, 'Bezobložkové stavebné púzdro'],
      [3, 'Interiérové dvere'],
      [4, 'Interiérové dvere posuvné do púzdra'],
      [5, 'Kovanie'],
    ])

    const mj = await db().select().from(mernaJednotka).orderBy(asc(mernaJednotka.poradie))
    expect(mj.map((j) => j.znacka)).toEqual(['m²', 'bm', 'm', 'ks', 'set', 'bal', 'km', 'hod', 'rol'])
    expect(mj[0]).toMatchObject({ nazov: 'meter štvorcový', aktivna: true })
    // dáta zákaziek a cenníka ostávajú s „m2“ a „sety“
    const [m2] = await db().execute<{ pocet: number }>(sql`select count(*)::int as pocet from polozka where mj in ('m2', 'sety')`).then((r) => r.rows)
    expect(m2?.pocet).toBeGreaterThan(0)

    const miestnosti = await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.poradie))
    expect(miestnosti.map((m) => [m.kod, m.nazov])).toEqual([
      ['1.01', ''],
      ['1.02', ''],
      ['1.03', ''],
      ['1.04', ''],
      ['1.08', ''],
      ['2.01', ''],
      ['2.02', ''],
      ['2.03', ''],
    ])

    const moduly = await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.poradie))
    expect(moduly.map((m) => m.modulKod)).toEqual(MODULY.map((m) => m.kod))
    expect(moduly.find((m) => m.modulKod === 'stavba-material')).toMatchObject({ poradie: 2, skryty: false, predvoleneZapnuty: true, predvolenaPrirazka: '0.1000000000' })
    // predvolené texty novej zákazky = poznámky, termín (dohodou s textom) a splátky modulu vzoru; popis a minimum prázdne
    expect(moduly.find((m) => m.modulKod === 'stavba-praca')).toMatchObject({
      popis: '',
      minimalnaPrirazka: null,
      predvolenePoznamky: ['V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.', 'Nivelácia do hrúbky 3 mm.'],
      predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: '' },
      predvolenePlatby: [
        { podiel: '0.5', udalost: 'po podpise ZoD' },
        { podiel: '0.5', udalost: 'po ukončení prác a podpise preberacieho protokolu' },
      ],
    })
    expect(moduly.find((m) => m.modulKod === 'podlaha')).toMatchObject({
      predvolenePoznamky: [],
      predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: 'cca. 5 týždňov' },
      predvolenePlatby: [{ podiel: '1', udalost: 'po podpise ZoD' }],
    })
    expect(moduly.find((m) => m.modulKod === 'vstavany-nabytok')?.predvolenePlatby.map((p) => p.podiel)).toEqual(['0.5', '0.45', '0.05'])

    // AuditLog: zdroj systém, operácia sprava.naplnenie, jedno pole = jeden záznam
    const [a] = await db()
      .execute<{ pocet: number }>(sql`select count(*)::int as pocet from audit_log where operacia = 'sprava.naplnenie' and zdroj = 'system'`)
      .then((r) => r.rows)
    expect(a?.pocet).toBe(349 + 123 + 349 + 17 + 48 + 9 + 8 + 18 + 5 + 11 + 18)
  })

  it('druhé spustenie nič nezmení', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db())
    expect(v).toMatchObject({ cennik: { polozky: 0 }, odkazy: 0, sablonySekcii: { nove: 0 }, merneJednotky: 0, sablonyMiestnosti: 0, nastaveniaModulov: 0, predvoleneTexty: { moduly: 0 } })
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(pred)
  })

  it('ručne zmenené hodnoty sa neprepíšu (ani vyprázdnené pole, premenovaná šablóna, vypnutá jednotka)', async () => {
    const k = await katalogPodlaNazvu('Penetrácia hĺbková')
    // admin presunul položku medzi nezaradené a vymazal údaje / poradie (zmena cez Správu zapíše AuditLog)
    await db().update(katalogPolozka).set({ sekcia: '', poradie: 0, predvolenaVazba: null }).where(eq(katalogPolozka.id, k.id))
    await db().insert(auditLog).values(
      (['sekcia', 'poradie'] as const).map((pole) => ({ entita: 'katalog_polozka', entitaId: k.id, pole, staraHodnota: null, novaHodnota: null, zdroj: 'rucne' as const })),
    )
    await db().update(sablonaSekcie).set({ nazov: 'Búranie' }).where(and(eq(sablonaSekcie.modulKod, 'stavba-praca'), eq(sablonaSekcie.nazov, 'Práce búracie')))
    await db().update(mernaJednotka).set({ aktivna: false, nazov: 'rolka (kotúč)' }).where(eq(mernaJednotka.znacka, 'rol'))
    await db().update(sablonaMiestnosti).set({ kod: '1.05' }).where(eq(sablonaMiestnosti.kod, '1.08'))
    await db().update(nastavenieModulu).set({ predvolenaPrirazka: '0.35', skryty: true }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    // admin vyprázdnil poznámky a splátky Stavby – práce a termín Podlahy (zmena cez Správu zapíše AuditLog)
    await db()
      .update(nastavenieModulu)
      .set({ predvolenePoznamky: [], predvolenePlatby: [] })
      .where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    await db().update(nastavenieModulu).set({ predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: '' } }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    await db().insert(auditLog).values([
      { entita: 'nastavenie_modulu', entitaId: 'stavba-praca', pole: 'predvolenePoznamky', staraHodnota: null, novaHodnota: [], zdroj: 'rucne' as const },
      { entita: 'nastavenie_modulu', entitaId: 'stavba-praca', pole: 'predvolenePlatby', staraHodnota: null, novaHodnota: [], zdroj: 'rucne' as const },
      { entita: 'nastavenie_modulu', entitaId: 'podlaha', pole: 'predvolenyTermin', staraHodnota: null, novaHodnota: null, zdroj: 'rucne' as const },
    ])

    const v = await naplnSpravu(db())
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await katalogPodlaNazvu('Penetrácia hĺbková')).toMatchObject({ sekcia: '', poradie: 0 })
    expect((await db().select().from(sablonaSekcie).where(eq(sablonaSekcie.modulKod, 'stavba-praca'))).map((s) => s.nazov)).toContain('Búranie')
    expect((await db().select().from(sablonaSekcie).where(eq(sablonaSekcie.modulKod, 'stavba-praca'))).map((s) => s.nazov)).not.toContain('Práce búracie')
    expect((await db().select().from(mernaJednotka).where(eq(mernaJednotka.znacka, 'rol')))[0]).toMatchObject({ aktivna: false, nazov: 'rolka (kotúč)' })
    expect((await db().select().from(sablonaMiestnosti)).map((m) => m.kod)).not.toContain('1.08')
    expect((await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'podlaha')))[0]).toMatchObject({
      predvolenaPrirazka: '0.3500000000',
      skryty: true,
      predvolenyTermin: { rezim: 'dohoda', text: '' },
    })
    expect((await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca')))[0]).toMatchObject({ predvolenePoznamky: [], predvolenePlatby: [] })
  })

  it('položke vzoru bez odkazu na cenník ho doplní (modul, názov a MJ ako seed)', async () => {
    const [p] = await db()
      .select({ id: polozka.id, k: polozka.katalogPolozkaId })
      .from(polozka)
      .where(eq(polozka.predmet, 'Vložka obojstranná'))
    await db().update(polozka).set({ katalogPolozkaId: null }).where(eq(polozka.id, p!.id))
    const v = await naplnSpravu(db())
    expect(v).toMatchObject({ odkazy: 1, odkazyBezZhody: 0 })
    expect(popisNaplnenia(v)).toEqual(['odkazy položiek vzoru na cenník: 1'])
    const [po] = await db().select({ k: polozka.katalogPolozkaId }).from(polozka).where(eq(polozka.id, p!.id))
    expect(po?.k).toBe(p!.k)
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'polozka'), eq(auditLog.entitaId, p!.id), eq(auditLog.operacia, 'sprava.naplnenie')))
    expect(a).toMatchObject({ zakazkaId: VZOR_ZAKAZKA_ID, pole: 'katalogPolozkaId', zdroj: 'system' })

    // predmet, ktorý v cenníku nie je, sa nespáruje
    await db().update(polozka).set({ katalogPolozkaId: null, predmet: 'Úplne nová vec' }).where(eq(polozka.id, p!.id))
    const v2 = await naplnSpravu(db())
    expect(v2).toMatchObject({ odkazy: 0, odkazyBezZhody: 1 })
    expect(popisNaplnenia(v2)).toEqual(['položky vzoru bez odkazu na cenník, ktoré sa nespárovali: 1', 'Nič nebolo treba doplniť.'])
  })
})

describe('databáza bez vzorovej zákazky', () => {
  beforeAll(async () => {
    await pripravVzor()
    await db().delete(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
  })

  it('doplní iba merné jednotky z cenníka a nastavenia konfigurátorov (prirážka z Nastavení)', async () => {
    const v = await naplnSpravu(db())
    expect(v).toMatchObject({ vzor: false, cennik: { polozky: 0 }, sablonySekcii: { nove: 0 }, sablonyMiestnosti: 0, merneJednotky: 9, nastaveniaModulov: 18, predvoleneTexty: { moduly: 0 } })
    expect(popisNaplnenia(v)[0]).toBe('Vzorová zákazka v databáze nie je – cenník, šablóny sekcií a miestností sa nedopĺňajú.')
    expect((await db().select().from(nastavenieModulu)).every((m) => m.predvolenaPrirazka === null)).toBe(true)
  })
})
