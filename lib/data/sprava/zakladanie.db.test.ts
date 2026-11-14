/**
 * Zakladanie novej zákazky podľa Správy (nastavenia konfigurátorov a šablóny sekcií): prázdna zákazka zo server
 * action aj z jadra, bez šablóny, a sprievodca (plán bez AI → použitie plánu).
 */
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nastavTransport } from '@/lib/ai/klient'
import { planSprievodcu, pouziPlanDb } from '@/lib/ai/sprievodca'
import type { KontextPoziadavky } from '@/lib/ai/spolocne'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { nastavenieModulu, sablonaSekcie } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { klucSekcie } from '@/lib/cennik'
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { citajSubor } from '@/lib/testy/data'
import { naplnSpravu } from '../jadro/naplnenie-spravy'
import { nacitajVerziu } from '../jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { prazdnyRozpocet, sablonaNovejZakazkyDb, zalozPrazdnuZakazkuDb } from '../jadro/zakazky'
import { prihlasenyAko } from '../testy/poziadavka'
import { zalozZakazku } from '../zakazky'

vi.mock('next/headers', async () => (await import('../testy/poziadavka')).nextHeaders)

let rozpoctar: TestovaciPouzivatel & { cookie: string }

const modul = (r: Rozpocet, kod: string): Modul => r.moduly.find((m) => m.kod === kod)!

async function rozpocetZakazky(verziaId: string) {
  return (await nacitajVerziu(db(), verziaId))!.rozpocet
}

beforeAll(async () => {
  nastavTransport(undefined)
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db())
  const u = await zalozTestovacieho('rozpoctar')
  rozpoctar = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
})

beforeEach(async () => {
  // predvolené nastavenia konfigurátorov z naplnenia (testy ich menia)
  await db().update(nastavenieModulu).set({ predvoleneZapnuty: true }).where(sql`true`)
  await db().update(sablonaSekcie).set({ aktivna: true }).where(sql`true`)
  prihlasenyAko(rozpoctar.cookie)
})

afterAll(async () => {
  await zatvorDb()
})

