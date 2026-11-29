/**
 * Nová zákazka so skriptom (docs/AGENT.md §3): v **jednej transakcii** založí prázdnu zákazku (ako „Založiť zákazku“)
 * a uloží jednu dávku operácií skriptu (zdroj `rucne` – skript je vlastný postup firmy). Vráti aj inverzné
 * operácie (jedno „Vrátiť“ na kroku 1) a vety výsledku. Oprávnenie overuje volajúci (lib/agent/akcie.ts).
 */
import { randomUUID } from 'node:crypto'
import type { Databaza } from '@/lib/db/klient'
import type { Davka, Operacia } from '@/lib/operacie'
import { aplikujDavku, dotknuteEntity, rozdielDavky } from '@/lib/operacie'
import { MODULY } from '@/lib/moduly'
import { ChybaZosuladenia } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { ChybaSkriptu, spustiSkript } from '@/lib/agent/spustenie'
import { vetyVysledku, type VetyVysledku } from '@/lib/agent/texty'
import { aktivneDefinicieDb, nacitajDefinicie } from '../jadro/definicie'
import { nacitajVerziuVTransakcii } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { ChybaDat, zalozPrazdnuZakazkuDb, type UdajeZakazky } from '../jadro/zakazky'
import { detailSkriptuDb } from './skripty'
import { kontextSpusteniaDb } from './spustenie'
import { zapisUlohuDb } from './ulohy'

export type ZalozenaSoSkriptom = {
  zakazkaId: string
  verziaId: string
  nazovSkriptu: string
  vety: VetyVysledku
  /** inverzia dávky skriptu (prázdna = skript nič nepridal) */
  inverzne: Operacia[]
}

const nazovModulu = (kod: string, r: { moduly: readonly { kod: string; nazov: string }[] }) =>
  r.moduly.find((m) => m.kod === kod)?.nazov ?? MODULY.find((m) => m.kod === kod)?.nazov ?? kod

/** Založí zákazku a použije skript; chyba skriptu zruší aj založenie (výnimka `ChybaDat`). */
export async function zalozZakazkuSoSkriptomDb(db: Databaza, ktoId: string, udaje: UdajeZakazky, skriptId: string): Promise<ZalozenaSoSkriptom> {
  return db.transaction(async (tx) => {
    const skript = await detailSkriptuDb(tx, skriptId)
    if (!skript || !skript.aktivny) throw new ChybaDat('neexistuje', 'Skript neexistuje – načítajte stránku znova.')
    if (!skript.kroky) throw new ChybaDat('neplatne', `Skript „${skript.nazov}“ treba opraviť v Správe – jeho kroky nie sú platné.`)
    const zalozena = await zalozPrazdnuZakazkuDb(tx, udaje, ktoId)
    const stav = await nacitajVerziuVTransakcii(tx, zalozena.verziaId)
    if (!stav) throw new Error('Nová verzia sa nenačítala.')
    const aktivneDefinicie = await aktivneDefinicieDb(tx)
    const definicie = await nacitajDefinicie(tx, [...new Set(Object.values(aktivneDefinicie))])
    const kontext = await kontextSpusteniaDb(tx, stav.rozpocet, skript.kroky, { definicie, aktivneDefinicie, noveId: randomUUID })
    let v
    try {
      // kolo k22 (A5): pôvod skriptu – skript zo zvyklosti nepridá pôvodnú položku, ktorú rieši dlaždica
      v = spustiSkript(stav.rozpocet, skript.kroky, { ...kontext, povod: skript.povod })
    } catch (e) {
      if (e instanceof ChybaSkriptu || e instanceof ChybaZosuladenia) throw new ChybaDat('neplatne', `Skript „${skript.nazov}“ sa nepodarilo použiť: ${e.message}`)
      throw e
    }
    let inverzne: Operacia[] = []
    let predaj: string | null = null
    if (v.operacie.length > 0) {
      const a = aplikujDavku(stav.rozpocet, v.operacie)
      if (!a.ok) throw new ChybaDat('neplatne', `Skript „${skript.nazov}“ sa nepodarilo použiť: ${a.chyba.sprava}`)
      inverzne = a.inverzne
      const r = rozdielDavky(stav.rozpocet, v.operacie)
      predaj = r.ok ? r.rozdiel.zakazka.rozdiel.predaj : null
      const davka: Davka = {
        id: randomUUID(),
        verziaRozpoctuId: zalozena.verziaId,
        operacie: v.operacie,
        ocakavaneVerzie: Object.fromEntries(dotknuteEntity(v.operacie).map((kluc) => [kluc, stav.verzieRiadkov[kluc] ?? null])),
        zdroj: 'rucne',
        spatZnova: null,
        navrhId: null,
      }
      // vnorená transakcia (savepoint) – zákazka aj dávka skriptu sa uložia spolu alebo vôbec
      const ulozenie = await ulozDavkuDb(tx as unknown as Databaza, davka, ktoId)
      if (!ulozenie.ok) throw new ChybaDat('neplatne', `Skript „${skript.nazov}“ sa nepodarilo použiť: ${'sprava' in ulozenie ? ulozenie.sprava : 'súbežná zmena'}`)
    }
    await zapisUlohuDb(tx, { ktoId, obrazovka: 'nova-zakazka', druh: 'skript', vysledok: 'hotovo', skriptId, zakazkaId: zalozena.zakazkaId })
    return {
      zakazkaId: zalozena.zakazkaId,
      verziaId: zalozena.verziaId,
      nazovSkriptu: skript.nazov,
      vety: vetyVysledku(v, (kod) => nazovModulu(kod, stav.rozpocet), predaj),
      inverzne,
    }
  })
}
