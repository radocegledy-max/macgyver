/**
 * Snímka hlavičky a textov ponuky (migrácia 0009): pri odoslaní verzie sa do `verzia_rozpoctu.snimka_ponuky` uloží
 * všetko, čo PDF a náhľad pre klienta berú mimo položiek – údaje firmy, názov zákazky, meno a adresa klienta,
 * platnosť a texty ponuky – a logo firmy do `logo_ponuky` (podľa obsahu, rovnaké logo iba raz). Uzamknutá verzia sa
 * potom kreslí zo snímky, takže zmena údajov firmy, textov, loga alebo klienta už vydanú ponuku nezmení.
 *
 * Bez kontroly oprávnení (robia ju volajúci), v transakcii volajúceho. Do snímky ide iba to, čo klient v ponuke
 * aj tak vidí – nákup, prirážky, dodávateľ ani interné poznámky typ `SnimkaPonukyJson` nemá.
 */
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { logoPonuky, nastavenia, zakazka, zakazkaKlient, type SnimkaPonukyJson } from '@/lib/db/schema'

/** Predvolená platnosť ponuky v dňoch (rovnaká ako stĺpec `nastavenia.ponuka_platnost_dni`). */
const PLATNOST_DNI = 30

/** Údaje ponuky z Nastavení (riadok `id = 1`); chýbajúci riadok = prázdne údaje a predvolená platnosť. */
export type NastaveniaPonukyDb = {
  firma: SnimkaPonukyJson['firma']
  logo: { typ: string; data: Buffer } | null
  texty: SnimkaPonukyJson['texty']
  platnostDni: number
}

export async function nastaveniaPonukyDb(tx: DbAleboTransakcia): Promise<NastaveniaPonukyDb> {
  const [n] = await tx
    .select({
      nazov: nastavenia.firmaNazov,
      adresa: nastavenia.firmaAdresa,
      ico: nastavenia.firmaIco,
      dic: nastavenia.firmaDic,
      icDph: nastavenia.firmaIcDph,
      logo: nastavenia.firmaLogo,
      logoTyp: nastavenia.firmaLogoTyp,
      uvod: nastavenia.ponukaUvod,
      zaver: nastavenia.ponukaZaver,
      platnostDni: nastavenia.ponukaPlatnostDni,
    })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  return {
    firma: { nazov: n?.nazov ?? '', adresa: n?.adresa ?? '', ico: n?.ico ?? '', dic: n?.dic ?? '', icDph: n?.icDph ?? '' },
    logo: n?.logo && n.logoTyp ? { typ: n.logoTyp, data: Buffer.from(n.logo) } : null,
    texty: { uvod: n?.uvod ?? '', zaver: n?.zaver ?? '' },
    platnostDni: n?.platnostDni ?? PLATNOST_DNI,
  }
}

/** Id loga podľa obsahu: SHA-256 typu a dát (hex). */
export function idLoga(typ: string, data: Uint8Array): string {
  return createHash('sha256').update(typ).update('\0').update(data).digest('hex')
}

/**
 * Snímka ponuky pre odosielanú verziu zákazky (volá ju odoslanie v tej istej transakcii, kde verziu uzamkne): aktuálne
 * Nastavenia, názov zákazky a meno a adresa klienta. Logo uloží do `logo_ponuky` (ak tam ešte nie je) a vráti jeho id.
 */
export async function vytvorSnimkuPonukyDb(tx: DbAleboTransakcia, zakazkaId: string): Promise<{ snimka: SnimkaPonukyJson; logoId: string | null }> {
  const n = await nastaveniaPonukyDb(tx)
  const [z] = await tx
    .select({ nazov: zakazka.nazov, klient: zakazkaKlient.meno, adresa: zakazkaKlient.adresa })
    .from(zakazka)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
    .where(eq(zakazka.id, zakazkaId))
  let logoId: string | null = null
  if (n.logo) {
    logoId = idLoga(n.logo.typ, n.logo.data)
    await tx.insert(logoPonuky).values({ id: logoId, typ: n.logo.typ, data: n.logo.data }).onConflictDoNothing({ target: logoPonuky.id })
  }
  return {
    snimka: {
      format: 1,
      firma: n.firma,
      zakazka: z?.nazov ?? '',
      klient: z?.klient ?? '',
      adresa: z?.adresa ?? '',
      platnostDni: n.platnostDni,
      texty: n.texty,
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
  const texty = (s.texty && typeof s.texty === 'object' ? s.texty : {}) as Record<string, unknown>
  const platnost = typeof s.platnostDni === 'number' && Number.isInteger(s.platnostDni) && s.platnostDni > 0 ? s.platnostDni : PLATNOST_DNI
  return {
    format: 1,
    firma: { nazov: text(firma.nazov), adresa: text(firma.adresa), ico: text(firma.ico), dic: text(firma.dic), icDph: text(firma.icDph) },
    zakazka: text(s.zakazka),
    klient: text(s.klient),
    adresa: text(s.adresa),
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
