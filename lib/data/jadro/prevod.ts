/**
 * Prevod doména (`Rozpocet` z lib/kalkulacia) ↔ riadky tabuliek `verzia_rozpoctu`, `modul`, `sekcia`, `polozka`, `vymera`.
 *
 * Čisté funkcie bez DB. Pravidlá:
 * - čísla sú desatinné reťazce v kanonickom tvare („6.493“, nie „6.4930“ – to isté robí lib/operacie); `null` ≠ 0;
 * - presnosť sa nestratí: číslo s viac desatinnými miestami, než má stĺpec `numeric`, je chyba (nie potichu zaokrúhlené);
 * - poradie modulov, sekcií, položiek a výmer je kľúč triedenia; pole položiek je zoradené (sekcia, poradie);
 * - id v doméne = id riadku v DB (UUID). Importér dáva vlastné id („stavba-praca-r25“) – pri zápise sa premapujú.
 * - Modul, výmera a miestnosť nemajú v doméne id, identifikuje ich kód (jedinečný vo verzii).
 * - Voľby dynamického konfigurátora sú v module: `Modul.konfig` ↔ stĺpce `definicia_id` + `volby` (bez `definiciaId`);
 *   tvar sa pri načítaní ustáli (`normalizujKonfig` – jsonb poradie kľúčov nezachová).
 */
import type { Cislo, Miestnost, Modul, Platba, Polozka, Rozpocet, Sekcia, Termin, VypocetMiestnosti, Vymera } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { normalizujKonfig, normalizujVypocet } from '@/lib/operacie/konfig'
import type {
  MiestnostRiadok,
  ModulRiadok,
  NovaMiestnostRiadok,
  NovaPolozkaRiadok,
  NovaSekciaRiadok,
  NovaVymeraRiadok,
  NovyModulRiadok,
  PolozkaRiadok,
  SekciaRiadok,
  VerziaRozpoctuRiadok,
  VymeraRiadok,
} from '@/lib/db/typy'

/** Chyba v dátach, ktoré sa nedajú uložiť bez straty (presnosť, neplatné číslo, chýbajúca sekcia). */
export class ChybaPrevodu extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaPrevodu'
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Čísla
// ---------------------------------------------------------------------------------------------------------------

/** Rozsah stĺpcov `numeric(p, s)` zo schémy (lib/db/schema/spolocne.ts). */
export const STLPCE_CISEL = {
  mnozstvo: { nazov: 'Množstvo', presnost: 14, miest: 3 },
  cenaMj: { nazov: 'Cena MJ', presnost: 14, miest: 4 },
  podiel: { nazov: 'Prirážka alebo rabat', presnost: 14, miest: 10 },
  sadzbaDph: { nazov: 'Sadzba DPH', presnost: 5, miest: 4 },
} as const

export type DruhStlpca = keyof typeof STLPCE_CISEL

/** Kanonický tvar čísla z DB („72.800“ → „72.8“, „0.0000“ → „0“). */
export function kanonicke(x: string): Cislo {
  return cislo(d(x))
}

export function kanonickeN(x: string | null): Cislo | null {
  return x === null ? null : kanonicke(x)
}

/** Overí, že sa číslo zmestí do stĺpca bez straty presnosti, a vráti ho v kanonickom tvare. */
export function doStlpca(x: Cislo, druh: DruhStlpca, kde: string): Cislo {
  const { nazov, presnost, miest } = STLPCE_CISEL[druh]
  let v
  try {
    v = d(x)
  } catch {
    throw new ChybaPrevodu(`${kde}: ${nazov} „${x}“ nie je platné číslo.`)
  }
  if (v.decimalPlaces() > miest) {
    throw new ChybaPrevodu(`${kde}: ${nazov} „${x}“ má viac ako ${miest} desatinných miest – uložením by sa stratila presnosť.`)
  }
  if (v.abs().gte(d('10').pow(presnost - miest))) {
    throw new ChybaPrevodu(`${kde}: ${nazov} „${x}“ je príliš veľké číslo.`)
  }
  return cislo(v)
}

function doStlpcaN(x: Cislo | null, druh: DruhStlpca, kde: string): Cislo | null {
  return x === null ? null : doStlpca(x, druh, kde)
}

function poradieOk(x: number, kde: string): number {
  if (!Number.isFinite(x)) throw new ChybaPrevodu(`${kde}: poradie „${x}“ nie je konečné číslo.`)
  return x
}

