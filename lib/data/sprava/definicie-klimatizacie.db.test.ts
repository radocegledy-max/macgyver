/**
 * Naplnenie konfigurátora 17 Klimatizácie nad testovacou DB (docs/KONFIGURATOR-KLIMATIZACIE.md §4, §6.1): vzorová
 * zákazka a 01 – 05 naplnené, potom riadok registra 17 – 5 nových súprav a 6 cien „príklad“ prácam bez ceny, žiadna
 * vlastná prirážka (všetky ceny = nákup × 1,1), značka `spalna` šablóne Spálňa (miestnosti zákaziek bez zmeny),
 * revízia 1 a `definicia_id`, overenie so zdrojmi, štarty nad šablónami miestností firmy a cenníkom z DB dajú zlatú
 * sadu; vzorová zákazka (36 pôvodných položiek, 0,00 €) bez zmeny; druhé naplnenie nič nezmení.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku, type Miestnost } from '@/lib/kalkulacia'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { citajSubor } from '@/lib/testy/data'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, POPIS_PRIKLADU_CENY, sablonaMiestnostiDb } from '../jadro/definicie'
import { NOVE_POLOZKY_17, PRIKLADY_17 } from '../jadro/definicie/klimatizacie'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'
import { NAPLNENIE_KLIMATIZACIE } from '../jadro/naplnenie/klimatizacie'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from '../jadro/zakazky'

const KOD = 'klimatizacie'

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), (v as { id: string }).id)) as NacitanaVerzia
}
const polozky = () => db().select().from(katalogPolozka).where(eq(katalogPolozka.modulKod, KOD)).orderBy(asc(katalogPolozka.poradie), asc(katalogPolozka.id))
const cenyModulu = async () => {
  const ids = (await polozky()).map((r) => r.id)
  return db().select().from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, ids)).orderBy(asc(katalogCena.id))
}
async function snimka() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    ceny: await db().select().from(katalogCena).orderBy(asc(katalogCena.id)),
    definicie: await db().select().from(konfiguratorDefinicia).orderBy(asc(konfiguratorDefinicia.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    sablony: await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.id)),
  }
}
/** Miestnosti novej zákazky zo šablón firmy v DB (aktívne šablóny v poradí, kódy s1 …). */
async function miestnostiSablon(): Promise<Miestnost[]> {
  return (await sablonaMiestnostiDb(db())).map((s, i) => ({ kod: `s${i + 1}`, nazov: s.nazov, poradie: i + 1, dlzka: s.dlzka, sirka: s.sirka, vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] }))
}

let vzorPred: { spolu: string; klima: string; polozky: number }
let cenyPred: Awaited<ReturnType<typeof cenyModulu>>

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  expect((await naplnSpravu(db(), { register: [] })).moduly).toEqual({})
  const r = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet
  const z = vypocitajZakazku(r)
  vzorPred = { spolu: z.predaj.zaokruhlene, klima: z.moduly.klimatizacie!.predaj.zaokruhlene, polozky: r.moduly.find((m) => m.kod === KOD)!.polozky.length }
  cenyPred = await cenyModulu()
})

afterAll(async () => {
  await zatvorDb()
})

