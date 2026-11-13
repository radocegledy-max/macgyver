/**
 * Zostava v konfigurátore – čisté funkcie (bez Reactu a DB): rozvinutie zostavy nad cenníkom konfigurátora a výmerami
 * zákazky na návrh riadkov (množstvo podľa pravidla, väzba, predvolený výber, alternatívy, upozornenia), výber
 * používateľa → nové položky zákazky, súhrn výberu (počíta engine lib/kalkulacia) a jedna dávka operácií (doplnené
 * výmery, chýbajúce sekcie, položky – jedno Späť vráti celú zostavu). Položku zákazky z položky cenníka skladá
 * `polozkaZCennika`, kroky a umiestnenie novej sekcie `krokyVyberu` a `sekciaPredKrokom` – to isté ako „Pridať“.
 */
import { jednotkaNovejVymery, klucSekcie, polozkaZCennika, rovnakaJednotkaVymery, vazbaZCennika } from '@/lib/cennik'
import type { Cislo, Modul, Polozka, Rozpocet, Suma, Vymera, VysledokPolozky } from '@/lib/kalkulacia'
import { vyhodnotVymery, vypocitajModul } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { krokyVyberu, NAZOV_NEZARADENYCH, sekciaPredKrokom } from '@/lib/konfigurator/vyber'
import type { NovaPolozka, Operacia } from '@/lib/operacie'
import { naPresnost, pridajPolozku } from '@/lib/operacie'
import { vRozsahu } from '@/lib/operacie/cisla'
import type { PolozkaKonfiguratora, SekciaKonfiguratora } from '@/lib/sprava/typy'
import type { BeznaVymera, PolozkaZostavy, PravidloMnozstva } from './typy'

/** MJ výmery, keď ju výmera nemá (ako stránka Výmery). */
const MJ_VYMERY = 'm2'

/** Kľúč skupiny alternatív: orezaná, malými písmenami; prázdna = bez skupiny. */
export function klucSkupiny(skupina: string): string {
  return skupina.trim().toLocaleLowerCase('sk')
}

/** Názov výmery, ktorú zákazka nemá a firma ju nepozná: kód bez podčiarkovníkov s veľkým začiatkom („obvod_izby“ → „Obvod izby“). */
export function popisKodu(kod: string): string {
  const t = kod.replace(/_+/g, ' ').trim()
  return t ? t.charAt(0).toLocaleUpperCase('sk') + t.slice(1) : kod
}

/** Názov výmery: zo zákazky, inak z bežných výmer firmy, inak z kódu. */
export function nazovVymery(kod: string, vymery: readonly Pick<Vymera, 'kod' | 'nazov'>[], bezne: readonly BeznaVymera[] = []): string {
  return vymery.find((v) => v.kod === kod)?.nazov ?? bezne.find((b) => b.kod === kod)?.nazov ?? popisKodu(kod)
}

/** Výmera × koeficient (aj množstvo × počet zostáv) na presnosť množstva; mimo rozsahu množstva → null. */
export function nasobokVymery(hodnota: Cislo, koeficient: Cislo): Cislo | null {
  const q = naPresnost(cislo(d(hodnota).times(d(koeficient))), 'mnozstvo')
  return vRozsahu(q, 'mnozstvo') ? q : null
}

// ---------------------------------------------------------------------------------------------------------------
// Rozvinutie zostavy
// ---------------------------------------------------------------------------------------------------------------

/** Odkiaľ je predvyplnené množstvo riadku (čip v paneli zostavy). */
export type ZdrojMnozstva =
  /** predvolené množstvo položky cenníka (inak 1) */
  | { druh: 'cennik' }
  | { druh: 'pevne' }
  /**
   * z výmery zákazky: `naviazana` = položka sa naviaže (koeficient 1, množstvo ostane živé), inak sa vloží vypočítané
   * číslo; `hodnota` = hodnota výmery (null = zákazka ju nemá alebo je bez hodnoty)
   */
  | { druh: 'vymera'; kod: string; nazov: string; mj: string; hodnota: Cislo | null; koeficient: Cislo; naviazana: boolean }

