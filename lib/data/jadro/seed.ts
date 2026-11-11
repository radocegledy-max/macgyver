/**
 * Seed vzorovej zákazky „VZOR – s klimatizáciami“ z ROZPOCET_VZOR_opraveny.xlsx (beží pri nasadení z repozitára,
 * aplikácia za behu Excel nečíta):
 *
 * - zákazka (pevné id {@link VZOR_ZAKAZKA_ID}), klient prázdny, verzia 1 s 18 modulmi, sekciami, položkami,
 *   výmerami a väzbami Stavby (`vzorovaZakazkaZExcelu` = import + výmery a väzby podľa dizajnu);
 * - katalóg: položka katalógu pre každý predmet (kód modulu, MJ, dodávateľ) s poslednou cenou v histórii cien
 *   (zdroj `import`, hárok a riadok Excelu), dodávatelia z položiek, výkresy z kódov v položkách (bez súboru);
 * - AuditLog so zdrojom `import` (zákazka, verzia, každý modul, sekcia, položka s pôvodom v Exceli, výmera, katalóg).
 *
 * Opakované spustenie nič nezduplikuje: ak vzorová zákazka existuje, nezmení sa nič; katalógové položky
 * a dodávatelia, ktorí už existujú, sa použijú znova.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { importujExcel, vytvorVzorovuZakazku, type ProblemImportu, type ZdrojPolozky } from '@/lib/import'
import { vypocitajZakazku, type Polozka, type Rozpocet } from '@/lib/kalkulacia'
import { cislo, D, d } from '@/lib/kalkulacia/desatinne'
import type { Databaza, DbAleboTransakcia } from '@/lib/db/klient'
import { dodavatel, katalogCena, katalogPolozka, zakazka } from '@/lib/db/schema'
import { zapisAudit, type ZaznamAuditu } from './audit'
import { doStlpca } from './prevod'
import { vlozPoKusoch } from './riadky'
import { NAZOV_VZORU, predvoleneZNastaveni, VZOR_ZAKAZKA_ID, zalozZakazkuSRozpoctom } from './zakazky'

export const SUBOR_VZORU = 'docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'

/** Ľubovoľné číslo pre pg_advisory_xact_lock (súbežné seedy počkajú). */
const ZAMOK_SEEDU = 724_310_002

export type VysledokSeedu =
  | { stav: 'existuje'; zakazkaId: string }
  | {
      stav: 'zalozena'
      zakazkaId: string
      verziaId: string
      moduly: number
      polozky: number
      vymery: number
      katalog: { nove: number; existujuce: number; ceny: number }
      dodavatelia: number
      vykresy: number
      problemy: ProblemImportu[]
    }

/** Dnešný dátum v Europe/Bratislava (YYYY-MM-DD) – platnosť ceny v katalógu. */
export function dnesVBratislave(teraz = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(teraz)
}

function klucKatalogu(modulKod: string, nazov: string, mj: string): string {
  return `${modulKod}\u0000${nazov.trim().toLowerCase()}\u0000${mj.trim().toLowerCase()}`
}

/** Cena do katalógu (4 desatinné miesta; predaj z enginu sa zaokrúhli, nákup sa musí zmestiť bez straty). */
function cenaKatalogu(x: string | null, zaokruhlit: boolean, kde: string): string | null {
  if (x === null) return null
  return zaokruhlit ? cislo(d(x).toDecimalPlaces(4, D.ROUND_HALF_UP)) : doStlpca(x, 'cenaMj', kde)
}

type VysledokKatalogu = {
  /** id položky v doméne → id katalógovej položky */
  mapa: Map<string, string>
  nove: number
  existujuce: number
  ceny: number
  dodavatelia: number
  /** audit založenia katalógových položiek a dodávateľov (zapíše sa až po založení zákazky) */
  audit: Omit<ZaznamAuditu, 'zakazkaId' | 'verziaId'>[]
  /** id nových cien (doplní sa im zdrojová zákazka) */
  noveCeny: string[]
}

/**
 * Katalóg z rozpočtu: dodávatelia, položky katalógu (predmet, MJ, kód modulu, dodávateľ) a posledná cena
 * do histórie cien. Rovnaký predmet s rovnakou MJ v jednom module = jedna katalógová položka.
 */