describe('prázdna zákazka podľa Správy', () => {
  it('server action: sekcie zo šablóny v poradí, prirážky z nastavení konfigurátorov, všetko zapnuté, bez položiek', async () => {
    const z = await zalozZakazku({ nazov: 'Byt so šablónou' })
    if (!z.ok) throw new Error(z.sprava)
    const r = await rozpocetZakazky(z.verziaId)
    expect(r.moduly).toHaveLength(18)
    expect(r.moduly.every((m) => m.zapnuty && m.polozky.length === 0)).toBe(true)
    expect(modul(r, 'stavba-praca').sekcie.map((s) => s.nazov)).toEqual([
      'Práce búracie',
      'Práce murárske',
      'Montáž dverí',
      'Montáž podláh',
      'Práce obkladačské',
      'Práce maliarske',
      'Ostatné práce',
      'Montáž doplnkov',
      'Iné náklady',
    ])
    expect(modul(r, 'dvere').sekcie.map((s) => s.nazov)).toEqual([
      'Vstupné dvere bezpečnostné',
      'Bezobložkové stavebné púzdro',
      'Interiérové dvere',
      'Interiérové dvere posuvné do púzdra',
      'Kovanie',
    ])
    expect(r.moduly.reduce((n, m) => n + m.sekcie.length, 0)).toBe(48)
    expect(modul(r, 'stavba-praca').prirazka).toBe('0.2')
    expect(modul(r, 'stavba-material').prirazka).toBe('0.1')
  })

  it('vypnutý modul, prirážka „z Nastavení“ (null) a neaktívna šablóna sekcie sa prejavia v novej zákazke', async () => {
    await db().update(nastavenieModulu).set({ predvoleneZapnuty: false }).where(eq(nastavenieModulu.modulKod, 'klimatizacie'))
    await db().update(nastavenieModulu).set({ predvolenaPrirazka: null }).where(eq(nastavenieModulu.modulKod, 'stavba-material'))
    await db().update(sablonaSekcie).set({ aktivna: false }).where(and(eq(sablonaSekcie.modulKod, 'dvere'), eq(sablonaSekcie.nazov, 'Kovanie')))
    const s = await sablonaNovejZakazkyDb(db())
    expect(s.moduly.klimatizacie).toMatchObject({ zapnuty: false, prirazka: '0.1' })
    expect(s.moduly['stavba-material']).toMatchObject({ zapnuty: true, prirazka: null })
    const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Bez klimy' }, rozpoctar.id))
    const r = await rozpocetZakazky(z.verziaId)
    expect(modul(r, 'klimatizacie')).toMatchObject({ zapnuty: false, prirazka: '0.1' })
    expect(modul(r, 'stavba-material').prirazka).toBe('0.2')
    expect(modul(r, 'dvere').sekcie.map((s) => s.nazov)).not.toContain('Kovanie')
    await db().update(nastavenieModulu).set({ predvolenaPrirazka: '0.1' }).where(eq(nastavenieModulu.modulKod, 'stavba-material'))
  })

  it('predvolené poznámky, termín a splátky zo Správy dostane nová zákazka; zmena Správy existujúcu zákazku nezmení', async () => {
    const texty = {
      predvolenePoznamky: ['Cena platí pri prístupe výťahom.', 'Lišty sú v cene.'],
      predvolenyTermin: { rezim: 'dohoda' as const, od: null, do: null, text: 'do 3 týždňov od objednávky' },
      predvolenePlatby: [
        { podiel: '0.3', udalost: 'záloha pri objednávke' },
        { podiel: '0.7', udalost: 'po pokládke' },
      ],
    }
    const [povodne] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    await db().update(nastavenieModulu).set(texty).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    const z = await zalozZakazku({ nazov: 'S textami zo Správy' })
    if (!z.ok) throw new Error(z.sprava)
    const r = await rozpocetZakazky(z.verziaId)
    expect(modul(r, 'podlaha')).toMatchObject({ poznamky: texty.predvolenePoznamky, termin: texty.predvolenyTermin, platby: texty.predvolenePlatby })
    // ostatné konfigurátory majú texty z naplnenia (vzor)
    expect(modul(r, 'stavba-praca').poznamky).toEqual(['V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.', 'Nivelácia do hrúbky 3 mm.'])
    expect(modul(r, 'stavba-praca').platby.map((p) => p.podiel)).toEqual(['0.5', '0.5'])
    expect(modul(r, 'okna').termin.text).toBe('cca. 5 týždňov')

    // zmena Správy: existujúca zákazka ostane, ďalšia nová dostane nové texty
    await db().update(nastavenieModulu).set({ predvolenePoznamky: [], predvolenePlatby: [] }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    expect(modul(await rozpocetZakazky(z.verziaId), 'podlaha').poznamky).toEqual(texty.predvolenePoznamky)
    const z2 = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Bez textov' }, rozpoctar.id))
    expect(modul(await rozpocetZakazky(z2.verziaId), 'podlaha')).toMatchObject({ poznamky: [], platby: [], termin: texty.predvolenyTermin })
    await db()
      .update(nastavenieModulu)
      .set({ predvolenePoznamky: povodne!.predvolenePoznamky, predvolenyTermin: povodne!.predvolenyTermin, predvolenePlatby: povodne!.predvolenePlatby })
      .where(eq(nastavenieModulu.modulKod, 'podlaha'))
  })

  it('Koncept 3: nová prázdna zákazka s nastaveniami z naplnenia (nič predvybrané) a bez riadku nastavenia nemá nič vybrané', async () => {
    await db().update(nastavenieModulu).set({ predvoleneZapnuty: false }).where(sql`true`)
    const z = await zalozZakazku({ nazov: 'Nič vybrané' })
    if (!z.ok) throw new Error(z.sprava)
    const r = await rozpocetZakazky(z.verziaId)
    expect(r.moduly).toHaveLength(18)
    expect(r.moduly.filter((m) => m.zapnuty)).toEqual([])
    // sekcie a prirážky zo Správy ostávajú (zapnutím v kroku 1 je konfigurátor hneď pripravený)
    expect(modul(r, 'stavba-praca').sekcie.length).toBeGreaterThan(0)
    expect(modul(r, 'stavba-material').prirazka).toBe('0.1')
    // predvybraný konfigurátor je zapnutý; modul bez riadku nastavenia je nepredvybraný
    await db().update(nastavenieModulu).set({ predvoleneZapnuty: true }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    const [okna] = await db().delete(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'okna')).returning()
    const s = await sablonaNovejZakazkyDb(db())
    expect(s.moduly.okna).toEqual({ zapnuty: false, prirazka: null })
    const z2 = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Iba podlaha' }, rozpoctar.id))
    const r2 = await rozpocetZakazky(z2.verziaId)
    expect(r2.moduly.filter((m) => m.zapnuty).map((m) => m.kod)).toEqual(['podlaha'])
    expect(modul(r2, 'okna').prirazka).toBe('0.2')
    await db().insert(nastavenieModulu).values(okna!)
  })

  it('bez šablóny (null): 18 zapnutých modulov s prirážkou z Nastavení a bez sekcií; prazdnyRozpocet bez šablóny rovnako', async () => {
    const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Holá' }, rozpoctar.id, null))
    const r = await rozpocetZakazky(z.verziaId)
    expect(r.moduly.every((m) => m.zapnuty && m.prirazka === '0.2' && m.sekcie.length === 0)).toBe(true)
    const p = prazdnyRozpocet({ sadzbaDph: '0.23', prirazka: '0.2' })
    expect(p.moduly.every((m) => m.zapnuty && m.sekcie.length === 0)).toBe(true)
  })
})

describe('sprievodca so Správou', () => {
  function kontext(): KontextPoziadavky {
    return { db: db(), pouzivatelId: rozpoctar.id, zakazkaId: null, verziaId: null, rozpocet: null, citlive: {}, minimalnaPrirazka: null }
  }
  const VSTUP = { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1, rozpocet: '90000', termin: null, poznamka: '' }

  it('plán: predvýber zo Správy sa na plán nevzťahuje (konfigurátory podľa zadania); prirážka a texty zo Správy majú prednosť pred vzorom', async () => {
    // ako po migrácii 0012: nič nie je predvybrané – plán aj tak zapne konfigurátory podľa rozsahu
    await db().update(nastavenieModulu).set({ predvoleneZapnuty: false }).where(sql`true`)
    const [povodne] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    await db()
      .update(nastavenieModulu)
      .set({ predvolenaPrirazka: '0.33', predvolenePoznamky: ['Poznámka zo Správy'], predvolenePlatby: [{ podiel: '1', udalost: 'pri odovzdaní' }] })
      .where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    const v = await planSprievodcu(kontext(), VSTUP)
    if (v.stav !== 'plan') throw new Error(v.sprava)
    expect(v.plan.moduly.find((m) => m.kod === 'svietidla')).toMatchObject({ zapnuty: true })
    expect(v.plan.moduly.find((m) => m.kod === 'stavba-praca')).toMatchObject({ zapnuty: true })
    expect(v.plan.moduly.some((m) => m.dovod.includes('V Správe'))).toBe(false)

    // použitie plánu: bez duplicitných sekcií, chýbajúce sekcie šablóny doplnené
    const zapnute = v.plan.moduly.filter((m) => m.zapnuty).map((m) => m.kod)
    const u = await pouziPlanDb(db(), rozpoctar.id, v.plan.id, { nazov: 'Plán so Správou', zapnuteModuly: zapnute })
    if (!u.ok) throw new Error(u.sprava)
    const r = await rozpocetZakazky(u.verziaId)
    expect(modul(r, 'svietidla').zapnuty).toBe(true)
    expect(modul(r, 'stavba-praca').prirazka).toBe('0.33')
    // predvolené texty zo Správy majú prednosť pred vzorom (aj pri module, ktorý plán naplnil zo vzoru)
    expect(modul(r, 'stavba-praca')).toMatchObject({ poznamky: ['Poznámka zo Správy'], platby: [{ podiel: '1', udalost: 'pri odovzdaní' }] })
    for (const m of r.moduly) {
      const kluce = m.sekcie.map((s) => klucSekcie(s.nazov))
      // dve „Interiérové dvere“ sú z plánu (dve dvere vzoru), inak žiadna sekcia dvakrát
      const duplicitne = kluce.filter((k, i) => kluce.indexOf(k) !== i)
      expect(duplicitne.every((k) => m.kod === 'dvere' && k === 'interiérové dvere'), `${m.kod}: ${duplicitne.join(', ')}`).toBe(true)
    }
    // vypnutý modul (mobiliár pri strednom štandarde bez zapnutia) má sekcie šablóny, aj keď z plánu nič nedostal
    const vypnuty = r.moduly.find((m) => !m.zapnuty)!
    expect(vypnuty.polozky).toHaveLength(0)
    expect(vypnuty.sekcie.length).toBeGreaterThan(0)
    await db()
      .update(nastavenieModulu)
      .set({ predvolenaPrirazka: '0.2', predvolenePoznamky: povodne!.predvolenePoznamky, predvolenePlatby: povodne!.predvolenePlatby })
      .where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
  })
})