/**
 * Upozornenie riadku: `chybaVymera` – zákazka výmeru nemá alebo je bez hodnoty (množstvo treba doplniť), `nesuladMj` –
 * MJ položky nesedí s výmerou (množstvo ručne), `bezCeny` – položka cenníka nemá cenu, `uzVPonuke` – položka cenníka
 * už v konfigurátore zákazky je (predvolene nezaškrtnutá, pridaním vznikne ďalší riadok).
 */
export type UpozornenieRiadku = 'chybaVymera' | 'nesuladMj' | 'bezCeny' | 'uzVPonuke'

/** Prečo sa položka zostavy vynechá: archivovaná v cenníku, alebo už nie je v cenníku tohto konfigurátora. */
export type DovodVynechania = 'archivovana' | 'mimoKonfiguratora'

export type RiadokZostavy = {
  /** id položky zostavy */
  id: string
  /** položka cenníka konfigurátora (aktuálna cena, údaje) */
  polozka: PolozkaKonfiguratora
  /** predvolene vybraná v zostave (pred kontrolou „už v ponuke“ a alternatív) */
  predvolene: boolean
  /** kľúč skupiny alternatív („jedna zo skupiny“); null = samostatná položka (aj skupina s jedinou použiteľnou položkou) */
  skupina: string | null
  /** názov skupiny na zobrazenie (ako ho napísal admin pri prvej položke skupiny) */
  nazovSkupiny: string | null
  /** predvolený stav zaškrtnutia */
  vybrana: boolean
  /**
   * predvyplnené množstvo: pri väzbe hodnota výmery (na zobrazenie, do položky sa nezapíše), inak vlastné množstvo;
   * null = treba doplniť
   */
  mnozstvo: Cislo | null
  /** kód výmery, na ktorú sa položka naviaže; null = vlastné množstvo */
  vazba: string | null
  /** MJ položky zákazky (položka bez MJ naviazaná na výmeru dostane MJ výmery) */
  mj: string
  zdroj: ZdrojMnozstva
  upozornenia: UpozornenieRiadku[]
  /** koľkokrát už položka cenníka v konfigurátore zákazky je */
  pocetVPonuke: number
  /** množstvo jednej zostavy, keď ho násobí počet zostáv (`navrhSPoctom`); inak vynechané */
  naJednu?: Cislo
}

export type VynechanaPolozka = { id: string; nazov: string; dovod: DovodVynechania }

/**
 * Výmera, ktorú zostava potrebuje a dá sa doplniť priamo v paneli: zákazka ju nemá (`existuje = false` – pridá sa
 * s týmto kódom, aby sa naň položky naviazali) alebo ju má zadanú bez hodnoty (`existuje = true` – doplní sa hodnota).
 * Odvodenú výmeru bez hodnoty treba opraviť na stránke Výmery.
 */
export type ChybajucaVymera = { kod: string; nazov: string; mj: string; existuje: boolean }

export type NavrhZostavy = {
  /** použiteľné položky v poradí zostavy */
  riadky: RiadokZostavy[]
  /** vynechané položky (archivované, z iného konfigurátora) – zostava na ne upozorní */
  vynechane: VynechanaPolozka[]
  /** výmery na doplnenie (pravidlo „z výmery“) v poradí prvého výskytu */
  chybajuceVymery: ChybajucaVymera[]
}

export type KontextRozvinutia = {
  /** aktívne položky cenníka konfigurátora podľa id (`cennikPodlaId`) */
  cennik: ReadonlyMap<string, PolozkaKonfiguratora>
  /** položky konfigurátora zákazky (kontrola „už je v ponuke“) */
  polozkyModulu: readonly Pick<Polozka, 'katalogPolozkaId'>[]
  /** výmery zákazky (aj doplnené v paneli – `vymeryNavrhu`) */
  vymery: readonly Vymera[]
  /** bežné výmery firmy – názov a MJ výmery, ktorú zákazka nemá */
  bezneVymery?: readonly BeznaVymera[]
}