export async function naplnKatalog(
  tx: DbAleboTransakcia,
  rozpocet: Rozpocet,
  povod: Readonly<Record<string, ZdrojPolozky>>,
  moznosti: { ktoId: string | null; nazovSuboru: string; platnostOd?: string },
): Promise<VysledokKatalogu> {
  const audit: VysledokKatalogu['audit'] = []
  const vysledokEnginu = vypocitajZakazku(rozpocet)

  // dodávatelia
  const menaDodavatelov = [
    ...new Map(
      rozpocet.moduly
        .flatMap((m) => m.polozky.map((p) => p.dodavatel.trim()))
        .filter((x) => x !== '')
        .map((x) => [x.toLowerCase(), x] as const),
    ).values(),
  ]
  let dodavatelia = 0
  const idDodavatela = new Map<string, string>()
  if (menaDodavatelov.length > 0) {
    const vlozeni = await tx
      .insert(dodavatel)
      .values(menaDodavatelov.map((nazov) => ({ nazov, zmenilId: moznosti.ktoId })))
      .onConflictDoNothing()
      .returning({ id: dodavatel.id, nazov: dodavatel.nazov })
    dodavatelia = vlozeni.length
    for (const v of vlozeni) {
      audit.push({ ktoId: moznosti.ktoId, entita: 'dodavatel', entitaId: v.id, pole: null, staraHodnota: null, novaHodnota: { nazov: v.nazov }, zdroj: 'import', operacia: 'seed' })
    }
    const vsetci = await tx
      .select({ id: dodavatel.id, nazov: dodavatel.nazov })
      .from(dodavatel)
      .where(inArray(sql`lower(${dodavatel.nazov})`, menaDodavatelov.map((x) => x.toLowerCase())))
    for (const x of vsetci) idDodavatela.set(x.nazov.toLowerCase(), x.id)
  }

  // skupiny rovnakých predmetov (posledný výskyt s cenou = posledná nákupná cena)
  type Skupina = { modulKod: string; polozky: Polozka[] }
  const skupiny = new Map<string, Skupina>()
  for (const m of rozpocet.moduly) {
    for (const p of m.polozky) {
      if (p.predmet.trim() === '') continue
      const kluc = klucKatalogu(m.kod, p.predmet, p.mj)
      const s = skupiny.get(kluc) ?? { modulKod: m.kod, polozky: [] }
      s.polozky.push(p)
      skupiny.set(kluc, s)
    }
  }

  const kody = [...new Set(rozpocet.moduly.map((m) => m.kod))]
  const existujuce = kody.length
    ? await tx
        .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, modulKod: katalogPolozka.modulKod })
        .from(katalogPolozka)
        .where(inArray(katalogPolozka.modulKod, kody))
    : []
  const existujucaPodla = new Map(existujuce.map((k) => [klucKatalogu(k.modulKod ?? '', k.nazov, k.mj), k.id]))

  const mapa = new Map<string, string>()
  const nove: { kluc: string; s: Skupina; id: string }[] = []
  let pocetExistujucich = 0
  for (const [kluc, s] of skupiny) {
    const existujuca = existujucaPodla.get(kluc)
    if (existujuca) {
      pocetExistujucich += 1
      for (const p of s.polozky) mapa.set(p.id, existujuca)
    } else {
      const id = crypto.randomUUID()
      nove.push({ kluc, s, id })
      for (const p of s.polozky) mapa.set(p.id, id)
    }
  }

  const reprezentant = (s: Skupina) => [...s.polozky].reverse().find((p) => p.nakupMj !== null || p.cennikovaCena !== null) ?? (s.polozky.at(-1) as Polozka)
  const dodavatelSkupiny = (s: Skupina) => {
    const meno = [...s.polozky].reverse().find((p) => p.dodavatel.trim() !== '')?.dodavatel.trim().toLowerCase()
    return meno ? (idDodavatela.get(meno) ?? null) : null
  }

  await vlozPoKusoch(nove, (kus) =>
    tx.insert(katalogPolozka).values(
      kus.map(({ s, id }) => {
        const p = reprezentant(s)
        return {
          id,
          nazov: p.predmet.trim(),
          mj: p.mj.trim(),
          popis: p.udaje.popis ?? '',
          modulKod: s.modulKod,
          dodavatelId: dodavatelSkupiny(s),
          zmenilId: moznosti.ktoId,
        }
      }),
    ),
  )
  for (const { s, id } of nove) {
    const p = reprezentant(s)
    audit.push({
      ktoId: moznosti.ktoId,
      entita: 'katalog_polozka',
      entitaId: id,
      pole: null,
      staraHodnota: null,
      novaHodnota: { nazov: p.predmet.trim(), mj: p.mj.trim(), modulKod: s.modulKod, povod: povod[p.id] ?? null },
      zdroj: 'import',
      operacia: 'seed',
    })
  }

  // posledná cena každej novej katalógovej položky do histórie cien
  const platnostOd = moznosti.platnostOd ?? dnesVBratislave()
  const ceny = nove
    .map(({ s, id }) => {
      const p = reprezentant(s)
      const vysledok = vysledokEnginu.moduly[s.modulKod]?.polozky[p.id]
      const kde = `Katalóg „${p.predmet}“`
      const cena = {
        id: crypto.randomUUID(),
        katalogPolozkaId: id,
        platnostOd,
        nakupMj: cenaKatalogu(p.nakupMj, false, kde),
        cennikovaCena: cenaKatalogu(p.cennikovaCena, false, kde),
        rabat: p.rabat === null ? null : doStlpca(p.rabat, 'podiel', kde),
        predajMj: cenaKatalogu(vysledok?.predajMj ?? null, true, kde),
        zdroj: 'import' as const,
        zdrojPopis: povod[p.id] ? `${moznosti.nazovSuboru}, hárok ${povod[p.id]?.harok}, riadok ${povod[p.id]?.riadok}` : moznosti.nazovSuboru,
        dodavatelId: dodavatelSkupiny(s),
        vytvorilId: moznosti.ktoId,
      }
      return cena.nakupMj === null && cena.cennikovaCena === null && cena.predajMj === null ? null : cena
    })
    .filter((c) => c !== null)
  await vlozPoKusoch(ceny, (kus) => tx.insert(katalogCena).values(kus))

  return {
    mapa,
    nove: nove.length,
    existujuce: pocetExistujucich,
    ceny: ceny.length,
    dodavatelia,
    audit,
    noveCeny: ceny.map((c) => c.id),
  }
}