// ---------------------------------------------------------------------------------------------------------------
// Riadky → doména
// ---------------------------------------------------------------------------------------------------------------

export type RiadkyVerzie = {
  moduly: ModulRiadok[]
  sekcie: SekciaRiadok[]
  polozky: PolozkaRiadok[]
  vymery: VymeraRiadok[]
  miestnosti: MiestnostRiadok[]
}

export type HlavickaVerzie = Pick<VerziaRozpoctuRiadok, 'sadzbaDph' | 'prenesenieDanovejPovinnosti' | 'verziaRiadku' | 'vypocetMiestnosti'>

/** Stabilné triedenie: kľúč triedenia, pri zhode čas vzniku a id (rovnaké poradie pri každom načítaní). */
function porovnajRiadky(
  a: { poradie: number; vytvorene: Date; id: string },
  b: { poradie: number; vytvorene: Date; id: string },
): number {
  return a.poradie - b.poradie || a.vytvorene.getTime() - b.vytvorene.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export function terminZJson(t: Partial<Termin> | null | undefined): Termin {
  return {
    rezim: t?.rezim === 'datumy' ? 'datumy' : 'dohoda',
    od: t?.od ?? null,
    do: t?.do ?? null,
    text: t?.text ?? '',
  }
}

export function platbyZJson(p: readonly Platba[] | null | undefined): Platba[] {
  return (p ?? []).map((x) => ({ podiel: kanonicke(x.podiel), udalost: x.udalost }))
}

export function sekciaZRiadku(r: SekciaRiadok): Sekcia {
  return { id: r.id, nazov: r.nazov, poradie: r.poradie }
}

export function polozkaZRiadku(r: PolozkaRiadok): Polozka {
  return {
    id: r.id,
    sekciaId: r.sekciaId,
    poradie: r.poradie,
    predmet: r.predmet,
    mj: r.mj,
    vykres: r.vykres,
    dodavatel: r.dodavatel,
    poznamka: r.poznamka,
    internaPoznamka: r.internaPoznamka,
    mnozstvo: kanonickeN(r.mnozstvo),
    vazba: r.vazba,
    vazbaPrerusena: r.vazbaPrerusena,
    nakupMj: kanonickeN(r.nakupMj),
    rezim: r.rezim,
    vlastnaPrirazka: kanonickeN(r.vlastnaPrirazka),
    pevnaCena: kanonickeN(r.pevnaCena),
    cennikovaCena: kanonickeN(r.cennikovaCena),
    rabat: kanonickeN(r.rabat),
    zapocitana: r.zapocitana,
    udaje: { ...r.udaje },
    katalogPolozkaId: r.katalogPolozkaId,
    konfigKluc: r.konfigKluc,
  }
}

export function miestnostZRiadku(r: MiestnostRiadok): Miestnost {
  return {
    kod: r.kod,
    nazov: r.nazov,
    poradie: r.poradie,
    dlzka: kanonickeN(r.dlzka),
    sirka: kanonickeN(r.sirka),
    vyska: kanonickeN(r.vyska),
    dvere: r.dvere,
    okna: r.okna,
    znacky: [...r.znacky],
  }
}

/** Voľby modulu z riadku (`definicia_id` + `volby`); bez revízie null. */
export function konfigZRiadku(r: Pick<ModulRiadok, 'definiciaId' | 'volby'>): KonfigModulu | null {
  if (r.definiciaId === null || r.volby === null) return null
  return normalizujKonfig({ ...(r.volby as Omit<KonfigModulu, 'definiciaId'>), definiciaId: r.definiciaId })
}

/** Konštanty výpočtu plôch z jsonb (chýbajúci kľúč = predvolená hodnota). */
export function vypocetZJson(v: Partial<VypocetMiestnosti> | null | undefined): VypocetMiestnosti {
  return normalizujVypocet({ ...VYCHODZI_VYPOCET_MIESTNOSTI, ...(v ?? {}) })
}

export function vymeraZRiadku(r: VymeraRiadok): Vymera {
  return {
    kod: r.kod,
    nazov: r.nazov,
    mj: r.mj,
    poradie: r.poradie,
    hodnota: kanonickeN(r.hodnota),
    vyraz: r.vyraz,
  }
}

/** Modul (bez sekcií a položiek, tie doplní {@link rozpocetZRiadkov}). */
export function modulZRiadku(r: ModulRiadok, sekcie: Sekcia[] = [], polozky: Polozka[] = []): Modul {
  return {
    kod: r.kod,
    poradie: r.poradie,
    nazov: r.nazov,
    skupina: r.skupina,
    zapnuty: r.zapnuty,
    prirazka: kanonicke(r.prirazka),
    sekcie,
    polozky,
    poznamky: [...r.poznamky],
    termin: terminZJson(r.termin),
    platby: platbyZJson(r.platby),
    konfig: konfigZRiadku(r),
  }
}

/** Riadky jednej verzie → `Rozpocet` (moduly, sekcie, položky a výmery v poradí). */
export function rozpocetZRiadkov(verzia: HlavickaVerzie, riadky: RiadkyVerzie): Rozpocet {
  const sekcieModulu = new Map<string, SekciaRiadok[]>()
  for (const s of riadky.sekcie) sekcieModulu.set(s.modulId, [...(sekcieModulu.get(s.modulId) ?? []), s])
  const polozkyModulu = new Map<string, PolozkaRiadok[]>()
  for (const p of riadky.polozky) polozkyModulu.set(p.modulId, [...(polozkyModulu.get(p.modulId) ?? []), p])

  const moduly = [...riadky.moduly]
    .sort((a, b) => a.poradie - b.poradie || (a.kod < b.kod ? -1 : 1))
    .map((m) => {
      const sekcie = [...(sekcieModulu.get(m.id) ?? [])].sort(porovnajRiadky)
      const indexSekcie = new Map(sekcie.map((s, i) => [s.id, i]))
      const polozky = [...(polozkyModulu.get(m.id) ?? [])].sort(
        (a, b) => (indexSekcie.get(a.sekciaId) ?? 0) - (indexSekcie.get(b.sekciaId) ?? 0) || porovnajRiadky(a, b),
      )
      return modulZRiadku(m, sekcie.map(sekciaZRiadku), polozky.map(polozkaZRiadku))
    })

  return {
    sadzbaDph: kanonicke(verzia.sadzbaDph),
    prenesenieDanovejPovinnosti: verzia.prenesenieDanovejPovinnosti,
    vymery: [...riadky.vymery].sort(porovnajRiadky).map(vymeraZRiadku),
    miestnosti: [...riadky.miestnosti].sort(porovnajRiadky).map(miestnostZRiadku),
    vypocetMiestnosti: vypocetZJson(verzia.vypocetMiestnosti),
    moduly,
  }
}

/** Kľúče entít (rovnaké ako `KlucEntity` v lib/operacie). */
export const klucPolozky = (id: string) => `polozka:${id}`
export const klucSekcie = (id: string) => `sekcia:${id}`
export const klucVymery = (kod: string) => `vymera:${kod}`
export const klucMiestnosti = (kod: string) => `miestnost:${kod}`
export const klucModulu = (kod: string) => `modul:${kod}`
export const KLUC_ROZPOCTU = 'rozpocet'

/**
 * Verzie riadkov pre kontrolu súbežnej úpravy: `polozka:<id>`, `sekcia:<id>`, `vymera:<kod>`, `miestnost:<kod>`,
 * `modul:<kod>`, `rozpocet`.
 */
export function verzieRiadkovZRiadkov(verzia: HlavickaVerzie, riadky: RiadkyVerzie): Record<string, number> {
  const verzie: Record<string, number> = { [KLUC_ROZPOCTU]: verzia.verziaRiadku }
  for (const m of riadky.moduly) verzie[klucModulu(m.kod)] = m.verziaRiadku
  for (const s of riadky.sekcie) verzie[klucSekcie(s.id)] = s.verziaRiadku
  for (const p of riadky.polozky) verzie[klucPolozky(p.id)] = p.verziaRiadku
  for (const v of riadky.vymery) verzie[klucVymery(v.kod)] = v.verziaRiadku
  for (const m of riadky.miestnosti) verzie[klucMiestnosti(m.kod)] = m.verziaRiadku
  return verzie
}

// ---------------------------------------------------------------------------------------------------------------
// Doména → riadky
// ---------------------------------------------------------------------------------------------------------------

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function jeUuid(x: string): boolean {
  return RE_UUID.test(x)
}

export type MoznostiZapisu = {
  /** generátor nových id (testy ho podstrčia); predvolene `crypto.randomUUID()` */
  noveId?: () => string
  /** kto riadky založil (`zmenil_id`) */
  ktoId?: string | null
  /** id domény → katalógová položka (seed) */
  katalog?: ReadonlyMap<string, string>
}

export type RiadkyNaZapis = {
  moduly: (NovyModulRiadok & { id: string })[]
  sekcie: (NovaSekciaRiadok & { id: string })[]
  polozky: (NovaPolozkaRiadok & { id: string })[]
  vymery: (NovaVymeraRiadok & { id: string })[]
  miestnosti: (NovaMiestnostRiadok & { id: string })[]
  /** id položky v doméne (napr. „stavba-praca-r25“) → UUID riadku */
  idPoloziek: Map<string, string>
  /** id sekcie v doméne → UUID riadku */
  idSekcii: Map<string, string>
}

export function modulNaRiadok(m: Modul, verziaId: string, id: string, ktoId: string | null): NovyModulRiadok & { id: string } {
  const kde = `Modul ${m.kod}`
  return {
    id,
    verziaId,
    kod: m.kod,
    poradie: m.poradie,
    nazov: m.nazov,
    skupina: m.skupina,
    zapnuty: m.zapnuty,
    prirazka: doStlpca(m.prirazka, 'podiel', kde),
    poznamky: [...m.poznamky],
    termin: { rezim: m.termin.rezim, od: m.termin.od, do: m.termin.do, text: m.termin.text },
    platby: m.platby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost })),
    ...konfigNaStlpce(m.konfig),
    zmenilId: ktoId,
  }
}