describe('naplnenie 17 Klimatizácie', () => {
  it('prvé naplnenie: 5 nových súprav, 11 cien „príklad“ (5 súprav + 6 prác), 0 vlastných prirážok, značka `spalna` jednej šablóne', async () => {
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_KLIMATIZACIE] })
    expect(v.moduly).toEqual({
      klimatizacie: { novePolozky: 5, cenyPrikladu: 11, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 1, chybajucePolozky: [], vynechane: [] },
    })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 17 Klimatizácie: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 11, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0, šablóny miestností s novou značkou: 1)',
    ])
  })

  it('cenník: nové súpravy v sekcii materiálu s cenou „príklad“; 6 prác dostane príklad, práce a materiál s cenou firmy bez zmeny; žiadna vlastná prirážka', async () => {
    const p = await polozky()
    expect(p.every((x) => x.vlastnaPrirazka === null)).toBe(true)
    for (const n of NOVE_POLOZKY_17) {
      const x = p.find((y) => y.nazov === n.nazov)!
      expect([x.mj, x.sekcia]).toEqual(['ks', 'Klimatizácie – príslušenstvo a materiál'])
    }
    for (const [nazov, c] of [...NOVE_POLOZKY_17.map((n) => [n.nazov, n.cena] as const), ...Object.entries(PRIKLADY_17)]) {
      const x = p.find((y) => y.nazov === nazov)!
      const z = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, x.id))
      expect(z.map((y) => [y.nakupMj, y.predajMj, y.zdroj, y.zdrojPopis])).toEqual([[Number(c.nakup).toFixed(4), Number(c.predaj).toFixed(4), 'rucne', POPIS_PRIKLADU_CENY]])
    }
    const po = await cenyModulu()
    expect(po.filter((c) => cenyPred.some((x) => x.id === c.id))).toEqual(cenyPred)
    expect(po.length - cenyPred.length).toBe(11)
  })

  it('značka `spalna` iba šablóne Spálňa; miestnosti vzorovej zákazky sa nemenia (Spálňa bez nej)', async () => {
    const s = await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.poradie))
    expect(s.filter((x) => x.znacky.includes('spalna')).map((x) => x.nazov)).toEqual(['Spálňa'])
    const vzor = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet.miestnosti
    expect(vzor.some((m) => m.znacky.includes('spalna'))).toBe(false)
  })

  it('aktívna definícia: revízia 1 a `definicia_id`, overenie so zdrojmi všetkých aktívnych definícií', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const vsetky = await nacitajDefinicie(db(), Object.values(aktivne))
    const [r] = await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD))
    expect(r).toMatchObject({ revizia: 1, format: 1 })
    expect((await db().select().from(nastavenieModulu).where(and(eq(nastavenieModulu.modulKod, KOD))))[0]?.definiciaId).toBe(r!.id)
    const zdroje = Object.fromEntries(Object.entries(aktivne).filter(([k]) => k !== KOD).map(([k, id]) => [k, vsetky[id]!]))
    const o = overDefiniciu(vsetky[aktivne[KOD]!], { zdroje })
    expect(o.ok ? [] : o.chyby).toEqual([])
  })

  it('štarty nad šablónami miestností firmy a cenníkom z DB: Obývačka a spálňa 2 254,35 € / 22, Do každej izby 3 353,27 €, Jedna do obývačky 1 172,62 €', async () => {
    const m = await miestnostiSablon()
    const id = (await aktivneDefinicieDb(db(), [KOD]))[KOD] as string
    const def = (await nacitajDefinicie(db(), [id]))[id]!
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def))
    const prazdne: KonfigModulu = { definiciaId: id, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
    const vypocet = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet.vypocetMiestnosti
    const vysledok = (start: string) => {
      const k = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === start)!, prazdne, m, vypocet, () => crypto.randomUUID()).konfig
      const o = odhadVolieb({ definicia: def, konfig: { ...k, ceny: snimkaVolieb(def, k, ceny) }, miestnosti: m, vypocet, zdroje: {}, prirazka: '0.1' })
      expect(o.generovanie.chyby).toEqual([])
      return [o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]
    }
    expect(vysledok('obyvackaSpalna')).toEqual([22, 0, '2254.35'])
    expect(vysledok('izby')).toEqual([22, 0, '3353.27'])
    expect(vysledok('obyvacka')).toEqual([22, 0, '1172.62'])
  })

  it('vzorová zákazka: 36 pôvodných položiek bez volieb, 0,00 € – suma zákazky bez zmeny', async () => {
    const r = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet
    const z = vypocitajZakazku(r)
    expect({ spolu: z.predaj.zaokruhlene, klima: z.moduly.klimatizacie!.predaj.zaokruhlene, polozky: r.moduly.find((m) => m.kod === KOD)!.polozky.length }).toEqual(vzorPred)
    expect([vzorPred.klima, vzorPred.polozky]).toEqual(['0.00', 36])
    expect(r.moduly.find((m) => m.kod === KOD)?.konfig).toBeNull()
  })

  it('druhé naplnenie nič nezmení (ani značku šablóny)', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_KLIMATIZACIE] })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(pred)
  })
})
