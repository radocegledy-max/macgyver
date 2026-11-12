/**
 * Správa → Cenník: formuláre panela položky (údaje, nová cena), hromadná zmena cien a import – čisté funkcie.
 * Overujú sa tými istými Zod schémami ako na serveri (lib/sprava/vstupy.ts), takže chyba je pri poli ešte pred
 * odoslaním; serverová hláška sa k poľu priradí podľa textu. Predaj počíta engine (`predajCennika`, lib/cennik).
 */
import { cenaZmenenaOPercento, POLIA_UDAJOV_CENNIKA, predajCennika, type PoleUdajaCennika, type PredajCennika, type RezimCennika, type ZakladCeny } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { upravitelnePolia } from '@/lib/konfigurator/udaje'
import type { NahladImportuCennika, PolozkaCennika, VysledokImportuCennika } from '@/lib/sprava/typy'
import {
  cisloZTextu,
  novaCenaSchema,
  podielZPercent,
  polozkaCennikaSchema,
  zmenaCienSchema,
  zmenyPolozkyCennikaSchema,
  type VstupNovejCeny,
  type VstupPolozkyCennika,
  type VstupZmienPolozkyCennika,
} from '@/lib/sprava/vstupy'

/** Chyby formulára: pole (`nazov`, `udaje.vyrobca`, `cena.nakupMj`, `cena`) → slovenská hláška. */
export type ChybyFormulara = Partial<Record<string, string>>

type Problem = { path: readonly PropertyKey[]; message: string }

/** Prvá hláška pre každé pole (cesta Zod spojená bodkou; chyba celého objektu = '_'). */
export function chybyZProblemov(problemy: readonly Problem[]): ChybyFormulara {
  const out: ChybyFormulara = {}
  for (const p of problemy) {
    const kluc = p.path.map(String).join('.') || '_'
    out[kluc] ??= p.message
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Údaje položky
// ---------------------------------------------------------------------------------------------------------------

export type FormularPolozky = {
  nazov: string
  modulKod: string
  sekcia: string
  mj: string
  kod: string
  /** '' = bez dodávateľa */
  dodavatelId: string
  predvoleneMnozstvo: string
  predvolenaVazba: string
  poznamka: string
  udaje: Partial<Record<PoleUdajaCennika, string>>
}

export function formularZPolozky(p: PolozkaCennika): FormularPolozky {
  const udaje: Partial<Record<PoleUdajaCennika, string>> = {}
  for (const pole of POLIA_UDAJOV_CENNIKA) if (p.udaje[pole]) udaje[pole] = p.udaje[pole]
  return {
    nazov: p.nazov,
    modulKod: p.modulKod ?? '',
    sekcia: p.sekcia.trim(),
    mj: p.mj,
    kod: p.kod ?? '',
    dodavatelId: p.dodavatel?.id ?? '',
    predvoleneMnozstvo: p.predvoleneMnozstvo === null ? '' : fcislo(p.predvoleneMnozstvo, 0, 3),
    predvolenaVazba: p.predvolenaVazba ?? '',
    poznamka: p.poznamka,
    udaje,
  }
}

/** Formulár novej položky; konfigurátor a sekcia podľa zvoleného filtra. */
export function prazdnyFormular(modulKod: string | null, sekcia: string | null): FormularPolozky {
  return {
    nazov: '',
    modulKod: modulKod ?? '',
    sekcia: sekcia ?? '',
    mj: '',
    kod: '',
    dodavatelId: '',
    predvoleneMnozstvo: '',
    predvolenaVazba: '',
    poznamka: '',
    udaje: {},
  }
}

/** Polia údajov vo formulári: polia konfigurátora (bez miestnosti – tá patrí zákazke) a k nim vyplnené mimo neho. */
export function poliaUdajovFormulara(f: Pick<FormularPolozky, 'modulKod' | 'udaje'>): PoleUdajaCennika[] {
  const vyplnene: Record<string, string> = {}
  for (const [k, v] of Object.entries(f.udaje)) if (v?.trim()) vyplnene[k] = v
  return upravitelnePolia(f.modulKod, vyplnene).filter((p): p is PoleUdajaCennika => (POLIA_UDAJOV_CENNIKA as readonly string[]).includes(p))
}

function udajeZFormulara(f: FormularPolozky): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pole of POLIA_UDAJOV_CENNIKA) {
    const v = f.udaje[pole]?.trim()
    if (v) out[pole] = v
  }
  return out
}