/** `Modul.konfig` → stĺpce `definicia_id` + `volby` (voľby bez `definiciaId`). */
export function konfigNaStlpce(konfig: KonfigModulu | null): { definiciaId: string | null; volby: Record<string, unknown> | null } {
  if (konfig === null) return { definiciaId: null, volby: null }
  const { definiciaId, ...volby } = normalizujKonfig(konfig)
  return { definiciaId, volby }
}

export function miestnostNaRiadok(m: Miestnost, verziaId: string, id: string, ktoId: string | null): NovaMiestnostRiadok & { id: string } {
  const kde = `Miestnosť ${m.kod}`
  return {
    id,
    verziaId,
    kod: m.kod,
    nazov: m.nazov,
    poradie: poradieOk(m.poradie, kde),
    dlzka: doStlpcaN(m.dlzka, 'mnozstvo', kde),
    sirka: doStlpcaN(m.sirka, 'mnozstvo', kde),
    vyska: doStlpcaN(m.vyska, 'mnozstvo', kde),
    dvere: m.dvere,
    okna: m.okna,
    znacky: [...m.znacky],
    zmenilId: ktoId,
  }
}

export function polozkaNaRiadok(
  p: Polozka,
  modulId: string,
  sekciaId: string,
  id: string,
  kluc: string,
  ktoId: string | null,
  /** prepíše odkaz na cenník z domény (seed páruje položky Excelu s katalógom až pri zápise) */
  katalogPolozkaId: string | null = p.katalogPolozkaId,
): NovaPolozkaRiadok & { id: string } {
  const kde = `Položka „${p.predmet || p.id}“`
  return {
    id,
    modulId,
    sekciaId,
    kluc,
    poradie: poradieOk(p.poradie, kde),
    predmet: p.predmet,
    mj: p.mj,
    vykres: p.vykres,
    dodavatel: p.dodavatel,
    poznamka: p.poznamka,
    internaPoznamka: p.internaPoznamka,
    mnozstvo: doStlpcaN(p.mnozstvo, 'mnozstvo', kde),
    vazba: p.vazba,
    vazbaPrerusena: p.vazbaPrerusena,
    nakupMj: doStlpcaN(p.nakupMj, 'cenaMj', kde),
    rezim: p.rezim,
    vlastnaPrirazka: doStlpcaN(p.vlastnaPrirazka, 'podiel', kde),
    pevnaCena: doStlpcaN(p.pevnaCena, 'cenaMj', kde),
    cennikovaCena: doStlpcaN(p.cennikovaCena, 'cenaMj', kde),
    rabat: doStlpcaN(p.rabat, 'podiel', kde),
    zapocitana: p.zapocitana,
    udaje: { ...p.udaje },
    katalogPolozkaId,
    konfigKluc: p.konfigKluc,
    zmenilId: ktoId,
  }
}

