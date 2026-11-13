import { eq, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { nastavenia } from '../../lib/db/schema/nastavenia.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'
import { archivujZakazkuDb, odosliVerziuDb, poslednaVerzia, zalozPrazdnuZakazkuDb, zalozZakazkuZoVzoruDb } from '../../lib/data/jadro/zakazky.ts'

/**
 * Priamy prístup E2E testov do testovacej databázy (príprava dát mimo UI). Každá funkcia si otvorí a zatvorí
 * vlastné spojenie.
 */
async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/**
 * Prázdna zákazka (18 zapnutých modulov bez sekcií, bez šablóny zo Správy – stav „modul bez sekcií“) – vráti id
 * zákazky. Novú zákazku so sekciami zo šablóny zakladá UI (`zalozZakazku`).
 */
export async function zalozTestovaciuZakazku(nazov: string): Promise<string> {
  return sDatabazou(async (databaza) => (await databaza.transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov }, null, null))).zakazkaId)
}

/** Archivuje zákazku (zmizne z prehľadu; aktívnou bez cookie ostane vzor). */
export async function archivujTestovaciuZakazku(id: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ id: zakazka.id }).from(zakazka).where(eq(zakazka.id, id))
    if (z) await databaza.transaction((tx) => archivujZakazkuDb(tx, id, null))
  })
}

/** Kópia vzorovej zákazky (verzia 1 s rovnakými dátami, nové id riadkov) – izolované dáta pre test, ktorý ukladá. */
export async function zalozZakazkuZoVzoru(nazov: string): Promise<string> {
  return sDatabazou(async (databaza) => (await databaza.transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, null))).zakazkaId)
}

/**
 * Zmaže testovaciu zákazku aj s verziami, položkami a AI návrhmi (kaskáda) – jej ceny sa tak nedostanú do „histórie
 * zákaziek“, z ktorej asistent navrhuje ceny ďalším testom. Uzamknutú verziu databáza zmazať nedovolí → archivuje sa.
 */
export async function zmazTestovaciuZakazku(id: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    try {
      await databaza.delete(zakazka).where(eq(zakazka.id, id))
    } catch {
      const [z] = await databaza.select({ id: zakazka.id }).from(zakazka).where(eq(zakazka.id, id))
      if (z) await databaza.transaction((tx) => archivujZakazkuDb(tx, id, null))
    }
  })
}

/**
 * Zmaže testovacie zákazky s daným názvom (aj archivované, aj s odoslanými verziami – kaskádu zo zákazky databáza
 * dovolí) a položky cenníka s daným názvom, ktoré test založil („Uložiť do cenníka“). Ceny zákazky sa tak nedostanú
 * do „histórie zákaziek“, z ktorej asistent navrhuje ceny ďalším testom, a opakovaný beh začne s rovnakým cenníkom.
 * Keď zmazanie zákazky zlyhá, archivuje sa (`zmazTestovaciuZakazku`).
 */
export async function zmazTestovacieDataPodlaNazvu(nazovZakazky: string, polozkyCennika: readonly string[] = []): Promise<void> {
  const ids = await sDatabazou(async (databaza) => (await databaza.select({ id: zakazka.id }).from(zakazka).where(eq(zakazka.nazov, nazovZakazky))).map((z) => z.id))
  for (const id of ids) await zmazTestovaciuZakazku(id)
  if (polozkyCennika.length === 0) return
  await sDatabazou(async (databaza) => {
    for (const n of polozkyCennika) await databaza.execute(sql`delete from katalog_polozka where nazov = ${n}`)
  })
}

/** Odstráni z poslednej verzie zákazky položky s daným predmetom (príprava stavu, ktorý UI nevie vytvoriť). */
export async function odstranPolozkuZakazky(zakazkaId: string, predmet: string): Promise<number> {
  return sDatabazou(async (databaza) => {
    const r = await databaza.execute(sql`
      delete from polozka p using modul m, verzia_rozpoctu v
      where p.modul_id = m.id and m.verzia_id = v.id and v.zakazka_id = ${zakazkaId}::uuid and p.predmet = ${predmet}`)
    return r.rowCount ?? 0
  })
}

/** AI pre zákazku zapnutá / vypnutá (Nastavenia zákazky – stav „AI vypnutá“). */
export async function nastavAiZakazky(zakazkaId: string, povolene: boolean): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.update(zakazka).set({ aiPovolene: povolene }).where(eq(zakazka.id, zakazkaId))
  })
}

/** Archivuje všetky nearchivované zákazky, ktorých názov začína `zaciatok` (zákazky založené cez UI v teste). */
export async function archivujZakazkyPodlaNazvu(zaciatok: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const zakazky = await databaza.select({ id: zakazka.id, nazov: zakazka.nazov, archivovana: zakazka.archivovanaKedy }).from(zakazka)
    for (const z of zakazky) {
      if (z.nazov.startsWith(zaciatok) && z.archivovana === null) await databaza.transaction((tx) => archivujZakazkuDb(tx, z.id, null))
    }
  })
}

/** Odošle (uzamkne) poslednú verziu zákazky – Stavba je potom iba na čítanie. */
export async function odosliPoslednuVerziu(zakazkaId: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.transaction(async (tx) => {
      const v = await poslednaVerzia(tx, zakazkaId)
      if (!v) throw new Error('Zákazka nemá verziu.')
      await odosliVerziuDb(tx, v.id, null)
    })
  })
}

/**
 * Údaje firmy, logo (PNG) a texty ponuky priamo v Nastaveniach (zmena, ktorú inak robí Admin v Správe → Firma
 * a ponuka) – test po sebe volá `obnovNastavenia`.
 */
export async function nastavFirmuAPonuku(hodnoty: {
  firmaNazov: string
  firmaAdresa: string
  firmaIco: string
  firmaLogo: Buffer
  ponukaUvod: string
  ponukaZaver: string
  ponukaPlatnostDni: number
}): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza
      .update(nastavenia)
      .set({ ...hodnoty, firmaLogoTyp: 'image/png' })
      .where(eq(nastavenia.id, 1))
  })
}

/**
 * Nastavenia späť na hodnoty z migrácie (údaje firmy prázdne, bez loga, DPH 23 %, prirážka 20 %, bez minima, AI zapnutá,
 * texty ponuky prázdne, platnosť 30 dní).
 */
export async function obnovNastavenia(): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza
      .update(nastavenia)
      .set({
        firmaNazov: '',
        firmaAdresa: '',
        firmaIco: '',
        firmaDic: '',
        firmaIcDph: '',
        firmaLogo: null,
        firmaLogoTyp: null,
        predvolenaSadzbaDph: '0.23',
        predvolenaPrirazka: '0.2',
        minimalnaPrirazka: null,
        aiZapnute: true,
        aiDennyLimitTokenov: 1_000_000,
        aiDennyLimitNakladovUsd: '5',
        staraCenaMesiacov: null,
        ponukaUvod: '',
        ponukaZaver: '',
        ponukaPlatnostDni: 30,
      })
      .where(eq(nastavenia.id, 1))
  })
}

/** AI povolená pre zákazku (vypínač v úprave zákazky). */
export async function aiZakazky(id: string): Promise<boolean | null> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ ai: zakazka.aiPovolene }).from(zakazka).where(eq(zakazka.id, id))
    return z?.ai ?? null
  })
}