/** Vstup `zalozPolozkuCennika` z formulára (s cenou, ak je vyplnená). */
export function vstupNovejPolozky(f: FormularPolozky, cena: FormularCeny | null): VstupPolozkyCennika {
  return {
    nazov: f.nazov,
    modulKod: f.modulKod,
    sekcia: f.sekcia,
    mj: f.mj,
    kod: f.kod,
    udaje: udajeZFormulara(f),
    predvoleneMnozstvo: f.predvoleneMnozstvo,
    predvolenaVazba: f.predvolenaVazba,
    poznamka: f.poznamka,
    dodavatelId: f.dodavatelId || null,
    ...(cena && maCenu(cena) ? { cena: vstupCeny(cena) } : {}),
  }
}

const rovnakeMnozstvo = (a: string, b: string) => {
  const x = cisloZTextu(a, 'mnozstvo')
  const y = cisloZTextu(b, 'mnozstvo')
  if (!x.ok || !y.ok) return a.trim() === b.trim()
  return x.hodnota === null || y.hodnota === null ? x.hodnota === y.hodnota : d(x.hodnota).eq(d(y.hodnota))
}

const rovnakeUdaje = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a).sort()
  const kb = Object.keys(b).sort()
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k])
}

/** Iba polia, ktoré sa naozaj zmenili (vstup `upravPolozkuCennika`); bez zmeny = prázdny objekt. */
export function zmenyFormulara(povodny: FormularPolozky, novy: FormularPolozky): VstupZmienPolozkyCennika {
  const z: VstupZmienPolozkyCennika = {}
  for (const k of ['nazov', 'mj', 'kod', 'poznamka', 'predvolenaVazba'] as const) {
    if (povodny[k].trim() !== novy[k].trim()) z[k] = novy[k]
  }
  if (povodny.modulKod !== novy.modulKod) z.modulKod = novy.modulKod
  if (povodny.sekcia.trim() !== novy.sekcia.trim()) z.sekcia = novy.sekcia
  if (povodny.dodavatelId !== novy.dodavatelId) z.dodavatelId = novy.dodavatelId || null
  if (!rovnakeMnozstvo(povodny.predvoleneMnozstvo, novy.predvoleneMnozstvo)) z.predvoleneMnozstvo = novy.predvoleneMnozstvo
  const udaje = udajeZFormulara(novy)
  if (!rovnakeUdaje(udajeZFormulara(povodny), udaje)) z.udaje = udaje
  return z
}

/** Chyby novej položky pri poliach (rovnaká schéma ako server). */
export function chybyNovejPolozky(f: FormularPolozky, cena: FormularCeny | null): ChybyFormulara {
  const v = polozkaCennikaSchema.safeParse(vstupNovejPolozky(f, cena))
  return v.success ? {} : chybyZProblemov(v.error.issues)
}

/** Chyby úpravy pri poliach; prázdna zmena nie je chyba (obrazovka ju neodošle). */
export function chybyZmien(z: VstupZmienPolozkyCennika): ChybyFormulara {
  if (Object.keys(z).length === 0) return {}
  const v = zmenyPolozkyCennikaSchema.safeParse(z)
  return v.success ? {} : chybyZProblemov(v.error.issues)
}