export function vymeraNaRiadok(v: Vymera, verziaId: string, id: string, ktoId: string | null): NovaVymeraRiadok & { id: string } {
  const kde = `Výmera ${v.kod}`
  return {
    id,
    verziaId,
    kod: v.kod,
    nazov: v.nazov,
    mj: v.mj,
    poradie: poradieOk(v.poradie, kde),
    hodnota: doStlpcaN(v.hodnota, 'mnozstvo', kde),
    vyraz: v.vyraz,
    zmenilId: ktoId,
  }
}

/**
 * Celý `Rozpocet` → nové riadky jednej verzie (všetky id nové, `kluc` = id). Hlavičku verzie (DPH, prenesenie)
 * zapisuje volajúci do `verzia_rozpoctu`.
 */
export function riadkyZRozpoctu(rozpocet: Rozpocet, verziaId: string, moznosti: MoznostiZapisu = {}): RiadkyNaZapis {
  const noveId = moznosti.noveId ?? (() => crypto.randomUUID())
  const ktoId = moznosti.ktoId ?? null
  const vysledok: RiadkyNaZapis = { moduly: [], sekcie: [], polozky: [], vymery: [], miestnosti: [], idPoloziek: new Map(), idSekcii: new Map() }
  const kody = new Set<string>()

  for (const m of rozpocet.moduly) {
    if (kody.has(m.kod)) throw new ChybaPrevodu(`Modul ${m.kod} je v rozpočte dvakrát.`)
    kody.add(m.kod)
    const modulId = noveId()
    vysledok.moduly.push(modulNaRiadok(m, verziaId, modulId, ktoId))
    const sekcieModulu = new Map<string, string>()
    for (const s of m.sekcie) {
      if (vysledok.idSekcii.has(s.id)) throw new ChybaPrevodu(`Sekcia ${s.id} je v rozpočte dvakrát.`)
      const id = noveId()
      sekcieModulu.set(s.id, id)
      vysledok.idSekcii.set(s.id, id)
      vysledok.sekcie.push({
        id,
        modulId,
        kluc: id,
        nazov: s.nazov,
        poradie: poradieOk(s.poradie, `Sekcia „${s.nazov}“`),
        zmenilId: ktoId,
      })
    }
    for (const p of m.polozky) {
      const sekciaId = sekcieModulu.get(p.sekciaId)
      if (sekciaId === undefined) {
        throw new ChybaPrevodu(`Položka „${p.predmet || p.id}“ odkazuje na sekciu ${p.sekciaId}, ktorá v module ${m.kod} nie je.`)
      }
      if (vysledok.idPoloziek.has(p.id)) throw new ChybaPrevodu(`Položka ${p.id} je v rozpočte dvakrát.`)
      const id = noveId()
      vysledok.idPoloziek.set(p.id, id)
      vysledok.polozky.push(polozkaNaRiadok(p, modulId, sekciaId, id, id, ktoId, moznosti.katalog?.get(p.id) ?? p.katalogPolozkaId))
    }
  }

  const kodyVymer = new Set<string>()
  for (const v of rozpocet.vymery) {
    if (kodyVymer.has(v.kod)) throw new ChybaPrevodu(`Výmera ${v.kod} je v rozpočte dvakrát.`)
    kodyVymer.add(v.kod)
    vysledok.vymery.push(vymeraNaRiadok(v, verziaId, noveId(), ktoId))
  }
  const kodyMiestnosti = new Set<string>()
  for (const m of rozpocet.miestnosti) {
    if (kodyMiestnosti.has(m.kod)) throw new ChybaPrevodu(`Miestnosť ${m.kod} je v rozpočte dvakrát.`)
    kodyMiestnosti.add(m.kod)
    vysledok.miestnosti.push(miestnostNaRiadok(m, verziaId, noveId(), ktoId))
  }
  return vysledok
}

/** Hlavička verzie z rozpočtu (stĺpce `verzia_rozpoctu`). */
export function hlavickaZRozpoctu(rozpocet: Pick<Rozpocet, 'sadzbaDph' | 'prenesenieDanovejPovinnosti' | 'vypocetMiestnosti'>): {
  sadzbaDph: Cislo
  prenesenieDanovejPovinnosti: boolean
  vypocetMiestnosti: VypocetMiestnosti
} {
  return {
    sadzbaDph: doStlpca(rozpocet.sadzbaDph, 'sadzbaDph', 'Rozpočet'),
    prenesenieDanovejPovinnosti: rozpocet.prenesenieDanovejPovinnosti,
    vypocetMiestnosti: vypocetZJson(rozpocet.vypocetMiestnosti),
  }
}
