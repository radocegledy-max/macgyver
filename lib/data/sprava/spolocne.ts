/**
 * Spoločné pomôcky dátovej vrstvy Správy (iba server, bez kontroly oprávnení – tú robia server actions
 * v lib/sprava/akcie.ts): záznamy AuditLogu, kontrola súbežnej úpravy, porovnanie hodnôt, prirážky modulov.
 */
import { eq, inArray } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { nastavenia, nastavenieModulu, pouzivatel } from '@/lib/db/schema'
import type { ZdrojZmeny } from '@/lib/db/typy'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { MODULY } from '@/lib/moduly'
import { formatujCas } from '@/lib/store/texty'
import { hodnotaAuditu, type ZaznamAuditu } from '../jadro/audit'
import { kanonicke } from '../jadro/prevod'
import { ChybaDat, KTO_SYSTEM } from '../jadro/zakazky'
import type { Zmenene } from '@/lib/sprava/typy'

/** Záznam AuditLogu entity Správy (bez zákazky). */
export function zaznamSpravy(
  k: { ktoId: string | null; zdroj: ZdrojZmeny; operacia: string },
  entita: string,
  entitaId: string,
  pole: string | null,
  stara: unknown,
  nova: unknown,
): ZaznamAuditu {
  return {
    ktoId: k.ktoId,
    zakazkaId: null,
    verziaId: null,
    entita,
    entitaId,
    pole,
    staraHodnota: hodnotaAuditu(stara),
    novaHodnota: hodnotaAuditu(nova),
    zdroj: k.zdroj,
    operacia: k.operacia,
  }
}

/** Mená používateľov podľa id (jeden dotaz). */
export async function menaPouzivatelov(tx: DbAleboTransakcia, ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const jedinecne = [...new Set(ids.filter((x): x is string => x !== null))]
  if (jedinecne.length === 0) return new Map()
  const riadky = await tx.select({ id: pouzivatel.id, meno: pouzivatel.name }).from(pouzivatel).where(inArray(pouzivatel.id, jedinecne))
  return new Map(riadky.map((r) => [r.id, r.meno]))
}

export function zmenene(r: { zmenene: Date; zmenilId: string | null }, mena: ReadonlyMap<string, string>): Zmenene {
  return { kedy: r.zmenene.toISOString(), kto: r.zmenilId ? (mena.get(r.zmenilId) ?? null) : null }
}

/**
 * Kontrola súbežnej úpravy: `ocakavana` = verzia riadku, ktorú používateľ videl (vynechaná = bez kontroly).
 * Pri nezhode `konflikt` s menom a časom poslednej zmeny.
 */
export async function overVerziu(
  tx: DbAleboTransakcia,
  riadok: { verziaRiadku: number; zmenene: Date; zmenilId: string | null },
  ocakavana: number | undefined,
  co: string,
): Promise<void> {
  if (ocakavana === undefined || riadok.verziaRiadku === ocakavana) return
  const mena = await menaPouzivatelov(tx, [riadok.zmenilId])
  // bez autora zmenil záznam systém (naplnenie Správy, import, migrácia), nie „niekto iný“
  const kto = riadok.zmenilId ? (mena.get(riadok.zmenilId) ?? 'niekto iný') : KTO_SYSTEM
  throw new ChybaDat('konflikt', `${co} medzitým zmenil ${kto} (${formatujCas(riadok.zmenene.toISOString())}). Načítajte ho znova.`, {
    konflikt: 'subezna',
  })
}

/** Rovnaké hodnoty polí (čísla „0.2“ = „0.2000“, objekty podľa JSON so zoradenými kľúčmi). */
export function rovnakeHodnoty(a: unknown, b: unknown, ciselne = false): boolean {
  if (ciselne && typeof a === 'string' && typeof b === 'string') return d(a).eq(d(b))
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') return kanonickyJson(a) === kanonickyJson(b)
  return a === b
}

function kanonickyJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(kanonickyJson).join(',')}]`
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${kanonickyJson(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(x)
}

/** Číslo z DB v kanonickom tvare alebo null. */
export function kanon(x: string | null): Cislo | null {
  return x === null ? null : kanonicke(x)
}

/** Predvolená prirážka každého modulu: Správa → Konfigurátory, inak Nastavenia (2 dotazy). */
export async function prirazkyModulov(tx: DbAleboTransakcia): Promise<{ globalna: Cislo; moduly: Map<string, Cislo> }> {
  const [n] = await tx.select({ p: nastavenia.predvolenaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  const globalna = kanonicke(n?.p ?? '0.2')
  const vlastne = new Map(
    (await tx.select({ kod: nastavenieModulu.modulKod, p: nastavenieModulu.predvolenaPrirazka }).from(nastavenieModulu)).flatMap((r) =>
      r.p === null ? [] : [[r.kod, kanonicke(r.p)] as const],
    ),
  )
  return { globalna, moduly: new Map(MODULY.map((m) => [m.kod, vlastne.get(m.kod) ?? globalna])) }
}

/** Index modulu podľa lib/moduly (neznámy / všeobecný na koniec) – triedenie cenníka. */
export function indexModulu(kod: string | null): number {
  const i = MODULY.findIndex((m) => m.kod === kod)
  return i < 0 ? MODULY.length : i
}
