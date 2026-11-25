/**
 * Snímka hlavičky a textov ponuky (migrácia 0009, firma zákazky od kola k9): pri odoslaní verzie sa do
 * `verzia_rozpoctu.snimka_ponuky` uloží všetko, čo PDF a náhľad pre klienta berú mimo položiek – údaje firmy zákazky
 * (`zakazka.firma_id`), či je platiteľ DPH (kolo k10), názov zákazky, meno, adresa a IČO / DIČ / IČ DPH klienta,
 * platnosť a texty ponuky firmy – a logo
 * firmy do `logo_ponuky` (podľa obsahu, rovnaké logo iba raz). Uzamknutá verzia sa potom kreslí zo snímky, takže zmena
 * firmy zákazky, údajov firmy, textov, loga alebo klienta už vydanú ponuku nezmení.
 *
 * Bez kontroly oprávnení (robia ju volajúci), v transakcii volajúceho. Do snímky ide iba to, čo klient v ponuke
 * aj tak vidí – nákup, prirážky, dodávateľ ani interné poznámky typ `SnimkaPonukyJson` nemá.
 */
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { firma, logoPonuky, zakazka, zakazkaKlient, type SnimkaPonukyJson } from '@/lib/db/schema'

/** Predvolená platnosť ponuky v dňoch (rovnaká ako stĺpec `firma.ponuka_platnost_dni`). */
const PLATNOST_DNI = 30

/** Údaje firmy do ponuky (hlavička, logo, texty, platnosť, platiteľ DPH) – firma zákazky (kolo k9: tabuľka `firma`). */
export type FirmaPonukyDb = {
  id: string
  firma: SnimkaPonukyJson['firma']
  logo: { typ: string; data: Buffer } | null
  texty: SnimkaPonukyJson['texty']
  platnostDni: number
  /** firma je platiteľ DPH (kolo k10) */
  platitelDph: boolean
}

/** Firma do ponuky; chýbajúca firma (nemôže nastať – FK) = výnimka. */
export async function firmaPonukyDb(tx: DbAleboTransakcia, firmaId: string): Promise<FirmaPonukyDb> {
  const [r] = await tx.select().from(firma).where(eq(firma.id, firmaId))
  if (!r) throw new Error('Firma zákazky neexistuje.')
  return {
    id: r.id,
    firma: { nazov: r.nazov, adresa: r.adresa, ico: r.ico, dic: r.dic, icDph: r.icDph },
    logo: r.logo && r.logoTyp ? { typ: r.logoTyp, data: Buffer.from(r.logo) } : null,
    texty: { uvod: r.ponukaUvod, zaver: r.ponukaZaver },
    platnostDni: r.ponukaPlatnostDni ?? PLATNOST_DNI,
    platitelDph: r.platitelDph,
  }
}

/**
 * Je firma verzie platiteľ DPH (kolo k10)? Odoslaná verzia podľa snímky z času odoslania (snímka bez údaja alebo
 * verzia bez snímky = platiteľ – pred kolom k10 boli platiteľmi všetky firmy), rozpracovaná podľa aktuálnej firmy
 * zákazky (`platitelFirmy`).
 */
export function platitelDphVerzie(verzia: { uzamknutaKedy: Date | string | null; snimkaPonuky: unknown }, platitelFirmy: boolean): boolean {
  if (!verzia.uzamknutaKedy) return platitelFirmy
  return snimkaZJson(verzia.snimkaPonuky)?.platitelDph ?? true
}

/** Platiteľ DPH podľa firmy (chýbajúca firma – nemôže nastať, FK – = platiteľ). */
export async function platitelDphFirmyDb(tx: DbAleboTransakcia, firmaId: string): Promise<boolean> {
  const [r] = await tx.select({ p: firma.platitelDph }).from(firma).where(eq(firma.id, firmaId))
  return r?.p ?? true
}

/** Id loga podľa obsahu: SHA-256 typu a dát (hex). */
export function idLoga(typ: string, data: Uint8Array): string {
  return createHash('sha256').update(typ).update('\0').update(data).digest('hex')
}