/**
 * Rozvinie zostavu nad cenníkom konfigurátora a výmerami zákazky na riadky panela:
 * - `cennik`: ako „Pridať“ – naviaže sa na predvolenú výmeru položky cenníka, ak ju zákazka má (a MJ sedí), inak
 *   predvolené množstvo (1),
 * - `pevne`: pevné množstvo,
 * - `vymera`: koeficient 1 → väzba na výmeru (živé množstvo), iný → výmera × koeficient ako číslo; chýbajúca výmera,
 *   výmera bez hodnoty alebo iná MJ → množstvo treba doplniť ručne (`chybaVymera`, `nesuladMj`).
 * Položka „už v ponuke“ je predvolene nezaškrtnutá. Alternatívy (rovnaká skupina, aspoň dve použiteľné položky):
 * vybraná je prvá predvolená, ak žiadna zo skupiny ešte v ponuke nie je. Položka, ktorú cenník konfigurátora
 * neponúka (archivovaná, presunutá), sa vynechá.
 */
export function rozvinZostavu(zostava: { polozky: readonly PolozkaZostavy[] }, k: KontextRozvinutia): NavrhZostavy {
  const hodnoty = vyhodnotVymery([...k.vymery]).hodnoty
  const bezne = k.bezneVymery ?? []
  const vPonuke = new Map<string, number>()
  for (const p of k.polozkyModulu) if (p.katalogPolozkaId !== null) vPonuke.set(p.katalogPolozkaId, (vPonuke.get(p.katalogPolozkaId) ?? 0) + 1)

  const riadky: RiadokZostavy[] = []
  const vynechane: VynechanaPolozka[] = []
  const chybajuce = new Map<string, ChybajucaVymera>()
  const skupiny = new Map<RiadokZostavy, string>()

  for (const z of [...zostava.polozky].sort((a, b) => a.poradie - b.poradie)) {
    const p = k.cennik.get(z.katalogPolozkaId)
    if (!p) {
      vynechane.push({ id: z.id, nazov: z.nazov, dovod: z.aktivna ? 'mimoKonfiguratora' : 'archivovana' })
      continue
    }
    const r = riadokZostavy(z, p, k.vymery, hodnoty, bezne, chybajuce)
    r.pocetVPonuke = vPonuke.get(p.id) ?? 0
    if (p.cena === null) r.upozornenia.push('bezCeny')
    if (r.pocetVPonuke > 0) r.upozornenia.push('uzVPonuke')
    r.vybrana = z.predvolene && r.pocetVPonuke === 0
    riadky.push(r)
    if (klucSkupiny(z.skupina) !== '') skupiny.set(r, z.skupina.trim())
  }

  // alternatívy: skupina s aspoň dvoma použiteľnými položkami; ak niektorá z nich už v ponuke je, nič sa nevyberie
  const podlaSkupiny = new Map<string, RiadokZostavy[]>()
  for (const [r, nazov] of skupiny) {
    const kluc = klucSkupiny(nazov)
    podlaSkupiny.set(kluc, [...(podlaSkupiny.get(kluc) ?? []), r])
  }
  for (const [kluc, rr] of podlaSkupiny) {
    if (rr.length < 2) continue
    const vybrana = rr.some((r) => r.pocetVPonuke > 0) ? null : (rr.find((r) => r.predvolene) ?? null)
    for (const r of rr) {
      r.skupina = kluc
      r.nazovSkupiny = skupiny.get(rr[0] as RiadokZostavy) ?? kluc
      r.vybrana = r === vybrana
    }
  }
  return { riadky, vynechane, chybajuceVymery: [...chybajuce.values()] }
}

