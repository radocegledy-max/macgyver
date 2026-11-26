import { and, eq, inArray, sql } from 'drizzle-orm'
import { katalogCena, katalogPolozka } from '../../lib/db/schema/index.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { Polozka } from '../../lib/kalkulacia/index.ts'
import type { Vyskyt } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { vyplnZvycajne } from '../../lib/konfigurator/dynamicky/akcie.ts'
import { sDatabazou } from './k4-sprava.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './k7.ts'
import { rozpocetZakazkyK7 } from './k7-sprava.ts'

/**
 * Príprava E2E balíka Správa – konfigurátor 04 Elektroinštalácia (kolo k15, docs/KONFIGURATOR-ELEKTROINSTALACIA.md
 * §6 a §10.1 bod 11): zákazka so 7 miestnosťami šablóny po seede 04 (Chodba so značkou chodba) a zapnutým 04, ktorá
 * pripne aktívnu revíziu; „Vyplniť zvyčajné počty“ a rýchly štart jadrom (obrazovka zákazky je iný balík); riadky
 * a suma 04 z rozpočtu; záloha a obnova vlastnej prirážky a cien položiek cenníka 04, ktoré test mení.
 *
 * ```ts
 * const zaloha = await zalohaDefinicie(KOD_04)
 * const cennik = await zalohaCennika04(['Kryt zásuvky s clonkami', 'hrebeň prepojovací 1F'])
 * const id = await zakazkaS04(`${PREDPONA} nová`)          // 04 zapnutý, prázdne voľby aktívnej revízie
 * await vyplnZvycajnePocty(id)                             // „Vyplniť zvyčajné počty“ v kroku Miestnosti
 * … úpravy v Správe …
 * await upracK7(PREDPONA)
 * await obnovCennik04(cennik)
 * await obnovDefiniciu(zaloha)
 * ```
 */

export const KOD_04 = 'elektroinstalacia'

/** 7 miestností šablóny po seede 04: ako ukážka, Chodba so značkou `chodba` (zlatá sada 04 – §3.6). */
export const MIESTNOSTI_04: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Chodba' && !m.znacky.includes('chodba') ? { ...m, znacky: [...m.znacky, 'chodba'] } : m))

/** Zákazka so 7 miestnosťami (m1 Obývačka, m2 Kuchyňa … m7 Chodba) a prázdnymi voľbami 04 (pripne aktívnu revíziu). */
export async function zakazkaS04(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_04, [KOD_04])
  await nastavVolbyModulu(id, KOD_04, (konfig) => konfig)
  return id
}

/** „Vyplniť zvyčajné počty“ v kroku Miestnosti (jadro `vyplnZvycajne` – to isté volá tlačidlo v zákazke). */
export async function vyplnZvycajnePocty(zakazkaId: string): Promise<void> {
  await nastavVolbyModulu(zakazkaId, KOD_04, (konfig, k) => vyplnZvycajne({ definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }, konfig, 'miestnosti').konfig)
}

/** Zapne dlaždicu áno / nie (Nový rozvádzač) – jeden výskyt bez miestností. */
export async function zapniDlazdicu04(zakazkaId: string, dlazdica: string): Promise<void> {
  await nastavVolbyModulu(zakazkaId, KOD_04, (konfig, k) => {
    const v: Vyskyt = { id: k.noveId(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }
    return { ...konfig, dlazdice: { ...konfig.dlazdice, [dlazdica]: { zapnuta: true, vyskyty: [v] } } }
  })
}

/** Stav 04 v poslednej verzii zákazky: kusy veci po miestnostiach, riadky (predmet → množstvo, predaj) a suma. */
export async function stav04(zakazkaId: string): Promise<{ kusy: (vec: string, kod: string) => string | undefined; riadok: (predmet: string) => Polozka | undefined; suma: string; snimka: (katalog: string) => string | undefined }> {
  const r = await rozpocetZakazkyK7(zakazkaId)
  const m = r.moduly.find((x) => x.kod === KOD_04)
  return {
    kusy: (vec, kod) => m?.konfig?.dlazdice[vec]?.vyskyty[0]?.rozmiestnenie?.miestnosti[kod],
    riadok: (predmet) => m?.polozky.find((p) => p.konfigKluc !== null && p.predmet === predmet),
    suma: vypocitajZakazku(r).moduly[KOD_04]?.predaj.zaokruhlene ?? '0.00',
    snimka: (katalog) => m?.konfig?.ceny[katalog]?.predaj,
  }
}

/** Záloha položiek cenníka 04 (vlastná prirážka a čas zálohy – nové ceny po ňom sa pri obnove zmažú). */
export type ZalohaCennika04 = { od: string; polozky: { id: string; nazov: string; vlastna: string | null }[] }

export async function zalohaCennika04(nazvy: readonly string[]): Promise<ZalohaCennika04> {
  return sDatabazou(async (db) => {
    const polozky = await db
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, vlastna: katalogPolozka.vlastnaPrirazka })
      .from(katalogPolozka)
      .where(and(eq(katalogPolozka.modulKod, KOD_04), inArray(katalogPolozka.nazov, [...nazvy])))
    const [cas] = (await db.execute<{ t: string }>(sql`select clock_timestamp()::text as t`)).rows
    return { od: cas!.t, polozky }
  })
}

/** Vráti vlastnú prirážku a zmaže ceny, ktoré test položkám pridal. */
export async function obnovCennik04(z: ZalohaCennika04): Promise<void> {
  await sDatabazou(async (db) => {
    for (const p of z.polozky) {
      await db.update(katalogPolozka).set({ vlastnaPrirazka: p.vlastna }).where(eq(katalogPolozka.id, p.id))
      await db.delete(katalogCena).where(and(eq(katalogCena.katalogPolozkaId, p.id), sql`${katalogCena.vytvorene} > ${z.od}::timestamptz`))
    }
  })
}

/** Id položky cenníka 04 zo zálohy podľa názvu. */
export function idZoZalohy(z: ZalohaCennika04, nazov: string): string {
  const p = z.polozky.find((x) => x.nazov === nazov)
  if (!p) throw new Error(`Položka „${nazov}“ v zálohe nie je.`)
  return p.id
}

/** Vlastná prirážka položky cenníka (podiel ako text z DB; null = podľa konfigurátora). */
export async function vlastnaPrirazka(id: string): Promise<string | null> {
  return sDatabazou(async (db) => (await db.select({ v: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, id)))[0]?.v ?? null)
}
