/**
 * AI návrhy v databáze (`ai_navrh`, iba server): uloženie (čaká), zamietnutie, čakajúce návrhy verzie.
 * Prijatie robí dátová vrstva pri uložení dávky so zdrojom `ai` a `navrhId` (lib/data/jadro/ukladanie.ts) – v tej
 * istej transakcii ako zmenu, s kontrolou, že dávka nesie presne operácie návrhu.
 *
 * Operácie sa pred uložením overia `operacieSchema` (Zod). Opakované vyžiadanie rovnakého návrhu (rovnaká verzia,
 * typ, modul a operácie, alebo rovnaké pravidlo súvislostí) vráti existujúci čakajúci návrh – tabuľka sa nezahltí.
 *
 * Zamietnutý návrh ceny ostane v tabuľke (`zamietnuty`) a `zamietnuteCenyDb` z neho vráti dvojice položka + zdroj
 * ceny, ktoré párovanie cien znova neponúkne (`klucZdrojaCeny`).
 */
import { and, desc, eq } from 'drizzle-orm'

import type { DbAleboTransakcia } from '@/lib/db/klient'
import { aiNavrh, modul } from '@/lib/db/schema'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { operacieSchema, rozdielDavky } from '@/lib/operacie'

import { kontrolaGenerovanych } from './generovane'
import type { NovyNavrh } from './prikaz'
import { normalizuj, normalizujMj } from './text'
import type { NavrhAi, TypNavrhu, ZdrojNavrhu } from './typy'

export type VstupNavrhu = {
  verziaId: string | null
  modulKod: string | null
  navrh: NovyNavrh
  ktoId: string | null
  /** ďalší obsah pre UI (plán sprievodcu, kontrola súvislostí) */
  obsah?: Record<string, unknown>
  /** kľúč na zlúčenie opakovaných návrhov (napr. pravidlo súvislostí); predvolene operácie */
  kluc?: string
  /** stav, nad ktorým návrh vznikol (pri znovupoužití návrhu s iným id položky sa rozdiel prepočíta) */
  rozpocet?: Rozpocet
}