const POLIA_HLASOK: readonly [RegExp, string][] = [
  [/^Kód/, 'kod'],
  [/názov položky|^Názov/i, 'nazov'],
  [/^Predvolené množstvo/, 'predvoleneMnozstvo'],
  [/^Väzba/, 'predvolenaVazba'],
  [/^Dodávateľ/, 'dodavatelId'],
  [/^Sekcia/, 'sekcia'],
  [/^MJ/, 'mj'],
  [/^Poznámka/, 'poznamka'],
  [/konfigurátor/i, 'modulKod'],
  [/^Nákup/, 'cena.nakupMj'],
  [/^Cenníková cena/, 'cena.cennikovaCena'],
  [/^Rabat/, 'cena.rabat'],
  [/^Dátum platnosti/, 'cena.platnostOd'],
  [/^Popis zdroja/, 'cena.zdrojPopis'],
]

/** Pole, ku ktorému patrí hláška servera (napr. „Kód „X“ už má položka …“ → kod); inak null = hláška nad formulárom. */
export function poleHlaskyServera(sprava: string): string | null {
  return POLIA_HLASOK.find(([re]) => re.test(sprava))?.[1] ?? null
}

// ---------------------------------------------------------------------------------------------------------------
// Nová cena
// ---------------------------------------------------------------------------------------------------------------

/** Nákup / MJ priamo, alebo cenníková cena s rabatom (nákup = cenník × (1 − rabat)). */
export type DruhCeny = 'nakup' | 'cennik'

export type FormularCeny = {
  druh: DruhCeny
  nakupMj: string
  cennikovaCena: string
  /** v percentách */
  rabat: string
  /** `YYYY-MM-DD` (pole dátumu) */
  platnostOd: string
  zdrojPopis: string
}

/** Prázdna nová cena s platnosťou od dnes; druh podľa doterajšieho režimu (cenník s rabatom ostane cenníkom). */
export function prazdnaCena(dnes: string, rezim: RezimCennika = 'inherit', rabat: Cislo | null = null): FormularCeny {
  return { druh: rezim === 'list' ? 'cennik' : 'nakup', nakupMj: '', cennikovaCena: '', rabat: rabat === null ? '' : prirazkaVPoli(rabat), platnostOd: dnes, zdrojPopis: '' }
}

export function maCenu(f: FormularCeny): boolean {
  return (f.druh === 'nakup' ? f.nakupMj : f.cennikovaCena).trim() !== ''
}

export function vstupCeny(f: FormularCeny): VstupNovejCeny {
  const spolocne = { platnostOd: f.platnostOd, zdrojPopis: f.zdrojPopis }
  return f.druh === 'nakup' ? { ...spolocne, nakupMj: f.nakupMj } : { ...spolocne, cennikovaCena: f.cennikovaCena, rabat: f.rabat }
}

/** Chyby novej ceny pri poliach; „zadajte nákup alebo cenník“ patrí k poľu zvoleného druhu. */
export function chybyCeny(f: FormularCeny): ChybyFormulara {
  const v = novaCenaSchema.safeParse(vstupCeny(f))
  if (v.success) return {}
  const chyby = chybyZProblemov(v.error.issues)
  if (chyby._) {
    const pole = /dátum/i.test(chyby._) ? 'platnostOd' : f.druh === 'nakup' ? 'nakupMj' : 'cennikovaCena'
    chyby[pole] ??= chyby._
    delete chyby._
  }
  return chyby
}

/** Predaj a nákup / MJ z rozpísanej ceny pri prirážke konfigurátora (počíta engine); neúplná cena → null. */
export function nahladCeny(f: FormularCeny, prirazka: Cislo): PredajCennika | null {
  if (f.druh === 'nakup') {
    const n = cisloZTextu(f.nakupMj, 'cena')
    if (!n.ok || n.hodnota === null) return null
    return predajCennika({ nakupMj: n.hodnota, cennikovaCena: null, rabat: null }, prirazka)
  }
  const c = cisloZTextu(f.cennikovaCena, 'cena')
  const r = podielZPercent(f.rabat, 100)
  if (!c.ok || c.hodnota === null || !r.ok) return null
  return predajCennika({ nakupMj: null, cennikovaCena: c.hodnota, rabat: r.hodnota }, prirazka)
}

