/**
 * Zosúladenie generovaných riadkov s voľbami (docs/KONFIGURATOR-DYNAMICKY.md §5.2): jedno kliknutie = jedna úplná
 * dávka = jeden krok Vrátiť zmenu. Dávka obsahuje zmenu volieb (`konfig.nastav`) alebo miestností (`miestnost.*`)
 * a k nej operácie, ktoré uvedú generované riadky dotknutých modulov do zhody s generátorom:
 *
 * - riadok s tým istým `konfigKluc` si nechá id (`polozka.uprav` iba zmenených polí generátora) – poznámky, výkres,
 *   sekcia a poradie existujúceho riadku sa nemenia (rozhodnutie 8);
 * - nový `konfigKluc` = `polozka.pridaj` s novým id (za predchádzajúci generovaný riadok v tej istej sekcii, inak na
 *   začiatok sekcie); chýbajúca sekcia sa založí (`sekcia.pridaj`, párovanie názvu bez ohľadu na veľkosť písmen);
 * - zmiznutý `konfigKluc` = `polozka.odstran`;
 * - riadky bez `konfigKluc` („Pôvodné položky“) sa nikdy nemenia.
 *
 * Inverziu vyrobí `aplikujDavku` sama – Späť nepotrebuje generátor ani definíciu.
 */
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { Polozka, Rozpocet } from '@/lib/kalkulacia'
import { generujModul, katalogCeny, POLIA_GENEROVANE, polozkaZRiadku } from '@/lib/kalkulacia/konfigurator'
import { cenaVyskytu } from '@/lib/kalkulacia/konfigurator/ceny'
import { aktivneDlazdice, dlazdiceModulu } from '@/lib/kalkulacia/konfigurator/generuj'
import { hodnotyVyskytu } from '@/lib/kalkulacia/konfigurator/podmienky'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozka, Operacia, ZmenyPolozky } from '@/lib/operacie'
import { aplikujDavku, rovnake } from '@/lib/operacie'

/** Revízie definícií podľa id (pripnuté v moduloch zákazky + aktívne). */
export type Definicie = Readonly<Record<Uuid, DefiniciaKonfiguratora>>

/** Zmena volieb modulu (aj `null` = modul bez volieb – iba ako Vrátiť prvého kliku) alebo miestností (operácie `miestnost.*`). */
export type ZmenaKonfiguratora = { modul: string; konfig: KonfigModulu | null } | { miestnosti: Operacia[] }

export type MoznostiZosuladenia = {
  /**
   * Ceny položiek cenníka definície (`nacitajKonfiguratorModulu().cenyDefinicie`): chýbajúce položky snímky sa doplnia
   * z nich. Bez nich ostane snímka, ako je (položka bez snímky = riadok bez ceny).
   */
  ceny?: Readonly<Record<Uuid, SnimkaCeny>> | null
}

/** Chyba volajúceho (chýba definícia, neplatná zmena miestností) – rozhranie ju nemá dovoliť. */
export class ChybaZosuladenia extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaZosuladenia'
  }
}

function definiciaVolieb(definicie: Definicie, konfig: KonfigModulu): DefiniciaKonfiguratora {
  const d = definicie[konfig.definiciaId]
  if (!d) throw new ChybaZosuladenia(`Definícia konfigurátora ${konfig.definiciaId} nie je načítaná.`)
  return d
}

/** Položky cenníka, ktoré výskyty zapnutých dlaždíc používajú (hlavný riadok aj všetky súčasti, aj pri množstve 0). */
export function pouziteKatalogy(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu): Set<Uuid> {
  const out = new Set<Uuid>()
  const aktivne = aktivneDlazdice(definicia, konfig)
  for (const x of dlazdiceModulu(definicia, konfig)) {
    if (!aktivne.has(x.dlazdica.id)) continue
    for (const v of konfig.dlazdice[x.dlazdica.id]?.vyskyty ?? []) {
      const hodnoty = hodnotyVyskytu(konfig, x.dlazdica, v)
      const hlavna = cenaVyskytu(x.dlazdica, hodnoty, konfig, x.vlastna).katalog
      if (hlavna) out.add(hlavna)
      for (const s of x.dlazdica.sucasti) {
        const k = katalogCeny(s.cena, hodnoty)
        if (k) out.add(k)
      }
    }
  }
  return out
}

/** Snímka cien iba pre používané položky: zo snímky volieb, chýbajúce z cenníka definície. */
export function snimkaVolieb(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, ceny: MoznostiZosuladenia['ceny']): KonfigModulu['ceny'] {
  const out: KonfigModulu['ceny'] = {}
  for (const id of [...pouziteKatalogy(definicia, konfig)].sort()) {
    const s = konfig.ceny[id] ?? ceny?.[id]
    if (s) out[id] = s
  }
  return out
}

