'use server'

/**
 * Verzie rozpočtu zákazky: zoznam, odoslanie (= uzamknutie), nová verzia (hlboká kópia poslednej), aktivovanie
 * a porovnanie dvoch verzií. Každá funkcia overí prihlásenie, zápis aj právo upravovať.
 */
import { pouzivatelAleboNic } from '@/lib/auth/straz'
import { eq } from 'drizzle-orm'
import { after } from 'next/server'
import { db } from '@/lib/db/klient'
import { firma, zakazka } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { cisloPonukyZakazky } from '@/lib/klient/zostav'
import { overVolbu } from './jadro/aktivna'
import { jeUuid, rozpocetZRiadkov } from './jadro/prevod'
import { minimalnaPrirazkaDb } from './jadro/nastavenia'
import { platitelDphFirmyDb, platitelDphVerzie } from './jadro/snimka-ponuky'
import { nacitajRiadkyVerzii, nacitajVerziuVTransakcii, riadkySKlucmi } from './jadro/riadky'
import { novaVerziaDb, odosliVerziuDb, verzieZakazky } from './jadro/zakazky'
import { prepocitajZvyklostiPoOdoslani } from './agent/zvyklosti'
import { sumyZVysledku } from './import'
import { chyba, jeVynimkaNext, odpovedZChyby, type Odpoved } from './odpovede'
import { porovnajRozpocty, type PorovnanieVerzii } from './porovnanie'
import { nastavAktivnu, pouzivatelAkcie, zapis } from './spolocne'
import type { PrehladVerzie } from './typy'

/** Verzie zákazky (najnovšia prvá) so súčtami z enginu, uzamknutím (kto, kedy) a autorom. */
export async function zoznamVerzii(zakazkaId: string): Promise<PrehladVerzie[]> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return []
  if (!jeUuid(zakazkaId)) return []
  return db().transaction(
    async (tx) => {
      const verzie = await verzieZakazky(tx, zakazkaId)
      const riadky = await nacitajRiadkyVerzii(
        tx,
        verzie.map((v) => v.verzia.id),
      )
      // počet modulov s upozornením rátá aj „prirážku pod minimom“ z Nastavení
      const minimalnaPrirazka = await minimalnaPrirazkaDb(tx)
      const [z] = await tx
        .select({ cislo: zakazka.cislo, platitelDph: firma.platitelDph })
        .from(zakazka)
        .innerJoin(firma, eq(firma.id, zakazka.firmaId))
        .where(eq(zakazka.id, zakazkaId))
      return verzie.map(({ verzia: v, vytvorilMeno, uzamkolMeno }) => ({
        id: v.id,
        cislo: v.cislo,
        stav: v.stav,
        uzamknuta: v.uzamknutaKedy ? { kedy: v.uzamknutaKedy.toISOString(), kto: uzamkolMeno } : null,
        vytvorene: { kedy: v.vytvorene.toISOString(), kto: vytvorilMeno },
        zdrojovaVerziaId: v.zdrojovaVerziaId,
        // uložené pri odoslaní, inak odvodené (rozpracovaná verzia, verzia odoslaná pred zavedením čísel)
        cisloPonuky: v.cisloPonuky ?? (z ? cisloPonukyZakazky(z.cislo, v.cislo) : null),
        // platiteľ DPH: odoslaná verzia podľa snímky, rozpracovaná podľa firmy zákazky (kolo k10)
        sumy: sumyZVysledku(
          vypocitajZakazku(rozpocetZRiadkov(v, riadky.get(v.id) as NonNullable<ReturnType<typeof riadky.get>>), {
            minimalnaPrirazka,
            platitelDph: platitelDphVerzie(v, z?.platitelDph ?? true),
          }),
        ),
      }))
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
}

/** Odošle verziu = uzamkne ju (kto, kedy). Ďalšie zmeny sú možné iba v novej verzii. */
export async function odosliVerziu(verziaId: string): Promise<Odpoved<{ uzamknutaKedy: string }>> {
  return zapis('odosliVerziu', async (ktoId) => {
    if (!jeUuid(verziaId)) return chyba('neexistuje', 'Verzia rozpočtu neexistuje.')
    const v = await db().transaction((tx) => odosliVerziuDb(tx, verziaId, ktoId))
    await prepocetPoOdoslani()
    return { ok: true, uzamknutaKedy: (v.uzamknutaKedy as Date).toISOString() }
  })
}

/**
 * Zvyklosti agenta (docs/AGENT.md §5) sa prepočítajú po odoslaní – mimo transakcie odoslania a v požiadavke až po
 * odpovedi (`after`), takže odoslanie nespomalia; chyba rozboru sa iba zaloguje. Mimo požiadavky (testy) hneď.
 */
async function prepocetPoOdoslani(): Promise<void> {
  try {
    after(prepocitajZvyklostiPoOdoslani)
  } catch {
    await prepocitajZvyklostiPoOdoslani()
  }
}

/**
 * Nová verzia zákazky = hlboká kópia poslednej verzie (nové id, zachované väzby a stabilné kľúče položiek).
 * Novú verziu aktivuje (cookie bez pevnej verzie = vždy posledná).
 */
export async function vytvorNovuVerziu(zakazkaId: string): Promise<Odpoved<{ verziaId: string; cislo: number }>> {
  return zapis('vytvorNovuVerziu', async (ktoId) => {
    if (!jeUuid(zakazkaId)) return chyba('neexistuje', 'Zákazka neexistuje.')
    const v = await db().transaction((tx) => novaVerziaDb(tx, zakazkaId, ktoId))
    await nastavAktivnu(zakazkaId, null)
    return { ok: true, verziaId: v.id, cislo: v.cislo }
  })
}

/** Aktivuje konkrétnu verziu zákazky (napr. na prezretie staršej, odoslanej). Smie každý prihlásený. */
export async function aktivujVerziu(verziaId: string): Promise<Odpoved<{ zakazkaId: string; verziaId: string }>> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const prihlaseny = await pouzivatelAkcie()
  if ('ok' in prihlaseny) return prihlaseny
  if (!jeUuid(verziaId)) return chyba('neexistuje', 'Verzia rozpočtu neexistuje.')
  try {
    const r = await db().query.verziaRozpoctu.findFirst({ columns: { zakazkaId: true }, where: (v, { eq }) => eq(v.id, verziaId) })
    const volba = r ? await overVolbu(db(), r.zakazkaId, verziaId) : null
    if (!volba || volba.verziaId !== verziaId) return chyba('neexistuje', 'Verzia rozpočtu neexistuje alebo je zákazka archivovaná.')
    await nastavAktivnu(volba.zakazkaId, verziaId)
    return { ok: true, zakazkaId: volba.zakazkaId, verziaId }
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return odpovedZChyby(e, 'aktivujVerziu')
  }
}