/** Kanonický JSON (kľúče zoradené) – porovnanie operácií nezávisle od poradia kľúčov v jsonb. */
export function kanonickyJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(kanonickyJson).join(',')}]`
  if (x && typeof x === 'object') {
    return `{${Object.keys(x)
      .sort()
      .filter((k) => (x as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${kanonickyJson((x as Record<string, unknown>)[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(x)
}

async function idModulu(db: DbAleboTransakcia, verziaId: string | null, kod: string | null): Promise<string | null> {
  if (!verziaId || !kod) return null
  const [m] = await db.select({ id: modul.id }).from(modul).where(and(eq(modul.verziaId, verziaId), eq(modul.kod, kod)))
  return m?.id ?? null
}

/** Uloží návrh (stav „čaká“) a vráti ho s id; zhodný čakajúci návrh sa použije znova. */
export async function ulozNavrh(db: DbAleboTransakcia, v: VstupNavrhu): Promise<NavrhAi> {
  const overene = operacieSchema.parse(v.navrh.operacie) as Operacia[]
  const modulId = await idModulu(db, v.verziaId, v.modulKod)
  const kluc = v.kluc ?? kanonickyJson(overene)
  if (v.verziaId) {
    const cakajuce = await db
      .select()
      .from(aiNavrh)
      .where(and(eq(aiNavrh.verziaId, v.verziaId), eq(aiNavrh.typ, v.navrh.typ), eq(aiNavrh.stav, 'caka')))
      .orderBy(desc(aiNavrh.vytvorene))
      .limit(200)
    const zhodny = cakajuce.find(
      (n) => n.modulId === modulId && (v.kluc ? (n.obsah as { kluc?: string }).kluc === kluc : kanonickyJson(n.operacie) === kluc),
    )
    if (zhodny) {
      const operacie = zhodny.operacie as Operacia[]
      if (kanonickyJson(operacie) === kanonickyJson(overene)) return { ...v.navrh, id: zhodny.id, operacie }
      // zhodný kľúč (pravidlo), iné id novej položky: platia uložené operácie, ak sa ešte dajú použiť
      const r = v.rozpocet ? rozdielDavky(v.rozpocet, operacie) : null
      if (r?.ok) return { ...v.navrh, id: zhodny.id, operacie, rozdiel: r.rozdiel }
    }
  }
  const [r] = await db
    .insert(aiNavrh)
    .values({
      verziaId: v.verziaId,
      modulId,
      typ: v.navrh.typ,
      nazov: v.navrh.nazov,
      operacie: overene,
      vysvetlenie: v.navrh.vysvetlenie,
      zdroje: v.navrh.zdroje,
      obsah: { ...v.obsah, kluc, povod: v.navrh.povod, modul: v.navrh.modul },
      vytvorilId: v.ktoId,
    })
    .returning({ id: aiNavrh.id })
  return { ...v.navrh, id: (r as { id: string }).id, operacie: overene }
}

/** Zamietne čakajúci návrh. Vráti false, ak návrh neexistuje alebo už nečaká. */
export async function zamietniNavrhDb(db: DbAleboTransakcia, navrhId: string, ktoId: string): Promise<boolean> {
  const r = await db
    .update(aiNavrh)
    .set({ stav: 'zamietnuty', rozhodolId: ktoId, rozhodnute: new Date() })
    .where(and(eq(aiNavrh.id, navrhId), eq(aiNavrh.stav, 'caka')))
    .returning({ id: aiNavrh.id })
  return r.length > 0
}

/**
 * Kľúč dvojice položka + zdroj ceny. Katalóg = konkrétna cena v histórii cien (nová cena v katalógu má nové id → iný
 * zdroj), história zákaziek = predmet, MJ a priemerná cena (iný priemer → iný zdroj). Iný zdroj (odhad, engine) → null.
 */
export function klucZdrojaCeny(polozkaId: string, z: ZdrojNavrhu): string | null {
  if (z.typ === 'katalog') return `${polozkaId}|katalog|${z.katalogCenaId}`
  if (z.typ === 'historia') return `${polozkaId}|historia|${normalizuj(z.predmet)}|${normalizujMj(z.mj)}|${z.nakupMj}`
  return null
}

/**
 * Dvojice položka + zdroj zo zamietnutých návrhov ceny verzie (návrh ceny = `polozka.uprav` s nákupom). Párovanie
 * cien (`navrhyCien`) ich znova neponúkne – ani po obnovení stránky.
 */
export async function zamietnuteCenyDb(db: DbAleboTransakcia, verziaId: string): Promise<Set<string>> {
  const riadky = await db
    .select({ operacie: aiNavrh.operacie, zdroje: aiNavrh.zdroje })
    .from(aiNavrh)
    .where(and(eq(aiNavrh.verziaId, verziaId), eq(aiNavrh.typ, 'cena'), eq(aiNavrh.stav, 'zamietnuty')))
  const out = new Set<string>()
  for (const r of riadky) {
    const polozky = (r.operacie as Operacia[]).flatMap((o) => (o.typ === 'polozka.uprav' && o.zmeny.nakupMj !== undefined ? [o.id] : []))
    for (const id of polozky) {
      for (const z of r.zdroje as ZdrojNavrhu[]) {
        const k = klucZdrojaCeny(id, z)
        if (k) out.add(k)
      }
    }
  }
  return out
}

/**
 * Čakajúce návrhy verzie (voliteľne modulu) s rozdielom voči aktuálnemu stavu; neaplikovateľné sa vynechajú, rovnako
 * návrhy, ktoré by menili generovaný riadok dynamického konfigurátora (strážca by ich pri prijatí odmietol).
 */
export async function cakajuceNavrhyDb(db: DbAleboTransakcia, verziaId: string, rozpocet: Rozpocet, modulKod?: string): Promise<NavrhAi[]> {
  const riadky = await db
    .select({ n: aiNavrh, kod: modul.kod })
    .from(aiNavrh)
    .leftJoin(modul, eq(modul.id, aiNavrh.modulId))
    .where(and(eq(aiNavrh.verziaId, verziaId), eq(aiNavrh.stav, 'caka')))
    .orderBy(desc(aiNavrh.vytvorene))
    .limit(100)
  const out: NavrhAi[] = []
  for (const { n, kod } of riadky) {
    if (modulKod && kod !== modulKod) continue
    const operacie = n.operacie as Operacia[]
    if (kontrolaGenerovanych(rozpocet, operacie) !== null) continue
    const r = rozdielDavky(rozpocet, operacie)
    if (!r.ok) continue
    const obsah = n.obsah as { povod?: 'engine' | 'ai'; modul?: string | null }
    out.push({
      id: n.id,
      typ: n.typ as TypNavrhu,
      nazov: n.nazov,
      modul: kod ?? obsah.modul ?? null,
      operacie,
      rozdiel: r.rozdiel,
      vysvetlenie: n.vysvetlenie,
      zdroje: n.zdroje as ZdrojNavrhu[],
      povod: obsah.povod ?? 'ai',
    })
  }
  return out
}
