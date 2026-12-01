'use server'

/**
 * Zákazky: prehľad, založenie (prázdna, zo vzoru, z Excelu), úprava údajov a klienta, archivácia, aktivovanie.
 *
 * Server actions – volajú ich obrazovky (formuláre, klient) aj serverový kód. Každá funkcia sama overí
 * prihlásenie (`vyzadujPouzivatela`) a pri zápise právo upravovať (rola Admin / Rozpočtár); vstup overí Zod.
 * Zápis vráti `Odpoved` (`ok` alebo `{ ok: false, dovod, sprava }` so slovenskou hláškou), nikdy vnútorné detaily.
 */
import { and, desc, eq, ne, sql } from 'drizzle-orm'
import { z } from '@/lib/zod'
import { pouzivatelAleboNic } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { stavZakazky, zakazka, zakazkaKlient } from '@/lib/db/schema'
import { chybaUlozenia, type PrehladHarku, type ProblemImportu } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B } from '@/lib/subory'
import { overVolbu } from './jadro/aktivna'
import { minimalnaPrirazkaDb } from './jadro/nastavenia'
import { platitelDphVerzie } from './jadro/snimka-ponuky'
import { jeUuid, rozpocetZRiadkov } from './jadro/prevod'
import { nacitajRiadkyVerzii } from './jadro/riadky'
import {
  aktivneZakazky,
  archivujZakazkuDb,
  upravZakazkuDb,
  zalozPrazdnuZakazkuDb,
  zalozZakazkuZImportuDb,
  zalozZakazkuZoVzoruDb,
} from './jadro/zakazky'
import { importujSubor, klientSchema, novaZakazkaSchema, prvaChyba, sumyZVysledku, type VstupNovejZakazky } from './import'
import { nastavAktivnu, pouzivatelAkcie, zapis } from './spolocne'
import { firmyNaVyberDb } from './sprava/firmy'
import { chyba, jeVynimkaNext, odpovedZChyby, type Odpoved } from './odpovede'
import type { PrehladZakazky, SumyZakazky } from './typy'
import { zoznamKlientov, type KlientZakazky } from './klienti'
import { ARCHIVACIA_VZORU, jeVzorFirmy, VZOR_ZAKAZKA_ID } from './vzor'

const zmenyZakazkySchema = z.strictObject({
  nazov: z.string().trim().min(1, { error: 'Zadajte názov zákazky.' }).max(200, { error: 'Názov je príliš dlhý.' }).optional(),
  stav: z.enum(stavZakazky.enumValues).optional(),
  aiPovolene: z.boolean().optional(),
  firmaId: z.uuid({ error: 'Vybraná firma neexistuje.' }).optional(),
  klient: klientSchema.optional(),
})


// ---------------------------------------------------------------------------------------------------------------
// Prehľad zákaziek
// ---------------------------------------------------------------------------------------------------------------

/**
 * Prehľad zákaziek (R34): nearchivované zákazky, najnovšie zmenené prvé, s klientom, stavom, poslednou verziou,
 * súčtami z enginu a poslednou zmenou (kedy, kto). Načíta sa 8 dotazmi bez ohľadu na počet zákaziek.
 * `{ archivovane: true }` = iba archivované zákazky (obnovenie v Prehľade zákaziek).
 */