/**
 * Porovnanie dvoch verzií (`stara` → `nova`, ľubovoľnej zákazky): pridané, odobraté a zmenené položky po poliach,
 * sekcie, výmery, zmeny modulov a rozdiel súm modulov a zákazky. Položky sa párujú stabilným kľúčom (`kluc`).
 */
export async function porovnajVerzie(staraId: string, novaId: string): Promise<Odpoved<{ porovnanie: PorovnanieVerzii }>> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const prihlaseny = await pouzivatelAkcie()
  if ('ok' in prihlaseny) return prihlaseny
  if (!jeUuid(staraId) || !jeUuid(novaId)) return chyba('neexistuje', 'Verzia rozpočtu neexistuje.')
  try {
    return await db().transaction(
      async (tx) => {
        const [a, b] = [await nacitajVerziuVTransakcii(tx, staraId), await nacitajVerziuVTransakcii(tx, novaId)]
        if (!a || !b) return chyba('neexistuje', 'Verzia rozpočtu neexistuje.')
        // platiteľ DPH každej verzie (odoslaná podľa snímky, rozpracovaná podľa firmy svojej zákazky – kolo k10)
        const platitel = async (v: typeof a.verzia) => {
          const [z] = await tx.select({ firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.id, v.zakazkaId))
          return platitelDphVerzie(v, z ? await platitelDphFirmyDb(tx, z.firmaId) : true)
        }
        const porovnanie = porovnajRozpocty(
          rozpocetZRiadkov(a.verzia, riadkySKlucmi(a.riadky)),
          rozpocetZRiadkov(b.verzia, riadkySKlucmi(b.riadky)),
          { stara: await platitel(a.verzia), nova: await platitel(b.verzia) },
        )
        return { ok: true as const, porovnanie }
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    )
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return odpovedZChyby(e, 'porovnajVerzie')
  }
}