// ---------------------------------------------------------------------------------------------------------------
// Hromadná zmena cien
// ---------------------------------------------------------------------------------------------------------------

export type PrikladZmenyCien = {
  nazov: string
  mj: string
  stara: ZakladCeny
  nova: ZakladCeny
  predajStary: Cislo | null
  predajNovy: Cislo | null
}

export type NahladZmenyCien =
  | { ok: false; chyba: string }
  | { ok: true; percento: Cislo; sCenou: number; bezCeny: number; priklad: PrikladZmenyCien | null }

/** Pred potvrdením: koľkých položiek sa zmena týka, koľko sa preskočí (bez ceny) a príklad stará → nová cena. */
export function nahladZmenyCien(vybrane: readonly PolozkaCennika[], percento: string): NahladZmenyCien {
  const v = zmenaCienSchema.shape.percento.safeParse(percento)
  if (!v.success) return { ok: false, chyba: v.error.issues[0]?.message ?? 'Zadajte percento.' }
  const sCenou = vybrane.filter((p) => p.cena !== null && (p.cena.nakupMj !== null || p.cena.cennikovaCena !== null))
  const prva = sCenou[0]
  const nova = prva?.cena ? cenaZmenenaOPercento(prva.cena, v.data) : null
  return {
    ok: true,
    percento: v.data,
    sCenou: sCenou.length,
    bezCeny: vybrane.length - sCenou.length,
    priklad:
      prva?.cena && nova
        ? { nazov: prva.nazov, mj: prva.mj, stara: prva.cena, nova, predajStary: prva.predajMj, predajNovy: predajCennika(nova, prva.prirazka).predajMj }
        : null,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------------------------

export type NovyDodavatelImportu = { nazov: string; pocetRiadkov: number }

/**
 * Noví dodávatelia z náhľadu importu (`noviDodavatelia: { nazov, pocetRiadkov }[]`); staršia dátová vrstva ich nemá
 * – potom prázdne. Číta sa tolerantne, aby obrazovka fungovala pred aj po rozšírení náhľadu.
 */
export function noviDodavateliaImportu(n: NahladImportuCennika): NovyDodavatelImportu[] {
  const x = (n as { noviDodavatelia?: unknown }).noviDodavatelia
  if (!Array.isArray(x)) return []
  return x.flatMap((v: unknown): NovyDodavatelImportu[] => {
    if (typeof v === 'string') return [{ nazov: v, pocetRiadkov: 0 }]
    if (v && typeof v === 'object' && typeof (v as { nazov?: unknown }).nazov === 'string') {
      const pocet = (v as { pocetRiadkov?: unknown }).pocetRiadkov
      return [{ nazov: (v as { nazov: string }).nazov, pocetRiadkov: typeof pocet === 'number' ? pocet : 0 }]
    }
    return []
  })
}

/** Súhrn výsledku importu jednou vetou. */
export function textVysledkuImportu(v: VysledokImportuCennika): string {
  const casti: string[] = []
  if (v.nove > 0) casti.push(plural(v.nove, 'nová položka', 'nové položky', 'nových položiek'))
  if (v.zmenene > 0) casti.push(plural(v.zmenene, 'zmenená položka', 'zmenené položky', 'zmenených položiek'))
  if (v.noveCeny > 0) casti.push(plural(v.noveCeny, 'nová cena', 'nové ceny', 'nových cien'))
  const dodavatelia = (v as { noviDodavatelia?: unknown }).noviDodavatelia
  if (typeof dodavatelia === 'number' && dodavatelia > 0) casti.push(plural(dodavatelia, 'nový dodávateľ', 'noví dodávatelia', 'nových dodávateľov'))
  const hlavna = casti.length > 0 ? `Import je hotový: ${casti.join(', ')}.` : 'Import je hotový, v cenníku sa nič nezmenilo.'
  const chybne = v.chybne > 0 ? ` ${plural(v.chybne, 'chybný riadok sa preskočil', 'chybné riadky sa preskočili', 'chybných riadkov sa preskočilo')}.` : ''
  return hlavna + chybne
}