export async function zoznamZakaziek({ archivovane = false }: { archivovane?: boolean } = {}): Promise<PrehladZakazky[]> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return []
  return db().transaction(
    async (tx) => {
      const zakazky = await aktivneZakazky(tx, { archivovane })
      const firmy = await firmyNaVyberDb(tx)
      const nazvyFiriem = new Map(firmy.map((f) => [f.id, f.nazov]))
      const platitelia = new Map(firmy.map((f) => [f.id, f.platitelDph]))
      const ids = zakazky.flatMap((z) => (z.verzia ? [z.verzia.id] : []))
      const riadky = await nacitajRiadkyVerzii(tx, ids)
      // odznak „N z M bez upozornení“ rátá aj „prirážku pod minimom“ z Nastavení (ako rozcestník)
      const minimalnaPrirazka = await minimalnaPrirazkaDb(tx)
      return zakazky.map(({ zakazka, klient, verzia, pocetVerzii, zmena }) => {
        const prazdne = { moduly: [], sekcie: [], polozky: [], vymery: [], miestnosti: [] }
        // platiteľ DPH: rozpracovaná verzia podľa firmy zákazky, odoslaná podľa snímky (kolo k10)
        const platitelDph = verzia ? platitelDphVerzie(verzia, platitelia.get(zakazka.firmaId) ?? true) : true
        const sumy: SumyZakazky | null = verzia
          ? sumyZVysledku(vypocitajZakazku(rozpocetZRiadkov(verzia, riadky.get(verzia.id) ?? prazdne), { minimalnaPrirazka, platitelDph }))
          : null
        return {
          id: zakazka.id,
          cislo: zakazka.cislo,
          nazov: zakazka.nazov,
          stav: zakazka.stav,
          klient: {
            meno: klient?.meno || null,
            adresa: klient?.adresa || null,
            email: klient?.email || null,
            telefon: klient?.telefon || null,
            ico: klient?.ico || null,
            dic: klient?.dic || null,
            icDph: klient?.icDph || null,
            vies: klient?.vies ?? null,
          },
          firma: { id: zakazka.firmaId, nazov: nazvyFiriem.get(zakazka.firmaId) ?? '' },
          verzia: verzia
            ? { id: verzia.id, cislo: verzia.cislo, stav: verzia.stav, uzamknuta: verzia.uzamknutaKedy !== null }
            : null,
          pocetVerzii,
          sumy,
          zmenene: { kedy: zmena.kedy.toISOString(), kto: zmena.ktoMeno },
          archivovana: zakazka.archivovanaKedy?.toISOString() ?? null,
          verziaRiadku: zakazka.verziaRiadku,
          aiPovolene: zakazka.aiPovolene,
        }
      })
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
}

/**
 * Klienti z predošlých zákaziek firmy (kolo k24 a-B6) – našepkávanie v poli Klient: meno, adresa a kontakty, rovnaký
 * klient raz (`zoznamKlientov`), najnovšia zmena prvá; aj archivované zákazky, bez vzoru firmy. Iba čítanie
 * (`zakazka_klient`, bez migrácie); smie každý prihlásený.
 */
export async function klientiZakaziek(): Promise<KlientZakazky[]> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return []
  const riadky = await db()
    .select({
      meno: zakazkaKlient.meno,
      adresa: zakazkaKlient.adresa,
      email: zakazkaKlient.email,
      telefon: zakazkaKlient.telefon,
      ico: zakazkaKlient.ico,
      dic: zakazkaKlient.dic,
      icDph: zakazkaKlient.icDph,
      vies: zakazkaKlient.vies,
    })
    .from(zakazkaKlient)
    .innerJoin(zakazka, eq(zakazka.id, zakazkaKlient.zakazkaId))
    .where(and(ne(zakazka.id, VZOR_ZAKAZKA_ID), sql`btrim(${zakazkaKlient.meno}) <> ''`))
    .orderBy(desc(zakazka.zmenene))
    .limit(2_000)
  return zoznamKlientov(riadky.map((r) => ({ ...r, vies: r.vies ?? null })))
}

// ---------------------------------------------------------------------------------------------------------------
// Aktivovanie
// ---------------------------------------------------------------------------------------------------------------

/**
 * Aktivuje zákazku (a voliteľne konkrétnu verziu) – zapíše cookie aktívnej zákazky. Bez verzie platí vždy
 * posledná verzia. Smie každý prihlásený (aj Len na čítanie). Volá ju `/zakazky/[id]` a prepínač zákaziek.
 */