/** Riadok bez stavov „už v ponuke“, ceny a alternatív (tie doplní `rozvinZostavu`). */
function riadokZostavy(
  z: PolozkaZostavy,
  p: PolozkaKonfiguratora,
  vymery: readonly Vymera[],
  hodnoty: Readonly<Record<string, Cislo | null>>,
  bezne: readonly BeznaVymera[],
  chybajuce: Map<string, ChybajucaVymera>,
): RiadokZostavy {
  const r: RiadokZostavy = {
    id: z.id,
    polozka: p,
    predvolene: z.predvolene,
    skupina: null,
    nazovSkupiny: null,
    vybrana: false,
    mnozstvo: null,
    vazba: null,
    mj: p.mj.trim(),
    zdroj: { druh: 'cennik' },
    upozornenia: [],
    pocetVPonuke: 0,
  }
  const pravidlo = z.pravidlo
  if (pravidlo.druh === 'pevne') {
    r.mnozstvo = pravidlo.mnozstvo
    r.zdroj = { druh: 'pevne' }
    return r
  }
  if (pravidlo.druh === 'cennik') {
    const v = vazbaZCennika(p, vymery)
    if (!v) {
      r.mnozstvo = p.predvoleneMnozstvo ?? '1'
      return r
    }
    // ako „Pridať“: väzba aj na výmeru bez hodnoty (množstvo sa doplní s výmerou)
    naviaz(r, v, hodnoty)
    r.zdroj = { druh: 'vymera', kod: v.kod, nazov: v.nazov, mj: v.mj.trim() || MJ_VYMERY, hodnota: r.mnozstvo, koeficient: '1', naviazana: true }
    if (r.mnozstvo === null) r.upozornenia.push('chybaVymera')
    return r
  }

  const { kod, koeficient } = pravidlo
  const v = vymery.find((x) => x.kod === kod)
  const nazov = nazovVymery(kod, vymery, bezne)
  const hodnota = v ? (hodnoty[kod] ?? null) : null
  const zdroj = (naviazana: boolean): ZdrojMnozstva => ({
    druh: 'vymera',
    kod,
    nazov,
    mj: v ? v.mj.trim() || MJ_VYMERY : jednotkaNovejVymery(p.mj),
    hodnota,
    koeficient,
    naviazana,
  })
  if (!v) {
    r.upozornenia.push('chybaVymera')
    if (!chybajuce.has(kod)) chybajuce.set(kod, { kod, nazov, mj: jednotkaNovejVymery(p.mj), existuje: false })
    r.zdroj = zdroj(false)
    return r
  }
  if (p.mj.trim() !== '' && !rovnakaJednotkaVymery(p.mj, v.mj.trim() || MJ_VYMERY)) {
    r.upozornenia.push('nesuladMj')
    r.zdroj = zdroj(false)
    return r
  }
  // výmeru bez hodnoty doplní panel, iba ak je zadaná (odvodenú treba opraviť na stránke Výmery)
  if (hodnota === null) {
    r.upozornenia.push('chybaVymera')
    if (v.vyraz === null && !chybajuce.has(kod)) chybajuce.set(kod, { kod, nazov, mj: v.mj.trim() || MJ_VYMERY, existuje: true })
  }
  if (d(koeficient).eq(1)) {
    naviaz(r, v, hodnoty)
    r.zdroj = zdroj(true)
    return r
  }
  r.mnozstvo = hodnota === null ? null : nasobokVymery(hodnota, koeficient)
  r.zdroj = zdroj(false)
  return r
}

function naviaz(r: RiadokZostavy, v: Vymera, hodnoty: Readonly<Record<string, Cislo | null>>): void {
  r.vazba = v.kod
  r.mnozstvo = hodnoty[v.kod] ?? null
  if (r.mj === '') r.mj = v.mj.trim() || MJ_VYMERY
}

// ---------------------------------------------------------------------------------------------------------------
// Počet zostáv
// ---------------------------------------------------------------------------------------------------------------

/** Najviac zostáv naraz (pole Počet v paneli zostavy). */
export const NAJVIAC_ZOSTAV = 999

/**
 * Riadok, ktorého množstvo násobí počet zostáv: pevné množstvo a množstvo z cenníka. Množstvo z výmery (väzba aj
 * výmera × koeficient, aj „ako v cenníku“ s predvolenou väzbou) sa nenásobí – výmera je už za celú zákazku.
 */
export function nasobiPocet(r: Pick<RiadokZostavy, 'zdroj'>): boolean {
  return r.zdroj.druh !== 'vymera'
}