/**
 * Operácie, ktoré uvedú generované riadky modulu do zhody s generátorom (bez zmeny volieb). Modul bez volieb = odstránia
 * sa všetky generované riadky. Hneď po zosúladení vráti prázdny zoznam.
 */
export function zosuladModul(r: Rozpocet, definicie: Definicie, kodModulu: string, noveId: () => string): Operacia[] {
  const m = r.moduly.find((x) => x.kod === kodModulu)
  if (!m) throw new ChybaZosuladenia(`Modul „${kodModulu}“ neexistuje.`)
  const riadky = m.konfig
    ? generujModul({ definicia: definiciaVolieb(definicie, m.konfig), konfig: m.konfig, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti }).riadky
    : []
  const existujuce = new Map(m.polozky.filter((p) => p.konfigKluc !== null).map((p) => [p.konfigKluc as string, p]))
  const sekcie = new Map(m.sekcie.map((s) => [klucSekcie(s.nazov), s.id]))
  const opsSekcii: Operacia[] = []
  const opsPoloziek: Operacia[] = []
  const posledna = new Map<string, string>()
  const ponechane = new Set<string>()

  for (const g of riadky) {
    const stara = existujuce.get(g.konfigKluc)
    if (stara) {
      ponechane.add(g.konfigKluc)
      const ciel = polozkaZRiadku(g, stara)
      const zmeny: Partial<Polozka> = {}
      for (const pole of POLIA_GENEROVANE) {
        if (!rovnake(stara[pole], ciel[pole])) (zmeny as Record<string, unknown>)[pole] = ciel[pole]
      }
      if (Object.keys(zmeny).length > 0) opsPoloziek.push({ typ: 'polozka.uprav', modul: m.kod, id: stara.id, zmeny: zmeny as ZmenyPolozky })
      posledna.set(stara.sekciaId, stara.id)
      continue
    }
    let sekciaId = sekcie.get(klucSekcie(g.sekcia))
    if (!sekciaId) {
      sekciaId = noveId()
      sekcie.set(klucSekcie(g.sekcia), sekciaId)
      opsSekcii.push({ typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: sekciaId, nazov: g.sekcia } })
    }
    const id = noveId()
    const polozka: Partial<Polozka> = polozkaZRiadku(g, { id, sekciaId, poradie: 0 })
    delete polozka.sekciaId
    delete polozka.poradie
    opsPoloziek.push({ typ: 'polozka.pridaj', modul: m.kod, sekciaId, za: posledna.get(sekciaId) ?? null, polozka: polozka as NovaPolozka })
    posledna.set(sekciaId, id)
  }
  const odstran: Operacia[] = [...existujuce]
    .filter(([kluc]) => !ponechane.has(kluc))
    .map(([, p]) => ({ typ: 'polozka.odstran', modul: m.kod, id: p.id }))
  return [...opsSekcii, ...opsPoloziek, ...odstran]
}

/**
 * Úplná dávka jedného kliknutia: zmena volieb alebo miestností + zosúladenie dotknutých modulov (pri miestnostiach
 * všetkých modulov s voľbami). Pri zmene volieb sa snímka cien ustáli na používané položky (`snimkaVolieb`).
 * `noveId` prideľuje id nových riadkov a sekcií (klient: `crypto.randomUUID()`).
 */
export function operacieKonfiguratora(
  r: Rozpocet,
  definicie: Definicie,
  zmena: ZmenaKonfiguratora,
  noveId: () => string,
  moznosti: MoznostiZosuladenia = {},
): Operacia[] {
  let prve: Operacia[]
  let moduly: string[]
  if ('modul' in zmena) {
    const konfig = zmena.konfig && { ...zmena.konfig, ceny: snimkaVolieb(definiciaVolieb(definicie, zmena.konfig), zmena.konfig, moznosti.ceny) }
    prve = [{ typ: 'konfig.nastav', modul: zmena.modul, konfig }]
    moduly = [zmena.modul]
  } else {
    prve = zmena.miestnosti
    moduly = r.moduly.filter((m) => m.konfig !== null).map((m) => m.kod)
  }
  const v = aplikujDavku(r, prve)
  if (!v.ok) throw new ChybaZosuladenia(v.chyba.sprava)
  return [...prve, ...moduly.flatMap((kod) => zosuladModul(v.rozpocet, definicie, kod, noveId))]
}