export async function aktivujZakazku(
  zakazkaId: string,
  verziaId: string | null = null,
): Promise<Odpoved<{ zakazkaId: string; verziaId: string | null }>> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const prihlaseny = await pouzivatelAkcie()
  if ('ok' in prihlaseny) return prihlaseny
  if (!jeUuid(zakazkaId) || (verziaId !== null && !jeUuid(verziaId))) {
    return chyba('neexistuje', 'Zákazka neexistuje alebo je archivovaná.')
  }
  try {
    const volba = await overVolbu(db(), zakazkaId, verziaId)
    if (!volba) return chyba('neexistuje', 'Zákazka neexistuje alebo je archivovaná.')
    await nastavAktivnu(volba.zakazkaId, volba.verziaId)
    return { ok: true, ...volba }
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return odpovedZChyby(e, 'aktivujZakazku')
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Založenie
// ---------------------------------------------------------------------------------------------------------------

export type { VstupNovejZakazky }

/**
 * Založí zákazku a aktivuje ju:
 * - `prazdna`: 18 modulov podľa katalógu modulov (lib/moduly), prirážka a DPH z Nastavení, bez položiek,
 * - `vzor`: hlboká kópia poslednej verzie vzorovej zákazky (seed).
 */
export async function zalozZakazku(
  vstup: VstupNovejZakazky,
  zdroj: 'prazdna' | 'vzor' = 'prazdna',
): Promise<Odpoved<{ zakazkaId: string; verziaId: string }>> {
  return zapis('zalozZakazku', async (ktoId) => {
    const overeny = novaZakazkaSchema.safeParse(vstup)
    if (!overeny.success) return chyba('neplatne', prvaChyba(overeny.error))
    const zalozena = await db().transaction((tx) =>
      zdroj === 'vzor' ? zalozZakazkuZoVzoruDb(tx, overeny.data, ktoId) : zalozPrazdnuZakazkuDb(tx, overeny.data, ktoId),
    )
    await nastavAktivnu(zalozena.zakazkaId, null)
    return { ok: true, zakazkaId: zalozena.zakazkaId, verziaId: zalozena.verziaId }
  })
}

export type NahladImportu = {
  nazovSuboru: string
  prehlad: PrehladHarku[]
  problemy: ProblemImportu[]
  pocetPoloziek: number
  sumy: SumyZakazky
}

async function suborZFormulara(formular: FormData): Promise<{ data: Uint8Array; nazov: string } | string> {
  const subor = formular.get('subor')
  if (!(subor instanceof Blob) || subor.size === 0) return 'Vyberte súbor Excelu (.xlsx).'
  // najviac 10 MB (lib/subory.ts; limit tela server actions je v next.config.ts zvýšený s rezervou)
  if (subor.size > MAX_SUBOR_B) return HLASKA_VELKY_SUBOR
  const nazov = subor instanceof File ? subor.name : 'import.xlsx'
  if (!/\.xlsx$/i.test(nazov)) return 'Súbor musí byť Excel vo formáte .xlsx.'
  return { data: new Uint8Array(await subor.arrayBuffer()), nazov }
}

/**
 * Náhľad importu Excelu pred uložením (formulár s poľom `subor`): prehľad hárkov, problémy importéra a súčty
 * z enginu. Nič neukladá.
 */
export async function nahladImportu(formular: FormData): Promise<Odpoved<NahladImportu>> {
  return zapis('nahladImportu', async () => {
    const subor = await suborZFormulara(formular)
    if (typeof subor === 'string') return chyba('neplatne', subor)
    let vysledok
    try {
      vysledok = await importujSubor(subor.data)
    } catch {
      return chyba('neplatne', 'Súbor sa nepodarilo prečítať ako zošit Excelu.')
    }
    return {
      ok: true,
      nazovSuboru: subor.nazov,
      prehlad: vysledok.prehlad,
      problemy: vysledok.problemy,
      pocetPoloziek: vysledok.rozpocet.moduly.reduce((n, m) => n + m.polozky.length, 0),
      sumy: sumyZVysledku(vypocitajZakazku(vysledok.rozpocet)),
    }
  })
}

/**
 * Založí zákazku z Excelu (formulár: `subor`, `nazov`, voliteľne `klientMeno`, `klientAdresa`, `firmaId` a `klientKontakty`
 * – JSON kontaktov klienta vybraného z predošlých zákaziek, kolo k24 a-B6) a aktivuje ju.
 * Vráti aj problémy importu (rovnaké ako náhľad). Pôvod položiek (hárok, riadok) je v AuditLogu so zdrojom `import`.
 */
export async function zalozZakazkuZExcelu(
  formular: FormData,
): Promise<Odpoved<{ zakazkaId: string; verziaId: string; problemy: ProblemImportu[] }>> {
  return zapis('zalozZakazkuZExcelu', async (ktoId) => {
    const subor = await suborZFormulara(formular)
    if (typeof subor === 'string') return chyba('neplatne', subor)
    const text = (k: string) => {
      const h = formular.get(k)
      return typeof h === 'string' ? h : undefined
    }
    const firmaId = text('firmaId')
    let kontakty: object = {}
    try {
      kontakty = JSON.parse(text('klientKontakty') ?? '{}') as object
    } catch {
      return chyba('neplatne', 'Kontakty klienta nie sú platné.')
    }
    const overeny = novaZakazkaSchema.safeParse({
      nazov: text('nazov') ?? '',
      ...(firmaId ? { firmaId } : {}),
      klient: { ...kontakty, meno: text('klientMeno') ?? '', adresa: text('klientAdresa') ?? '' },
    })
    if (!overeny.success) return chyba('neplatne', prvaChyba(overeny.error))
    let vysledok
    try {
      vysledok = await importujSubor(subor.data)
    } catch {
      return chyba('neplatne', 'Súbor sa nepodarilo prečítať ako zošit Excelu.')
    }
    // číslo, ktoré databáza neuloží bez straty presnosti – veta s hárkom a riadkom namiesto chyby prevodu (kolo k20 A1)
    const neulozitelne = chybaUlozenia(vysledok)
    if (neulozitelne) return chyba('neplatne', neulozitelne)
    const zalozena = await db().transaction((tx) => zalozZakazkuZImportuDb(tx, vysledok, overeny.data, ktoId, subor.nazov))
    await nastavAktivnu(zalozena.zakazkaId, null)
    return { ok: true, zakazkaId: zalozena.zakazkaId, verziaId: zalozena.verziaId, problemy: vysledok.problemy }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Úprava a archivácia
// ---------------------------------------------------------------------------------------------------------------

export type ZmenyZakazkyVstup = z.input<typeof zmenyZakazkySchema>

/**
 * Úprava údajov zákazky (názov, stav, AI, firma, ktorá ponuku vystavuje) a klienta (meno, adresa, e-mail, telefón,
 * poznámka, IČO, DIČ, IČ DPH a výsledok VIES). Vráti aj číslo zákazky – po zmene firmy je z radu novej firmy (kolo k10).
 * `ocakavanaVerzia` = `verziaRiadku` zákazky, ktorú používateľ videl – pri súbežnej zmene `konflikt`.
 * AI pre zákazku (`aiPovolene`) zapína a vypína iba Admin (PROMPT bod 6).
 */
export async function upravZakazku(
  zakazkaId: string,
  zmeny: ZmenyZakazkyVstup,
  ocakavanaVerzia?: number,
): Promise<Odpoved<{ verziaRiadku: number; firmaId: string; cislo: string }>> {
  return zapis('upravZakazku', async (ktoId, pouzivatel) => {
    if (!jeUuid(zakazkaId)) return chyba('neexistuje', 'Zákazka neexistuje.')
    const overeny = zmenyZakazkySchema.safeParse(zmeny)
    if (!overeny.success) return chyba('neplatne', prvaChyba(overeny.error))
    if (overeny.data.aiPovolene !== undefined && pouzivatel.rola !== 'admin') {
      return chyba('pristup', 'AI pre zákazku zapína a vypína iba správca.')
    }
    const { zakazka } = await db().transaction((tx) => upravZakazkuDb(tx, zakazkaId, overeny.data, ktoId, ocakavanaVerzia))
    return { ok: true, verziaRiadku: zakazka.verziaRiadku, firmaId: zakazka.firmaId, cislo: zakazka.cislo }
  })
}

/** Archivuje zákazku (zmizne z prehľadu, dáta ostanú). Vzor firmy iba správca (kolo k24 a-A2). */
export async function archivujZakazku(zakazkaId: string): Promise<Odpoved> {
  return zapis('archivujZakazku', async (ktoId, pouzivatel) => {
    if (!jeUuid(zakazkaId)) return chyba('neexistuje', 'Zákazka neexistuje.')
    if (jeVzorFirmy(zakazkaId) && pouzivatel.rola !== 'admin') return chyba('pristup', ARCHIVACIA_VZORU)
    await db().transaction((tx) => archivujZakazkuDb(tx, zakazkaId, ktoId, true))
    return { ok: true }
  })
}

/** Vráti archivovanú zákazku do prehľadu. Vzor firmy iba správca (kolo k24 a-A2). */
export async function obnovZakazku(zakazkaId: string): Promise<Odpoved> {
  return zapis('obnovZakazku', async (ktoId, pouzivatel) => {
    if (!jeUuid(zakazkaId)) return chyba('neexistuje', 'Zákazka neexistuje.')
    if (jeVzorFirmy(zakazkaId) && pouzivatel.rola !== 'admin') return chyba('pristup', ARCHIVACIA_VZORU)
    await db().transaction((tx) => archivujZakazkuDb(tx, zakazkaId, ktoId, false))
    return { ok: true }
  })
}