/** Pole Počet má zmysel: zostava má aspoň jeden riadok, ktorého množstvo počet násobí. */
export function maPocet(navrh: Pick<NavrhZostavy, 'riadky'>): boolean {
  return navrh.riadky.some(nasobiPocet)
}

/** Počet zostáv z poľa: celé číslo 1 – 999 (medzery okolo nevadia); prázdne, 0, desatinné a iné → null. */
export function pocetZTextu(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,3}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 ? n : null
}

/** − / + pri poli Počet: o 1, v rozsahu 1 – 999. */
export function krokPoctu(pocet: number, smer: 1 | -1): number {
  return Math.min(NAJVIAC_ZOSTAV, Math.max(1, pocet + smer))
}

/**
 * Návrh pre N rovnakých zostáv (napr. 5 × „Vypínač – komplet“): riadkom, ktorých množstvo počet násobí, sa množstvo
 * vynásobí N (presnosť množstva; mimo rozsahu množstva → bez množstva) a pri riadku ostane množstvo jednej zostavy
 * (`naJednu`); riadky z výmery ostávajú. Výber, väzby, upozornenia a poradie sa nemenia. Počet 1 vráti ten istý návrh.
 */
export function navrhSPoctom<T extends Pick<NavrhZostavy, 'riadky'>>(navrh: T, pocet: number): T {
  if (pocet === 1) return navrh
  const krat = String(pocet)
  return {
    ...navrh,
    riadky: navrh.riadky.map((r) => (!nasobiPocet(r) || r.mnozstvo === null ? r : { ...r, mnozstvo: nasobokVymery(r.mnozstvo, krat), naJednu: r.mnozstvo })),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Doplnené výmery
// ---------------------------------------------------------------------------------------------------------------

/** Výmera doplnená v paneli zostavy (hodnota zo vstupu). */
export type DoplnenaVymera = ChybajucaVymera & { hodnota: Cislo }

/**
 * Výmery zákazky s doplnenými hodnotami z panela (nové na koniec, existujúcim sa doplní hodnota) – z nich panel
 * rozvinie zostavu a počíta súhrn ešte pred pridaním.
 */
export function vymeryNavrhu(vymery: readonly Vymera[], doplnene: readonly DoplnenaVymera[]): Vymera[] {
  const podlaKodu = new Map(doplnene.map((x) => [x.kod, x]))
  const out = vymery.map((v) => {
    const x = podlaKodu.get(v.kod)
    return x && x.existuje ? { ...v, hodnota: x.hodnota } : v
  })
  let poradie = Math.max(0, ...vymery.map((v) => v.poradie))
  for (const x of doplnene) {
    if (x.existuje || vymery.some((v) => v.kod === x.kod)) continue
    out.push({ kod: x.kod, nazov: x.nazov, mj: x.mj, poradie: ++poradie, hodnota: x.hodnota, vyraz: null })
  }
  return out
}

/** Operácie doplnených výmer: nová výmera s kódom zostavy (`vymera.pridaj`), alebo hodnota existujúcej (`vymera.uprav`). */
export function operacieVymer(doplnene: readonly DoplnenaVymera[]): Operacia[] {
  return doplnene.map(
    (x): Operacia =>
      x.existuje
        ? { typ: 'vymera.uprav', kod: x.kod, zmeny: { hodnota: x.hodnota } }
        : { typ: 'vymera.pridaj', vymera: { kod: x.kod, nazov: x.nazov.slice(0, 200), mj: x.mj, hodnota: x.hodnota, vyraz: null } },
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Výber používateľa
// ---------------------------------------------------------------------------------------------------------------

/**
 * Voľba používateľa pri riadku: zaškrtnutie a ručne zadané množstvo (`mnozstvo` – väzba na výmeru sa tým zruší;
 * vynechané = podľa pravidla, null = bez množstva).
 */
export type VolbaRiadku = { vybrana: boolean; mnozstvo?: Cislo | null }

export type VolbyZostavy = Readonly<Record<string, VolbaRiadku>>

/** Predvolené voľby: zaškrtnutie podľa návrhu, množstvo podľa pravidla. */
export function predvoleneVolby(navrh: Pick<NavrhZostavy, 'riadky'>): Record<string, VolbaRiadku> {
  return Object.fromEntries(navrh.riadky.map((r) => [r.id, { vybrana: r.vybrana }]))
}

/**
 * Zaškrtnutie riadku: v skupine alternatív ostane vybraný iba tento (ostatné sa odškrtnú); `id = null` so `skupina`
 * = „žiadna zo skupiny“.
 */
export function vyberRiadok(navrh: Pick<NavrhZostavy, 'riadky'>, volby: VolbyZostavy, id: string | null, vybrana: boolean, skupina?: string): Record<string, VolbaRiadku> {
  const out: Record<string, VolbaRiadku> = { ...volby }
  const riadok = id === null ? null : navrh.riadky.find((r) => r.id === id)
  const kluc = riadok ? riadok.skupina : (skupina ?? null)
  for (const r of navrh.riadky) {
    const v = out[r.id] ?? { vybrana: r.vybrana }
    if (r.id === id) out[r.id] = { ...v, vybrana }
    else if (kluc !== null && r.skupina === kluc && (vybrana || id === null)) out[r.id] = { ...v, vybrana: false }
  }
  return out
}

/** Ručne zadané množstvo riadku (väzba na výmeru sa zruší); `undefined` = späť podľa pravidla. */
export function zmenMnozstvo(volby: VolbyZostavy, riadok: Pick<RiadokZostavy, 'id' | 'vybrana'>, mnozstvo: Cislo | null | undefined): Record<string, VolbaRiadku> {
  const vybrana = (volby[riadok.id] ?? { vybrana: riadok.vybrana }).vybrana
  return { ...volby, [riadok.id]: mnozstvo === undefined ? { vybrana } : { vybrana, mnozstvo } }
}

/** Riadok, ktorý ide do ponuky: výsledné množstvo a väzba (po ručnej zmene bez väzby). */
export type VybranyRiadok = { riadok: RiadokZostavy; mnozstvo: Cislo | null; vazba: string | null }

/** Zaškrtnuté riadky v poradí zostavy s výsledným množstvom a väzbou. */
export function vybraneRiadky(navrh: Pick<NavrhZostavy, 'riadky'>, volby: VolbyZostavy): VybranyRiadok[] {
  return navrh.riadky.flatMap((r) => {
    const v = volby[r.id] ?? { vybrana: r.vybrana }
    if (!v.vybrana) return []
    return [v.mnozstvo !== undefined ? { riadok: r, mnozstvo: v.mnozstvo, vazba: null } : { riadok: r, mnozstvo: r.mnozstvo, vazba: r.vazba }]
  })
}

/**
 * Nová položka zákazky z vybraného riadku: `polozkaZCennika` (predmet, údaje, dodávateľ, cena a režim z aktuálnej ceny,
 * odkaz na cenník) s množstvom a väzbou riadku (pri väzbe bez vlastného množstva).
 */
export function novaPolozkaZRiadku(v: VybranyRiadok, id: string): NovaPolozka {
  const p = polozkaZCennika(v.riadok.polozka, { id })
  if (v.vazba !== null) return { ...p, mj: v.riadok.mj.slice(0, 20), mnozstvo: null, vazba: v.vazba, vazbaPrerusena: false }
  return { ...p, mnozstvo: v.mnozstvo, vazba: null, vazbaPrerusena: false }
}

export type SuhrnVyberu = {
  /** výsledok každej novej položky (id z `polozky`) – suma riadku, predaj / MJ */
  polozky: Readonly<Record<string, VysledokPolozky>>
  /** predaj bez DPH všetkých nových položiek */
  predaj: Suma
  pocet: number
  bezCeny: number
  bezMnozstva: number
}

/**
 * Súhrn výberu pred pridaním (riadky aj „Spolu predaj bez DPH“): počíta engine (`vypocitajModul`) nad konfigurátorom
 * zákazky s iba novými položkami – tá istá prirážka a výmery (aj doplnené v paneli) ako po pridaní.
 */
export function suhrnVyberu(modul: Modul, vymery: readonly Vymera[], polozky: readonly NovaPolozka[]): SuhrnVyberu {
  const sekcia = '__zostava'
  const v = vypocitajModul(
    { ...modul, sekcie: [{ id: sekcia, nazov: '', poradie: 0 }], polozky: polozky.map((p, i) => ({ ...p, sekciaId: sekcia, poradie: i + 1 })) },
    { vymery: vyhodnotVymery([...vymery]), sadzbaDph: '0' },
  )
  return { polozky: v.polozky, predaj: v.predaj, pocet: v.pocetPoloziek, bezCeny: v.bezCeny, bezMnozstva: v.bezMnozstva }
}

export type PridanieZostavy = { operacie: Operacia[]; polozky: string[]; sekcie: number }

/**
 * Jedna dávka operácií pridania zostavy (jedno Späť): doplnené výmery, chýbajúce sekcie a položky. Položky idú do
 * sekcie zákazky podľa svojej sekcie v cenníku (krok konfigurátora); sekciu, ktorú zákazka ešte nemá, pridá rovnako
 * ako „Pridať“ – za sekciu predchádzajúceho kroku (poradie krokov = poradie v ponuke). V sekcii idú na koniec v poradí
 * zostavy. Bez položiek alebo neznámy konfigurátor → null.
 */
export function operacieZostavy(
  r: Rozpocet,
  kod: string,
  cennik: readonly SekciaKonfiguratora[] | null,
  vybrane: readonly VybranyRiadok[],
  doplnene: readonly DoplnenaVymera[],
  noveId: () => string,
): PridanieZostavy | null {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m || vybrane.length === 0) return null
  const kroky = krokyVyberu(cennik, m.sekcie).map((k) => ({ ...k }))
  const indexKroku = (sekcia: string) => {
    const kluc = klucSekcie(sekcia)
    const i = kroky.findIndex((k) => k.klucCennika === kluc)
    if (i >= 0) return i
    // sekcia, ktorú cenník (už) nemá – nový krok na konci
    kroky.push({ id: `c:${kluc}`, nazov: sekcia.trim() || NAZOV_NEZARADENYCH, sekciaId: null, klucCennika: kluc, cennik: [] })
    return kroky.length - 1
  }
  const polozky = vybrane.map((v) => ({ v, krok: indexKroku(v.riadok.polozka.sekcia) }))
  const ops: Operacia[] = [...operacieVymer(doplnene)]
  let sekcie = 0
  for (const i of [...new Set(polozky.map((p) => p.krok))].sort((a, b) => a - b)) {
    const krok = kroky[i] as (typeof kroky)[number]
    if (krok.sekciaId !== null) continue
    const id = noveId()
    const za = sekciaPredKrokom(kroky, i)
    ops.push(za === undefined ? { typ: 'sekcia.pridaj', modul: kod, sekcia: { id, nazov: krok.nazov } } : { typ: 'sekcia.pridaj', modul: kod, sekcia: { id, nazov: krok.nazov }, za })
    krok.sekciaId = id
    sekcie += 1
  }
  const ids: string[] = []
  for (const { v, krok } of polozky) {
    const id = noveId()
    ids.push(id)
    ops.push(...pridajPolozku(kod, (kroky[krok] as (typeof kroky)[number]).sekciaId as string, novaPolozkaZRiadku(v, id)))
  }
  return { operacie: ops, polozky: ids, sekcie }
}

// ---------------------------------------------------------------------------------------------------------------
// Pás zostáv v konfigurátore
// ---------------------------------------------------------------------------------------------------------------

/** Zostava v páse: počet položiek, ktoré cenník konfigurátora ponúka, a či má položku v otvorenom kroku. */
export type ZostavaPasu<Z> = { zostava: Z; pocet: number; vKroku: boolean }

/**
 * Zostavy pre pás nad cenníkom: vždy všetky, ktoré cenník konfigurátora ponúka (aspoň jedna aktívna položka tohto
 * konfigurátora – inak by panel nemal čo pridať); najprv tie s položkou v otvorenom kroku (`klucKroku` = kľúč sekcie
 * cenníka, `null` = krok mimo cenníka), potom ostatné – v oboch skupinách v poradí zo Správy.
 */
export function zostavyPasu<Z extends { polozky: readonly Pick<PolozkaZostavy, 'katalogPolozkaId'>[] }>(
  zostavy: readonly Z[],
  cennik: ReadonlyMap<string, Pick<PolozkaKonfiguratora, 'sekcia'>>,
  klucKroku: string | null,
): ZostavaPasu<Z>[] {
  const out = zostavy.flatMap((zostava): ZostavaPasu<Z>[] => {
    const polozky = zostava.polozky.flatMap((p) => cennik.get(p.katalogPolozkaId) ?? [])
    if (polozky.length === 0) return []
    return [{ zostava, pocet: polozky.length, vKroku: klucKroku !== null && polozky.some((p) => klucSekcie(p.sekcia) === klucKroku) }]
  })
  return [...out.filter((z) => z.vKroku), ...out.filter((z) => !z.vKroku)]
}

/**
 * Krok, ktorý sa po pridaní zostavy otvorí, keď v aktívnom kroku nič nepribudlo: sekcia s najviac pridanými položkami
 * (pri zhode tá, do ktorej šla prvá z nich) – „Maľovanie bytu“ otvorí Práce maliarske, nie krok jediného zakrývania.
 */
export function hlavnaSekcia(sekcie: readonly string[]): string | null {
  const pocty = new Map<string, number>()
  for (const s of sekcie) pocty.set(s, (pocty.get(s) ?? 0) + 1)
  let najlepsia: string | null = null
  for (const [s, n] of pocty) if (najlepsia === null || n > (pocty.get(najlepsia) as number)) najlepsia = s
  return najlepsia
}

// ---------------------------------------------------------------------------------------------------------------
// Uložiť výber ako zostavu
// ---------------------------------------------------------------------------------------------------------------

/** Položka novej zostavy (vstup `ulozVyberAkoZostavu` / `zalozZostavu`). */
export type PolozkaNovejZostavy = { katalogPolozkaId: string; pravidlo: PravidloMnozstva; predvolene: boolean; skupina: string }

/**
 * Výber konfigurátora → položky novej zostavy: iba položky z cenníka tohto konfigurátora (odkaz na aktívnu položku),
 * každá položka cenníka raz (prvý výskyt); aktívna väzba na výmeru → „z výmery“ s koeficientom 1, inak pevné
 * množstvo, bez množstva → ako v cenníku. Vráti aj počet vynechaných (mimo cenníka) a opakovaných.
 */
export function zostavaZVyberu(
  polozky: readonly Pick<Polozka, 'katalogPolozkaId' | 'mnozstvo' | 'vazba' | 'vazbaPrerusena'>[],
  cennik: ReadonlyMap<string, unknown>,
): { polozky: PolozkaNovejZostavy[]; mimoCennika: number; opakovane: number } {
  const out: PolozkaNovejZostavy[] = []
  const videne = new Set<string>()
  let mimoCennika = 0
  let opakovane = 0
  for (const p of polozky) {
    if (p.katalogPolozkaId === null || !cennik.has(p.katalogPolozkaId)) {
      mimoCennika += 1
      continue
    }
    if (videne.has(p.katalogPolozkaId)) {
      opakovane += 1
      continue
    }
    videne.add(p.katalogPolozkaId)
    const pravidlo: PravidloMnozstva =
      p.vazba !== null && !p.vazbaPrerusena
        ? { druh: 'vymera', kod: p.vazba, koeficient: '1' }
        : p.mnozstvo !== null && d(p.mnozstvo).gt(0)
          ? { druh: 'pevne', mnozstvo: p.mnozstvo }
          : { druh: 'cennik' }
    out.push({ katalogPolozkaId: p.katalogPolozkaId, pravidlo, predvolene: true, skupina: '' })
  }
  return { polozky: out, mimoCennika, opakovane }
}
