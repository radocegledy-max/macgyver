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
 *
 * Závislé moduly (materiál 02, docs/KONFIGURATOR-MATERIAL.md §4): riadky závislého modulu sú funkciou jeho volieb,
 * miestností a za každý zdroj jeho zapnutia, volieb a pripnutej revízie. Zmena volieb zdroja zosúladí aj závislé moduly
 * v tej istej dávke (`operacieKonfiguratora`); zmenu zapnutia alebo volieb zdroja z inej cesty doplní `doplnZavisle`.
 */
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { Polozka, Rozpocet } from '@/lib/kalkulacia'
import { generujModul, katalogCeny, POLIA_GENEROVANE, polozkaZRiadku } from '@/lib/kalkulacia/konfigurator'
import { cenaVyskytu } from '@/lib/kalkulacia/konfigurator/ceny'
import { aktivneDlazdice, dlazdiceModulu } from '@/lib/kalkulacia/konfigurator/generuj'
import { hodnotyVyskytu } from '@/lib/kalkulacia/konfigurator/podmienky'
import { zdrojeDefinicie, zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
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

/** Šablóna názvu riadku má názov položky cenníka (`{ material: true }`). */
const maMaterial = (s: DefiniciaKonfiguratora['kroky'][number]['dlazdice'][number]['nazovRiadku']) => s.some((c) => typeof c === 'object' && 'material' in c)

/**
 * Položky cenníka, ktoré výskyty zapnutých dlaždíc používajú (hlavný riadok aj všetky súčasti, aj pri množstve 0 –
 * v skupine materiálu aj súčasti, ktoré práca práve neuplatní: zmena práce v zdroji prepne riadok na inú položku,
 * hoci snímka závislého modulu sa pri zosúladení nemení). `nazvy` = položky, ktorých názov ide do riadku
 * (`{ material: true }` – v súčasti aj v názve dlaždice, docs/KONFIGURATOR-PODLAHA.md §4.5).
 */
function katalogyVolieb(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu): { vsetky: Set<Uuid>; nazvy: Set<Uuid> } {
  const vsetky = new Set<Uuid>()
  const nazvy = new Set<Uuid>()
  const aktivne = aktivneDlazdice(definicia, konfig)
  for (const x of dlazdiceModulu(definicia, konfig)) {
    if (!aktivne.has(x.dlazdica.id)) continue
    for (const v of konfig.dlazdice[x.dlazdica.id]?.vyskyty ?? []) {
      const hodnoty = hodnotyVyskytu(konfig, x.dlazdica, v)
      const hlavna = cenaVyskytu(x.dlazdica, hodnoty, konfig, x.vlastna).katalog
      if (hlavna) vsetky.add(hlavna)
      if (hlavna && maMaterial(x.dlazdica.nazovRiadku)) nazvy.add(hlavna)
      for (const s of x.dlazdica.sucasti) {
        const k = katalogCeny(s.cena, hodnoty)
        if (!k) continue
        vsetky.add(k)
        if (maMaterial(s.nazovRiadku)) nazvy.add(k)
      }
    }
  }
  return { vsetky, nazvy }
}

/** Položky cenníka, ktoré výskyty zapnutých dlaždíc používajú (hlavný riadok aj všetky súčasti, aj pri množstve 0). */
export function pouziteKatalogy(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu): Set<Uuid> {
  return katalogyVolieb(definicia, konfig).vsetky
}

/**
 * Snímka cien iba pre používané položky: zo snímky volieb, chýbajúce z cenníka definície. Názov položky
 * (`SnimkaCeny.nazov`) ostáva iba pri položkách, ktorých názov ide do riadku materiálu, pri definícii so
 * `zlucitRiadky` pri všetkých (predmet zlúčeného riadku) – snímky 01 sú bez neho. Predaj položky s vlastnou cenou
 * (`SnimkaCeny.predaj`) ostáva iba pri definícii s `predajZCennika` (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.3) –
 * voľby 01 – 03 sa nezmenia ani o bajt. Údaje položky (`SnimkaCeny.udaje`) ostávajú iba pri definícii s `udajeDoRiadku`
 * (05, docs/KONFIGURATOR-PODLAHA.md §10.1 bod 2) – voľby 01 – 04 bez nich.
 */
export function snimkaVolieb(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, ceny: MoznostiZosuladenia['ceny']): KonfigModulu['ceny'] {
  const out: KonfigModulu['ceny'] = {}
  const { vsetky, nazvy } = katalogyVolieb(definicia, konfig)
  const vsetkyNazvy = definicia.zlucitRiadky === true
  const sPredajom = definicia.predajZCennika === true
  const sUdajmi = definicia.udajeDoRiadku === true
  for (const id of [...vsetky].sort()) {
    const s = konfig.ceny[id] ?? ceny?.[id]
    if (!s) continue
    const bezNazvu = s.nazov !== undefined && !vsetkyNazvy && !nazvy.has(id)
    const bezPredaja = s.predaj !== undefined && !sPredajom
    const bezUdajov = s.udaje !== undefined && !sUdajmi
    if (!bezNazvu && !bezPredaja && !bezUdajov) {
      out[id] = s
      continue
    }
    const x: SnimkaCeny = { ...s }
    if (bezNazvu) delete x.nazov
    if (bezPredaja) delete x.predaj
    if (bezUdajov) delete x.udaje
    out[id] = x
  }
  return out
}

/** Generovanie volieb modulu so stavom zdrojov z rozpočtu; chýbajúci zdroj = `ChybaZosuladenia` (riadky sa nemažú). */
function generujVolby(r: Rozpocet, definicie: Definicie, konfig: KonfigModulu) {
  const definicia = definiciaVolieb(definicie, konfig)
  const g = generujModul({ definicia, konfig, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti, zdroje: zdrojeGenerovania(r, definicie, definicia) })
  const chyba = g.chyby.find((c) => c.kod === 'chybaZdroj')
  if (chyba) throw new ChybaZosuladenia(chyba.sprava)
  return g
}

/**
 * Moduly s voľbami, ktorých definícia (načítaná v `definicie`) počíta z prác zdroja z `kody` (bez `kody` všetky
 * závislé moduly) – v poradí zákazky. Modul, ktorého revízia nie je načítaná, sa vynechá (strážca ho postráži).
 */
export function zavisleModuly(r: Pick<Rozpocet, 'moduly'>, definicie: Definicie, kody?: readonly string[]): string[] {
  const out: string[] = []
  for (const m of r.moduly) {
    const def = m.konfig ? definicie[m.konfig.definiciaId] : undefined
    const zdroje = def ? zdrojeDefinicie(def).filter((z) => z !== m.kod) : []
    if (zdroje.length > 0 && (kody === undefined || zdroje.some((z) => kody.includes(z)))) out.push(m.kod)
  }
  return out
}

/**
 * Doplní dávku o zosúladenie závislých modulov, ktorých zdroj dávka zmenila (zapnutie alebo voľby) – hák obchodu
 * (krok 1, Ponuka, pravidlá agenta) aj server (AI, skripty). **Idempotentné:** dávka, ktorá závislé moduly už
 * zosúladila (alebo zdroj nemení), sa vráti bez zmeny. Neplatná dávka sa vráti bez zmeny (odmietne ju `vykonaj`).
 * Chýbajúca revízia definície = `ChybaZosuladenia`.
 */
export function doplnZavisle(r: Rozpocet, definicie: Definicie, ops: readonly Operacia[], noveId: () => string): Operacia[] {
  if (ops.length === 0 || zavisleModuly(r, definicie).length === 0) return [...ops]
  const v = aplikujDavku(r, ops)
  if (!v.ok) return [...ops]
  const po = v.rozpocet
  const zmeneny = (kod: string) => {
    const a = r.moduly.find((m) => m.kod === kod)
    const b = po.moduly.find((m) => m.kod === kod)
    return a !== b && (a?.zapnuty !== b?.zapnuty || !rovnake(a?.konfig ?? null, b?.konfig ?? null))
  }
  const doplnok: Operacia[] = []
  for (const kod of zavisleModuly(po, definicie)) {
    const m = po.moduly.find((x) => x.kod === kod) as Rozpocet['moduly'][number]
    const zdroje = zdrojeDefinicie(definicie[(m.konfig as KonfigModulu).definiciaId] as DefiniciaKonfiguratora)
    if (!zdroje.some(zmeneny)) continue
    doplnok.push(...zosuladModul(po, definicie, kod, noveId))
  }
  return [...ops, ...doplnok]
}

/**
 * Operácie, ktoré uvedú generované riadky modulu do zhody s generátorom (bez zmeny volieb). Modul bez volieb = odstránia
 * sa všetky generované riadky. Hneď po zosúladení vráti prázdny zoznam.
 */
export function zosuladModul(r: Rozpocet, definicie: Definicie, kodModulu: string, noveId: () => string): Operacia[] {
  const m = r.moduly.find((x) => x.kod === kodModulu)
  if (!m) throw new ChybaZosuladenia(`Modul „${kodModulu}“ neexistuje.`)
  const riadky = m.konfig ? generujVolby(r, definicie, m.konfig).riadky : []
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
    // závislé moduly (materiál z prác tohto modulu) sa zosúladia v tej istej dávke – jedno Vrátiť
    moduly = [zmena.modul, ...zavisleModuly(r, definicie, [zmena.modul])]
  } else {
    prve = zmena.miestnosti
    moduly = r.moduly.filter((m) => m.konfig !== null).map((m) => m.kod)
  }
  const v = aplikujDavku(r, prve)
  if (!v.ok) throw new ChybaZosuladenia(v.chyba.sprava)
  return [...prve, ...moduly.flatMap((kod) => zosuladModul(v.rozpocet, definicie, kod, noveId))]
}