/**
 * Snímka ponuky pre odosielanú verziu zákazky (volá ju odoslanie v tej istej transakcii, kde verziu uzamkne): firma
 * zákazky, názov zákazky a klient (meno, adresa, IČO, DIČ, IČ DPH). Logo uloží do `logo_ponuky` (ak tam ešte nie je)
 * a vráti jeho id.
 */
export async function vytvorSnimkuPonukyDb(tx: DbAleboTransakcia, zakazkaId: string): Promise<{ snimka: SnimkaPonukyJson; logoId: string | null }> {
  const [z] = await tx
    .select({
      nazov: zakazka.nazov,
      firmaId: zakazka.firmaId,
      klient: zakazkaKlient.meno,
      adresa: zakazkaKlient.adresa,
      ico: zakazkaKlient.ico,
      dic: zakazkaKlient.dic,
      icDph: zakazkaKlient.icDph,
    })
    .from(zakazka)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
    .where(eq(zakazka.id, zakazkaId))
  if (!z) throw new Error('Zákazka na snímku ponuky neexistuje.')
  const f = await firmaPonukyDb(tx, z.firmaId)
  let logoId: string | null = null
  if (f.logo) {
    logoId = idLoga(f.logo.typ, f.logo.data)
    await tx.insert(logoPonuky).values({ id: logoId, typ: f.logo.typ, data: f.logo.data }).onConflictDoNothing({ target: logoPonuky.id })
  }
  return {
    snimka: {
      format: 1,
      firma: f.firma,
      zakazka: z.nazov,
      klient: z.klient ?? '',
      adresa: z.adresa ?? '',
      odberatel: { ico: z.ico ?? '', dic: z.dic ?? '', icDph: z.icDph ?? '' },
      platitelDph: f.platitelDph,
      platnostDni: f.platnostDni,
      texty: f.texty,
    },
    logoId,
  }
}

const text = (x: unknown): string => (typeof x === 'string' ? x : '')

/**
 * Snímka z jsonb verzie; null = verzia snímku nemá (rozpracovaná, odoslaná pred migráciou 0009) alebo má neznámy
 * formát – vtedy sa ponuka kreslí z aktuálnych údajov. Kopírujú sa iba známe polia.
 */
export function snimkaZJson(x: unknown): SnimkaPonukyJson | null {
  if (!x || typeof x !== 'object') return null
  const s = x as Record<string, unknown>
  if (s.format !== 1) return null
  const firma = (s.firma && typeof s.firma === 'object' ? s.firma : {}) as Record<string, unknown>
  const odberatel = (s.odberatel && typeof s.odberatel === 'object' ? s.odberatel : {}) as Record<string, unknown>
  const texty = (s.texty && typeof s.texty === 'object' ? s.texty : {}) as Record<string, unknown>
  const platnost = typeof s.platnostDni === 'number' && Number.isInteger(s.platnostDni) && s.platnostDni > 0 ? s.platnostDni : PLATNOST_DNI
  return {
    format: 1,
    firma: { nazov: text(firma.nazov), adresa: text(firma.adresa), ico: text(firma.ico), dic: text(firma.dic), icDph: text(firma.icDph) },
    zakazka: text(s.zakazka),
    klient: text(s.klient),
    adresa: text(s.adresa),
    odberatel: { ico: text(odberatel.ico), dic: text(odberatel.dic), icDph: text(odberatel.icDph) },
    // snímka pred kolom k10 údaj nemá = platiteľ (iba výslovné false je neplatiteľ)
    platitelDph: s.platitelDph !== false,
    platnostDni: platnost,
    texty: { uvod: text(texty.uvod), zaver: text(texty.zaver) },
  }
}

/** Logo odoslanej ponuky ako base64 (do PDF a náhľadu); null = id chýba alebo logo nie je. */
export async function logoPonukyDb(tx: DbAleboTransakcia, id: string | null): Promise<{ typ: string; base64: string } | null> {
  if (!id) return null
  const [l] = await tx.select({ typ: logoPonuky.typ, data: logoPonuky.data }).from(logoPonuky).where(eq(logoPonuky.id, id))
  return l ? { typ: l.typ, base64: Buffer.from(l.data).toString('base64') } : null
}