/** Seed vzorovej zákazky z obsahu Excelu (jedna transakcia). */
export async function seedVzorovejZakazky(
  databaza: Databaza,
  excel: ArrayBuffer | Uint8Array,
  moznosti: { nazovSuboru?: string; ktoId?: string | null } = {},
): Promise<VysledokSeedu> {
  const nazovSuboru = moznosti.nazovSuboru ?? (SUBOR_VZORU.split('/').at(-1) as string)
  const ktoId = moznosti.ktoId ?? null

  // import mimo transakcie (číta zošit ~1 s, nedrží spojenie ani zámok)
  const predvolene = await predvoleneZNastaveni(databaza)
  const vysledok = await importujExcel(excel, { predvolenaPrirazka: predvolene.prirazka })
  const rozpocet = vytvorVzorovuZakazku(vysledok.rozpocet)

  return databaza.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${ZAMOK_SEEDU})`)
    const [existuje] = await tx.select({ id: zakazka.id }).from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    if (existuje) return { stav: 'existuje', zakazkaId: VZOR_ZAKAZKA_ID }

    const katalog = await naplnKatalog(tx, rozpocet, vysledok.zdroj, { ktoId, nazovSuboru })
    const zalozena = await zalozZakazkuSRozpoctom(tx, {
      id: VZOR_ZAKAZKA_ID,
      udaje: { nazov: NAZOV_VZORU, zodpovednyId: null },
      rozpocet,
      ktoId,
      zdroj: 'import',
      operacia: 'seed',
      povod: vysledok.zdroj,
      katalog: katalog.mapa,
      poznamkaAuditu: { subor: nazovSuboru },
    })
    if (katalog.noveCeny.length > 0) {
      await tx
        .update(katalogCena)
        .set({ zdrojZakazkaId: VZOR_ZAKAZKA_ID })
        .where(and(inArray(katalogCena.id, katalog.noveCeny), isNull(katalogCena.zdrojZakazkaId)))
    }
    await zapisAudit(
      tx,
      katalog.audit.map((a) => ({ ...a, zakazkaId: VZOR_ZAKAZKA_ID, verziaId: zalozena.verziaId })),
    )
    const vykresy = await tx.execute<{ pocet: number }>(
      sql`select count(*)::int as pocet from vykres where zakazka_id = ${VZOR_ZAKAZKA_ID}`,
    )
    const riadky = zalozena.riadky
    return {
      stav: 'zalozena',
      zakazkaId: zalozena.zakazkaId,
      verziaId: zalozena.verziaId,
      moduly: riadky?.moduly.length ?? 0,
      polozky: riadky?.polozky.length ?? 0,
      vymery: riadky?.vymery.length ?? 0,
      katalog: { nove: katalog.nove, existujuce: katalog.existujuce, ceny: katalog.ceny },
      dodavatelia: katalog.dodavatelia,
      vykresy: vykresy.rows[0]?.pocet ?? 0,
      problemy: vysledok.problemy,
    }
  })
}
