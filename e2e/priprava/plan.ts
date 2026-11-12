import { resolve } from 'node:path'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { citliveUdajeZakazky } from '../../lib/ai/data.ts'
import { nastavTransport } from '../../lib/ai/klient.ts'
import { mockZoSuboru } from '../../lib/ai/mock.ts'
import { navrhyCien } from '../../lib/ai/poradca.ts'
import { nacitajVerziu, type NacitanaVerzia } from '../../lib/data/jadro/riadky.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { archivujZakazkuDb } from '../../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from '../../lib/db/klient.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { nastavenia } from '../../lib/db/schema/nastavenia.ts'
import { verziaRozpoctu } from '../../lib/db/schema/rozpocet.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'
import { vytvorObchod } from '../../lib/store/obchod.ts'

/**
 * Dáta zákaziek, ktoré v E2E vznikli zo sprievodcu (nové id nepoznáme vopred – hľadá sa podľa jedinečného názvu),
 * priamo z testovacej databázy (DATABASE_URL_TEST, nikdy nie ostrá). Každá funkcia si otvorí a zatvorí spojenie.
 */
async function sDatabazou<T>(akcia: (databaza: Databaza) => Promise<T>): Promise<T> {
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

async function poslednaVerzia(databaza: Databaza, zakazkaId: string): Promise<NacitanaVerzia> {
  const [v] = await databaza
    .select({ id: verziaRozpoctu.id })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
    .orderBy(desc(verziaRozpoctu.cislo))
    .limit(1)
  const n = v ? await nacitajVerziu(databaza, v.id) : null
  if (!n) throw new Error(`Zákazka ${zakazkaId} nemá verziu rozpočtu.`)
  return n
}

/** Nearchivovaná zákazka s presne týmto názvom (najnovšia) – null, ak taká nie je. */
export async function zakazkaPodlaNazvu(nazov: string): Promise<{ zakazkaId: string; verziaId: string } | null> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza
      .select({ id: zakazka.id })
      .from(zakazka)
      .where(and(eq(zakazka.nazov, nazov), isNull(zakazka.archivovanaKedy)))
      .orderBy(desc(zakazka.vytvorene))
      .limit(1)
    if (!z) return null
    return { zakazkaId: z.id, verziaId: (await poslednaVerzia(databaza, z.id)).verzia.id }
  })
}

/** Rozpočet poslednej verzie zákazky (na výpočet očakávaných súčtov enginom v teste). */
export async function rozpocetZakazky(zakazkaId: string): Promise<NacitanaVerzia['rozpocet']> {
  return sDatabazou(async (databaza) => (await poslednaVerzia(databaza, zakazkaId)).rozpocet)
}

/** Archivuje všetky nearchivované zákazky s týmto názvom (upratanie po teste). */
export async function archivujZakazkyPodlaNazvu(nazov: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const zakazky = await databaza
      .select({ id: zakazka.id })
      .from(zakazka)
      .where(and(eq(zakazka.nazov, nazov), isNull(zakazka.archivovanaKedy)))
    for (const z of zakazky) await databaza.transaction((tx) => archivujZakazkuDb(tx, z.id, null))
  })
}

/**
 * DOČASNE (do zlúčenia vetvy `asistent`): návrh ceny od AI vrstvy a jeho prijatie tak, ako to urobí UI.
 *
 * V aplikácii zatiaľ nič nepodáva návrhy do obchodu (`obchod.pridajNavrh` volá až panel asistenta), takže duchový
 * riadok v mriežke sa nemá ako ukázať. Tu sa preto zavolá tá istá logika ako server action `navrhyCien(modul,
 * { sAi: true })` (lib/ai/poradca.ts, AI cez nahrané odpovede e2e/ai-mock.json – nikdy skutočné API) nad testovacou
 * databázou a návrh sa prijme cez obchod (`pridajNavrh` → `prijmiNavrh` → dávka so zdrojom „ai“ a `navrhId`), presne
 * ako tlačidlo Prijať v duchovom riadku. Vráti predmet a nákup / MJ prijatej ceny.
 */
export async function prijmiNavrhCenyAi(
  zakazkaId: string,
  modulKod: string,
  predmet: string,
  email: string,
): Promise<{ navrhId: string; predmet: string; nakupMj: string; zdroj: string }> {
  return sDatabazou(async (databaza) => {
    const stav = await poslednaVerzia(databaza, zakazkaId)
    const [kto] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, email))
    if (!kto) throw new Error(`Používateľ ${email} neexistuje.`)
    const [n] = await databaza.select({ m: nastavenia.minimalnaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
    nastavTransport(mockZoSuboru(resolve(process.cwd(), 'e2e/ai-mock.json')))
    try {
      const v = await navrhyCien(
        {
          db: databaza,
          pouzivatelId: kto.id,
          zakazkaId,
          verziaId: stav.verzia.id,
          rozpocet: stav.rozpocet,
          citlive: await citliveUdajeZakazky(databaza, zakazkaId),
          minimalnaPrirazka: n?.m ?? null,
        },
        modulKod,
        { sAi: true },
      )
      const cena = v.navrhy.find((x) => x.predmet === predmet)
      if (!cena?.navrh || cena.nakupMj === null || !cena.zdroj) throw new Error(`AI nenavrhla cenu pre „${predmet}“: ${JSON.stringify(v.navrhy.map((x) => [x.predmet, x.stav]))}`)
      const obchod = vytvorObchod(
        { rozpocet: stav.rozpocet, verziaRozpoctuId: stav.verzia.id, verzie: stav.verzieRiadkov },
        { ulozit: (davka) => ulozDavkuDb(databaza, davka, kto.id) },
      )
      const navrh = cena.navrh
      const pridany = obchod.pridajNavrh({ id: navrh.id, zdroj: 'ai', nazov: navrh.nazov, operacie: navrh.operacie })
      if (!pridany.ok) throw new Error(pridany.chyba)
      const prijaty = obchod.prijmiNavrh(navrh.id)
      if (!prijaty.ok) throw new Error(prijaty.chyba)
      await obchod.cakajNaUlozenie()
      const u = obchod.stav().ukladanie
      if (u.stav !== 'ulozene') throw new Error(`Prijatý návrh sa neuložil: ${u.sprava}`)
      return { navrhId: navrh.id, predmet, nakupMj: cena.nakupMj, zdroj: cena.zdroj.popis }
    } finally {
      nastavTransport(undefined)
    }
  })
}
