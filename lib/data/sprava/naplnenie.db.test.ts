/**
 * Naplnenie Správy zo vzorovej zákazky (lib/data/jadro/naplnenie-spravy.ts) nad testovacou databázou: čo doplní,
 * idempotencia (druhé spustenie nič nezmení), ručne zmenené hodnoty sa neprepíšu, odkazy položiek vzoru na cenník,
 * úvodné zostavy (iba raz, chýbajúca položka sa vynechá), databáza bez vzoru.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka, mernaJednotka, nastavenieModulu, polozka, sablonaMiestnosti, sablonaSekcie, zakazka, zostava, zostavaPolozka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { MODULY } from '@/lib/moduly'
import { citajSubor } from '@/lib/testy/data'
import { BEZ_DOPLNENIA, kodyMiestnosti, naplnSpravu, popisNaplnenia, porovnajKodyMiestnosti, terminPreNovuZakazku } from '../jadro/naplnenie-spravy'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { REGISTER_NAPLNENI } from '../jadro/naplnenie/register'
import type { VysledokModulu } from '../jadro/naplnenie/typy'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { naplnUvodneZostavy, UVODNE_ZOSTAVY } from '../jadro/uvodne-zostavy'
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
    zostavy: await db().select().from(zostava).orderBy(asc(zostava.id)),
    polozkyZostav: await db().select().from(zostavaPolozka).orderBy(asc(zostavaPolozka.id)),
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
    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
    // konfigurátory 06 – 18 z registra: každý riadok registra dostal revíziu 1 (čísla overuje DB test modulu – tu
    // nezávisia od toho, čo pridajú definičné balíky)
    const { moduly: zRegistra, doplnenie, ...zaklad } = v
    expect(Object.keys(zRegistra).sort()).toEqual(REGISTER_NAPLNENI.map((n) => n.kod).sort())
    // doplnenie k25 (kolo k25) má vlastné testy – tu vynechané
    expect(doplnenie).toBeNull()
    expect(zaklad).toEqual({
      vzor: true,
      cennik: { polozky: 349, sekcia: 349, udaje: 123, poradie: 349, predvolenaVazba: 17 },
      odkazy: 0,
      odkazyBezZhody: 0,
      sablonySekcii: { nove: 48, moduly: 18 },
      // 9 základných + 7 balení materiálu (konfigurátor 02)
      merneJednotky: 16,
      sablonyMiestnosti: 8,
      nastaveniaModulov: 18,
      predvoleneTexty: { moduly: 18, poznamky: 5, terminy: 11, platby: 18 },
      zostavy: { nove: 6, vynechanePolozky: 0 },
      // dynamický konfigurátor 01 (definicie-seed.ts)
      definicie: {
        definicia: true,
        novePolozky: 16,
        chybajucePolozky: [],
        sablonyMiestnosti: { nove: 9, doplnene: 0 },
        miestnostiVzoru: 7,
        // dynamický konfigurátor 02 nad 01: 5 nových položiek, príklad 35 položkám bez ceny + 5 novým
        // + 38 položkám cenníka bez mernej jednotky sa doplnila MJ riadku materiálu (vrece, kanister …)
        material: { definicia: true, novePolozky: 5, cenyPrikladu: 40, doplneneMj: 38, chybajucePolozky: [], vynechaneSkupiny: [] },
        // dynamický konfigurátor 03 Zdravotechnika: 3 nové položky s príkladom, MJ „Prerobenie prípojky k radiátoru“;
        // šablóna WC je nová (so značkou wc) – pridávať netreba
        zdravotechnika: { definicia: true, novePolozky: 3, cenyPrikladu: 3, doplneneMj: 1, chybajucePolozky: [], znackaWc: false, vynechaneOdporucania: [] },
        // dynamický konfigurátor 04 Elektroinštalácia: 5 nových položiek s príkladom (nákup a predaj × 1,38), vlastná
        // prirážka 8 položkám vzoru (7 × 0,38, hrebeň 1,2), MJ majú všetky položky; šablóna Chodba dostane značku chodba
        elektroinstalacia: { definicia: true, novePolozky: 5, cenyPrikladu: 5, vlastnePrirazky: 8, doplneneMj: 0, chybajucePolozky: [], znackaChodba: true, vynechaneOdporucania: [] },
        // dynamický konfigurátor 05 Podlaha (k16): vlastná prirážka 4 položkám vzoru (predaj ≠ nákup × 1,2), 2 nové
        // položky s príkladom (vinyl, drevená), MJ majú všetky položky, prepojenie na plávajúcu podlahu 01 prejde
        podlaha: { definicia: true, novePolozky: 2, cenyPrikladu: 2, vlastnePrirazky: 4, doplneneMj: 0, chybajucePolozky: [], vynechanePrepojenie: false },
      },
    })
    expect(popisNaplnenia(v)).toEqual([
      'cenník: 349 položiek (sekcia 349, údaje 123, poradie 349, predvolená väzba 17)',
      'šablóny sekcií: 48 v 18 moduloch',
      'merné jednotky: 16',
      'šablóny miestností: 8',
      'nastavenia konfigurátorov: 18',
      'predvolené texty konfigurátorov: 18 (poznámky 5, termín 11, splátky 18)',
      'úvodné zostavy konfigurátorov: 6',
      'definícia konfigurátora 01 Stavba – práca: revízia 1 (nové položky cenníka – príklady z ukážky: 16)',
      'šablóny miestností z ukážky: nové 9, doplnené značky a rozmery 0',
      'miestnosti vzorovej zákazky: 7',
      'definícia konfigurátora 02 Stavba – materiál: revízia 1 (nové položky cenníka: 5, ceny „príklad“ položkám bez ceny: 40, doplnené merné jednotky položkám cenníka: 38)',
      'definícia konfigurátora 03 Zdravotechnika: revízia 1 (nové položky cenníka: 3, ceny „príklad“ položkám bez ceny: 3, doplnené merné jednotky položkám cenníka: 1)',
      'definícia konfigurátora 04 Elektroinštalácia: revízia 1 (nové položky cenníka: 5, ceny „príklad“ položkám bez ceny: 5, vlastná prirážka položkám cenníka: 8, doplnené merné jednotky položkám cenníka: 0, šablóna miestnosti „Chodba“ dostala značku chodba)',
      'definícia konfigurátora 05 Podlaha: revízia 1 (nové položky cenníka: 2, ceny „príklad“ položkám bez ceny: 2, vlastná prirážka položkám cenníka: 4, doplnené merné jednotky položkám cenníka: 0)',
      ...popisModulov(zRegistra),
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
    expect(mj.map((j) => j.znacka)).toEqual(['m²', 'bm', 'm', 'ks', 'set', 'bal', 'km', 'hod', 'rol', 'vrece', 'kanister', 'vedro', 'plechovka', 'kartuša', 'platňa', 'sada'])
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
      // šablóny z ukážky dynamického konfigurátora (definicie-seed.ts)
      ['obyvacka', 'Obývačka'],
      ['kuchyna', 'Kuchyňa'],
      ['spalna', 'Spálňa'],
      ['detska-izba', 'Detská izba'],
      ['kupelna', 'Kúpeľňa'],
      ['wc', 'WC'],
      ['chodba', 'Chodba'],
      ['komora', 'Komora'],
      ['balkon', 'Balkón'],
    ])

    const moduly = await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.poradie))
    expect(moduly.map((m) => m.modulKod)).toEqual(MODULY.map((m) => m.kod))
    expect(moduly.find((m) => m.modulKod === 'stavba-material')).toMatchObject({ poradie: 2, skryty: false, predvoleneZapnuty: false, predvolenaPrirazka: '0.1000000000' })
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
    // + definícia 01: 16 položiek a ich ceny, revízia, ukazovateľ, 9 šablón miestností, 7 miestností vzoru
    // + 7 merných jednotiek balení a definícia 02: 5 položiek, 40 cien „príklad“, 38 doplnených MJ, revízia, ukazovateľ
    // + definícia 03: 3 položky, 3 ceny „príklad“, 1 doplnená MJ, revízia, ukazovateľ
    // + definícia 04: 8 vlastných prirážok, 5 položiek, 5 cien „príklad“, značka chodba šablóne Chodba, revízia, ukazovateľ
    // + definícia 05 (k16): 4 vlastné prirážky, 2 položky, 2 ceny „príklad“, revízia, ukazovateľ
    // + konfigurátory 06 – 18 z registra: každá položka, cena, prirážka, MJ, značka, revízia a ukazovateľ
    const zaznamyModulu = (m: VysledokModulu) => m.novePolozky + m.cenyPrikladu + m.cenyFirmy + m.vlastnePrirazky + m.doplneneMj + m.znackySablon + 2
    expect(a?.pocet).toBe(
      349 + 123 + 349 + 17 + 48 + (9 + 7) + 8 + 18 + 5 + 11 + 18 + 6 + (16 * 2 + 1 + 1 + 9 + 7) + (5 + 40 + 38 + 1 + 1) + (3 + 3 + 1 + 1 + 1) + (8 + 5 + 5 + 1 + 1 + 1) + (4 + 2 + 2 + 1 + 1) +
        Object.values(zRegistra).reduce((s, m) => s + zaznamyModulu(m), 0),
    )

    // úvodné zostavy: všetky položky z cenníka vzoru, pravidlá, voliteľné a alternatívy
    const zostavy = await db().select().from(zostava).orderBy(asc(zostava.modulKod), asc(zostava.poradie))
    expect(zostavy.map((z) => [z.modulKod, z.poradie, z.nazov, z.aktivna])).toEqual([
      ['baterie-sanita-obklad-dlazba-radiatory', 1, 'WC závesné – komplet', true],
      ['baterie-sanita-obklad-dlazba-radiatory', 2, 'Umývadlo s podomietkovou batériou', true],
      ['elektroinstalacia', 1, 'Vypínač – komplet', true],
      ['podlaha', 1, 'Laminátová podlaha – materiál', true],
      ['stavba-praca', 1, 'Maľovanie bytu', true],
      ['stavba-praca', 2, 'Pokládka podláh', true],
    ])
    const polozkyZostav = await db()
      .select({ z: zostavaPolozka.zostavaId, nazov: katalogPolozka.nazov, modul: katalogPolozka.modulKod, p: zostavaPolozka })
      .from(zostavaPolozka)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, zostavaPolozka.katalogPolozkaId))
      .orderBy(asc(zostavaPolozka.poradie))
    expect(polozkyZostav.length).toBe(UVODNE_ZOSTAVY.reduce((s, z) => s + z.polozky.length, 0))
    for (const z of UVODNE_ZOSTAVY) {
      const p = polozkyZostav.filter((x) => x.z === z.id)
      expect(p.map((x) => x.nazov)).toEqual(z.polozky.map((x) => x.nazov))
      expect(p.every((x) => x.modul === z.modulKod)).toBe(true)
    }
    const malovanie = polozkyZostav.filter((x) => x.z === UVODNE_ZOSTAVY[0]!.id).map((x) => x.p)
    expect(malovanie.map((p) => [p.pravidlo, p.mnozstvo, p.vymera, p.koeficient, p.predvolenaVybrana])).toEqual([
      ['pevne', '1.000', null, null, true],
      ['vymera', null, 'steny', '1.0000', true],
      ['vymera', null, 'stropy', '1.0000', true],
      ['vymera', null, 'malba_biela', '1.0000', true],
      ['vymera', null, 'malba_zelena', '1.0000', false],
    ])
    const laminat = polozkyZostav.find((x) => x.nazov === 'Podlaha laminátová HOME Classic, klik sys.')!.p
    expect([laminat.vymera, laminat.koeficient]).toEqual(['podlaha_laminat', '1.1000'])
    expect(polozkyZostav.filter((x) => x.p.skupina === 'Typ vypínača').map((x) => [x.nazov, x.p.predvolenaVybrana])).toEqual([
      ['montáž vypínačov 1 a 5', true],
      ['montáž vypínačov 6', false],
      ['montáž vypínačov 6+6', false],
    ])
  })

  it('druhé spustenie nič nezmení', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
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

    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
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
    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v).toMatchObject({ odkazy: 1, odkazyBezZhody: 0 })
    expect(popisNaplnenia(v)).toEqual(['odkazy položiek vzoru na cenník: 1'])
    const [po] = await db().select({ k: polozka.katalogPolozkaId }).from(polozka).where(eq(polozka.id, p!.id))
    expect(po?.k).toBe(p!.k)
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'polozka'), eq(auditLog.entitaId, p!.id), eq(auditLog.operacia, 'sprava.naplnenie')))
    expect(a).toMatchObject({ zakazkaId: VZOR_ZAKAZKA_ID, pole: 'katalogPolozkaId', zdroj: 'system' })

    // predmet, ktorý v cenníku nie je, sa nespáruje
    await db().update(polozka).set({ katalogPolozkaId: null, predmet: 'Úplne nová vec' }).where(eq(polozka.id, p!.id))
    const v2 = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v2).toMatchObject({ odkazy: 0, odkazyBezZhody: 1 })
    expect(popisNaplnenia(v2)).toEqual(['položky vzoru bez odkazu na cenník, ktoré sa nespárovali: 1', 'Nič nebolo treba doplniť.'])
  })
})

describe('úvodné zostavy', () => {
  beforeAll(pripravVzor)

  it('vložia sa iba raz: zmazaná ani upravená sa nevráti, obsadený názov sa nepoužije, chýbajúca položka sa vynechá', async () => {
    await naplnSpravu(db(), BEZ_DOPLNENIA)
    const [malovanie, podlahy] = UVODNE_ZOSTAVY as [(typeof UVODNE_ZOSTAVY)[number], (typeof UVODNE_ZOSTAVY)[number]]
    // admin zostavu zmazal (AuditLog má jej zmazanie) a inú premenoval
    await db().delete(zostava).where(eq(zostava.id, malovanie.id))
    await db().insert(auditLog).values({ entita: 'zostava', entitaId: malovanie.id, pole: null, staraHodnota: { nazov: malovanie.nazov }, novaHodnota: null, zdroj: 'rucne', operacia: 'zostava.zmaz' })
    await db().update(zostava).set({ nazov: 'Podlahy po svojom' }).where(eq(zostava.id, podlahy.id))
    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v.zostavy).toEqual({ nove: 0, vynechanePolozky: 0 })
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect((await db().select().from(zostava).where(eq(zostava.id, malovanie.id))).length).toBe(0)
    expect((await db().select().from(zostava).where(eq(zostava.id, podlahy.id)))[0]?.nazov).toBe('Podlahy po svojom')

    // nová definícia: chýbajúca a opakovaná položka sa vynechá; bez položiek a s obsadeným názvom sa nevloží
    const audit: Parameters<typeof naplnUvodneZostavy>[1] = []
    const zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown) =>
      ({ ktoId: null, zakazkaId: null, verziaId: null, entita, entitaId, pole, staraHodnota: stara, novaHodnota: nova, zdroj: 'system', operacia: 'sprava.naplnenie' }) as const
    const r = await naplnUvodneZostavy(db(), audit, zaznam, null, [
      {
        id: '7c1e0a52-0b2d-4f5e-9a10-5a0e000000a1',
        modulKod: 'podlaha',
        nazov: 'Skúšobná',
        popis: '',
        polozky: [
          { nazov: ' soklová LIŠTA ', pravidlo: { druh: 'pevne', mnozstvo: '7' } },
          { nazov: 'Soklová lišta', pravidlo: { druh: 'cennik' } },
          { nazov: 'Neexistujúca', pravidlo: { druh: 'cennik' } },
        ],
      },
      { id: '7c1e0a52-0b2d-4f5e-9a10-5a0e000000a2', modulKod: 'podlaha', nazov: 'Prázdna', popis: '', polozky: [{ nazov: 'Nič', pravidlo: { druh: 'cennik' } }] },
      { id: '7c1e0a52-0b2d-4f5e-9a10-5a0e000000a3', modulKod: 'podlaha', nazov: 'laminátová podlaha – MATERIÁL', popis: '', polozky: [{ nazov: 'Soklová lišta', pravidlo: { druh: 'cennik' } }] },
    ])
    expect(r).toEqual({ nove: 1, vynechanePolozky: 3 })
    expect(audit.map((a) => [a.entita, a.entitaId, a.pole])).toEqual([['zostava', '7c1e0a52-0b2d-4f5e-9a10-5a0e000000a1', null]])
    const p = await db().select().from(zostavaPolozka).where(eq(zostavaPolozka.zostavaId, '7c1e0a52-0b2d-4f5e-9a10-5a0e000000a1'))
    expect(p.map((x) => [x.pravidlo, x.mnozstvo])).toEqual([['pevne', '7.000']])
    expect((await db().select().from(zostava).where(eq(zostava.modulKod, 'podlaha'))).map((z) => [z.nazov, z.poradie])).toEqual([
      ['Laminátová podlaha – materiál', 1],
      ['Skúšobná', 2],
    ])
  })
})

describe('databáza bez vzorovej zákazky', () => {
  beforeAll(async () => {
    await pripravVzor()
    await db().delete(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
  })

  it('doplní iba merné jednotky z cenníka a nastavenia konfigurátorov (prirážka z Nastavení)', async () => {
    const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v).toMatchObject({ vzor: false, cennik: { polozky: 0 }, sablonySekcii: { nove: 0 }, sablonyMiestnosti: 0, merneJednotky: 16, nastaveniaModulov: 18, predvoleneTexty: { moduly: 0 }, zostavy: { nove: 0 } })
    expect(popisNaplnenia(v)[0]).toBe('Vzorová zákazka v databáze nie je – cenník, šablóny sekcií a miestností sa nedopĺňajú.')
    expect((await db().select().from(nastavenieModulu)).every((m) => m.predvolenaPrirazka === null)).toBe(true)
  })
})
