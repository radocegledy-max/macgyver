/**
 * Správa → Cenník: formuláre panela položky (údaje, nová cena), hromadná zmena cien a import – čisté funkcie.
 * Overujú sa tými istými Zod schémami ako na serveri (lib/sprava/vstupy.ts), takže chyba je pri poli ešte pred
 * odoslaním; serverová hláška sa k poľu priradí podľa textu. Predaj počíta engine (`predajCennika`, lib/cennik).
 */
import { cenaZmenenaOPercento, POLIA_UDAJOV_CENNIKA, predajCennika, type PoleUdajaCennika, type PredajCennika, type RezimCennika, type ZakladCeny } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { cenaBezDph, delitelDph } from '@/lib/kalkulacia/dph-cennika'
import { eur, fcislo, fd, fpr, NB, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { predajPriVlastnejPrirazke } from '@/lib/kalkulacia/konfigurator/ceny'
import { upravitelnePolia } from '@/lib/konfigurator/udaje'
import type { DphImportu, NahladImportuCennika, PolozkaCennika, PredajZoSuboruImportu, RiadokImportuNovy, RozpracovanaZakazka, VysledokImportuCennika, VysledokVrateniaCennika } from '@/lib/sprava/typy'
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
  vlastnaPrirazkaSchema,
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
  /** voľný opis položky (číta ho asistent AI); do zákazky ani ponuky nejde */
  popis: string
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
    popis: p.popis,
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
    popis: '',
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
    popis: f.popis,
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
  for (const k of ['nazov', 'mj', 'kod', 'popis', 'poznamka', 'predvolenaVazba'] as const) {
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
  [/^Popis smie/, 'popis'],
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
  /** zadaná cena (nákup aj cenníková) je s DPH – uloží sa bez DPH (kolo k25 R1); predvolené podľa Nastavení */
  sDph: boolean
}

/**
 * Prázdna nová cena s platnosťou od dnes; druh podľa doterajšieho režimu (cenník s rabatom ostane cenníkom), „s DPH“
 * podľa nastavenia „Cenníkové ceny dodávateľov zadávam“ (kolo k25 R1).
 */
export function prazdnaCena(dnes: string, rezim: RezimCennika = 'inherit', rabat: Cislo | null = null, sDph = false): FormularCeny {
  return { druh: rezim === 'list' ? 'cennik' : 'nakup', nakupMj: '', cennikovaCena: '', rabat: rabat === null ? '' : prirazkaVPoli(rabat), platnostOd: dnes, zdrojPopis: '', sDph }
}

/**
 * Popis ceny „príklad“ zo seedu konfigurátorov (zdroj „ručne“) – rovnaký text ako `POPIS_PRIKLADU_CENY`
 * (lib/data/jadro/definicie.ts, test stráži zhodu); tu bez importu servera (formulár beží v prehliadači).
 */
export const POPIS_CENY_PRIKLADU = 'Príklad z ukážky konfigurátora – overte'

/**
 * Cena je príklad (kolo k17 K4 – nové položky konfigurátorov 06 – 18 a položky bez ceny): štítok „príklad“ v cenníku,
 * aby ju Admin overil a nahradil cenou firmy. Iná cena (aj neskoršia ručná) štítok nemá.
 */
export function jeCenaPrikladu(c: Pick<NonNullable<PolozkaCennika['cena']>, 'zdroj' | 'zdrojPopis'> | null): boolean {
  return c !== null && c.zdroj === 'rucne' && c.zdrojPopis === POPIS_CENY_PRIKLADU
}

export function maCenu(f: FormularCeny): boolean {
  return (f.druh === 'nakup' ? f.nakupMj : f.cennikovaCena).trim() !== ''
}

export function vstupCeny(f: FormularCeny): VstupNovejCeny {
  // „s DPH“ ide na server iba zapnuté – server cenu prepočíta sadzbou z Nastavení (k25 R1)
  const spolocne = { platnostOd: f.platnostOd, zdrojPopis: f.zdrojPopis, ...(f.sDph ? { sDph: true } : {}) }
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

/**
 * Cena zadaná s DPH v rozpísanom formulári (kolo k25 R1): zadaná suma a cena bez DPH, ktorá sa uloží (sadzba DPH
 * z Nastavení, `cenaBezDph` – presnosť cenníka). Bez „s DPH“, bez sadzby alebo neplatné číslo → null.
 */
export function cenaSDphFormulara(f: FormularCeny, sadzba: Cislo | null): { sDph: Cislo; bezDph: Cislo } | null {
  if (!f.sDph || sadzba === null) return null
  const v = cisloZTextu(f.druh === 'nakup' ? f.nakupMj : f.cennikovaCena, 'cena')
  if (!v.ok || v.hodnota === null) return null
  return { sDph: v.hodnota, bezDph: cenaBezDph(v.hodnota, sadzba) }
}

/** Obe ceny (kolo k25 R1): „4,10 € s DPH = 3,33 € bez DPH“. */
export function obeCeny(c: { sDph: Cislo; bezDph: Cislo }): string {
  return `${eur(c.sDph)} s DPH = ${eur(c.bezDph)} bez DPH`
}

/**
 * Dovetok vety pri cene s DPH (kolo k25 R1, ukážka): „(sadzba 23 % z Nastavení firmy, uloží sa 3,3333 €). Ďalej sa
 * ráta s cenou bez DPH.“ – „uloží sa“ iba keď sa cena na 4 miesta líši od zobrazenej na centy.
 */
export function dovetokCenySDph(c: { bezDph: Cislo }, sadzba: Cislo): string {
  const presna = fpr(c.bezDph) === fcislo(c.bezDph, 2, 2) ? '' : `, uloží sa ${fpr(c.bezDph)}${NB}€`
  return `(sadzba ${prirazkaVPoli(sadzba)}${NB}% z Nastavení firmy${presna}). Ďalej sa ráta s cenou bez DPH.`
}

/** Celá veta pri cene s DPH: „4,10 € s DPH = 3,33 € bez DPH (sadzba 23 % z Nastavení firmy, uloží sa 3,3333 €). …“ */
export function vetaCenySDph(c: { sDph: Cislo; bezDph: Cislo }, sadzba: Cislo): string {
  return `${obeCeny(c)} ${dovetokCenySDph(c, sadzba)}`
}

/**
 * Predaj a nákup / MJ z rozpísanej ceny pri prirážke konfigurátora (počíta engine); pri položke s vlastnou prirážkou
 * (`vlastna`) nákup × (1 + vlastná) – nová nákupná cena ju zachová; cena s DPH (k25 R1) sa najprv prepočíta na cenu
 * bez DPH (`sadzba` z Nastavení); konfigurátor s cenou z cenníka dodávateľa ako nákupom (`cennikAkoNakup`, k25 R3) ráta
 * cenník − rabat ako nákup a predaj s prirážkou, ako zákazka; neúplná cena → null.
 */
export function nahladCeny(f: FormularCeny, prirazka: Cislo, vlastna: Cislo | null = null, sadzba: Cislo | null = null, cennikAkoNakup = false): PredajCennika | null {
  const bezDph = (x: Cislo) => (f.sDph && sadzba !== null ? cenaBezDph(x, sadzba) : x)
  if (f.druh === 'nakup') {
    const n = cisloZTextu(f.nakupMj, 'cena')
    if (!n.ok || n.hodnota === null) return null
    return predajPolozkyCennika({ nakupMj: bezDph(n.hodnota), cennikovaCena: null, rabat: null }, { prirazka, vlastnaPrirazka: vlastna })
  }
  const c = cisloZTextu(f.cennikovaCena, 'cena')
  const r = podielZPercent(f.rabat, 100)
  if (!c.ok || c.hodnota === null || !r.ok) return null
  return predajCennika({ nakupMj: null, cennikovaCena: bezDph(c.hodnota), rabat: r.hodnota }, prirazka, cennikAkoNakup)
}

// ---------------------------------------------------------------------------------------------------------------
// Vlastná prirážka položky (konfigurátor s predajom z cenníka – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1 bod 11)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Predaj a nákup / MJ ceny položky: pri vlastnej prirážke (konfigurátor s predajom z cenníka) nákup × (1 + vlastná) –
 * nie pri cenníkovej cene ani bez nákupu; inak pri prirážke konfigurátora (engine). Platná cena, budúca aj história.
 */
export function predajPolozkyCennika(c: ZakladCeny | null, p: Pick<PolozkaCennika, 'prirazka' | 'vlastnaPrirazka'>): PredajCennika {
  const zaklad = predajCennika(c, p.prirazka)
  const vlastny = c && p.vlastnaPrirazka != null ? predajPriVlastnejPrirazke(c, p.vlastnaPrirazka) : null
  return vlastny === null ? zaklad : { ...zaklad, predajMj: vlastny }
}

/** Cena sa ráta vlastnou prirážkou položky (vlastná je a cena má nákup bez cenníkovej ceny). */
export function maVlastnuPrirazku(c: ZakladCeny | null, p: Pick<PolozkaCennika, 'vlastnaPrirazka'>): boolean {
  return c !== null && p.vlastnaPrirazka != null && predajPriVlastnejPrirazke(c, p.vlastnaPrirazka) !== null
}

/** Pole „Prirážka“: podľa konfigurátora, alebo vlastná v % (text tak, ako ho Admin píše). */
export type FormularPrirazky = { vlastna: boolean; percento: string }

export function formularPrirazky(p: Pick<PolozkaCennika, 'vlastnaPrirazka'>): FormularPrirazky {
  return p.vlastnaPrirazka == null ? { vlastna: false, percento: '' } : { vlastna: true, percento: prirazkaVPoli(p.vlastnaPrirazka) }
}

/** Hodnota do `upravPolozkuCennika` (`vlastnaPrirazka` – prázdne = podľa konfigurátora). */
export function vstupPrirazky(f: FormularPrirazky): string {
  return f.vlastna ? f.percento : ''
}

/** Chyba poľa vlastnej prirážky (tá istá schéma ako server); vlastná bez čísla = „Doplňte prirážku“. */
export function chybaPrirazky(f: FormularPrirazky): string | null {
  if (!f.vlastna) return null
  if (f.percento.trim() === '') return 'Doplňte vlastnú prirážku v %, napríklad „38“ – alebo zvoľte „Podľa konfigurátora“.'
  const v = vlastnaPrirazkaSchema.safeParse(f.percento)
  return v.success ? null : (v.error.issues[0]?.message ?? 'Neplatná prirážka.')
}

/** Podiel vlastnej prirážky z formulára (null = podľa konfigurátora alebo neplatné číslo). */
export function podielPrirazky(f: FormularPrirazky): Cislo | null {
  if (!f.vlastna) return null
  const v = vlastnaPrirazkaSchema.safeParse(f.percento)
  return v.success ? v.data : null
}

/** Zmenil sa formulár prirážky oproti položke (číselne – „38“ = „38,0“). */
export function zmenenaPrirazka(f: FormularPrirazky, p: Pick<PolozkaCennika, 'vlastnaPrirazka'>): boolean {
  if (f.vlastna !== (p.vlastnaPrirazka != null)) return true
  if (!f.vlastna || p.vlastnaPrirazka == null) return false
  // pole ukazuje prirážku na 2 miesta (laminát „29,87“ z 0,2987137302) – nedotknutý text nie je zmena, inak by
  // „Uložiť prirážku“ bez úpravy posunulo predajnú cenu (21,7080 → 21,7078)
  if (f.percento.trim() === prirazkaVPoli(p.vlastnaPrirazka)) return false
  const x = podielPrirazky(f)
  return x === null || !d(x).eq(d(p.vlastnaPrirazka))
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
        ? { nazov: prva.nazov, mj: prva.mj, stara: prva.cena, nova, predajStary: prva.predajMj, predajNovy: predajPolozkyCennika(nova, prva).predajMj }
        : null,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------------------------

export type NovyDodavatelImportu = NahladImportuCennika['noviDodavatelia'][number]

/** Noví dodávatelia z náhľadu importu podľa názvu (slovenské poradie) – použitie importu ich založí. */
export function noviDodavateliaImportu(n: Pick<NahladImportuCennika, 'noviDodavatelia'>): NovyDodavatelImportu[] {
  return [...(n.noviDodavatelia ?? [])].sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))
}

/**
 * Počty náhľadu pri zvolených premenovaniach (kolo k21 B9): zvolený pár nie je nová položka, ale zmenená (premenovaná)
 * existujúca. Bez voľby ako doteraz.
 */
export function poctyNahladuImportu(n: Pick<NahladImportuCennika, 'nove' | 'zmenene' | 'premenovania'>, zvolene: ReadonlySet<number>): { nove: number; zmenene: number } {
  const pocet = (n.premenovania ?? []).filter((p) => zvolene.has(p.riadok)).length
  return { nove: n.nove.length - pocet, zmenene: n.zmenene.length + pocet }
}

/** Súhrn výsledku importu jednou vetou. */
export function textVysledkuImportu(v: VysledokImportuCennika): string {
  const casti: string[] = []
  if (v.nove > 0) casti.push(plural(v.nove, 'nová položka', 'nové položky', 'nových položiek'))
  if ((v.premenovane ?? 0) > 0) casti.push(plural(v.premenovane, 'premenovaná položka', 'premenované položky', 'premenovaných položiek'))
  if (v.zmenene > 0) casti.push(plural(v.zmenene, 'zmenená položka', 'zmenené položky', 'zmenených položiek'))
  if (v.noveCeny > 0) casti.push(plural(v.noveCeny, 'nová cena', 'nové ceny', 'nových cien'))
  if (v.noviDodavatelia > 0) casti.push(plural(v.noviDodavatelia, 'nový dodávateľ', 'noví dodávatelia', 'nových dodávateľov'))
  const hlavna = casti.length > 0 ? `Import je hotový: ${casti.join(', ')}.` : 'Import je hotový, v cenníku sa nič nezmenilo.'
  const chybne = v.chybne > 0 ? ` ${plural(v.chybne, 'chybný riadok sa preskočil', 'chybné riadky sa preskočili', 'chybných riadkov sa preskočilo')}.` : ''
  return hlavna + chybne
}

/** „Bez zmeny: 1 položka – ostane, ako je.“ / „424 položiek – ostanú, ako sú.“ (sloveso podľa čísla – kolo k23 b-C7). */
export function textBezZmeny(pocet: number): string {
  return `Bez zmeny: ${plural(pocet, 'položka', 'položky', 'položiek')} – ${pocet === 1 ? 'ostane, ako je' : 'ostanú, ako sú'}.`
}

/** Ukážkové riadky vzoru, ktoré import vynechá (kolo k23 b-C6); žiadne → null. */
export function vetaUkazok(ukazky: readonly { nazov: string }[] | undefined): string | null {
  if (!ukazky || ukazky.length === 0) return null
  return `Toto sú ukážkové riadky zo vzoru – nepridajú sa: ${ukazky.map((u) => u.nazov).join(', ')}.`
}

const eurImportu = (x: Cislo) => `${fpr(x)}${NB}€`

/**
 * Stĺpec „Predaj / MJ“ sa neimportuje (kolo k23 b-B1): „Predaj sa počíta z nákupu a prirážky – stĺpec Predaj / MJ sa
 * neimportuje (Plastové okno 2-krídlové: v súbore 650,00 €, bude 638,40 €).“ – najviac 3 riadky, ďalšie počtom.
 */
export function vetaPredajaZoSuboru(riadky: readonly PredajZoSuboruImportu[] | undefined): string | null {
  if (!riadky || riadky.length === 0) return null
  const MAX = 3
  const priklady = riadky.slice(0, MAX).map((r) => `${r.nazov}: v súbore ${eurImportu(r.vSubore)}, bude ${r.bude === null ? 'bez ceny' : eurImportu(r.bude)}`)
  const dalsie = riadky.length > MAX ? ` a ${plural(riadky.length - MAX, 'ďalší riadok', 'ďalšie riadky', 'ďalších riadkov')}` : ''
  return `Predaj sa počíta z nákupu a prirážky – stĺpec Predaj / MJ sa neimportuje (${priklady.join('; ')}${dalsie}).`
}

/**
 * Ceny s DPH v náhľade importu (kolo k25 R1): „2 riadky majú ceny s DPH – uložia sa bez DPH (÷ 1,23): Baumit Estrich:
 * 4,10 € s DPH = 3,33 € bez DPH; …“ – obe ceny pri prvých riadkoch, ďalšie počtom. Export z aplikácie (voľba „s DPH“ sa
 * neuplatní) to povie; bez riadkov s DPH → null.
 */
export function vetaDphImportu(dph: DphImportu | undefined): string | null {
  if (!dph) return null
  if (dph.zExportu) return 'Súbor je export z aplikácie – ceny v ňom sú bez DPH a neprepočítajú sa.'
  if (dph.pocet === 0) return null
  const priklady = dph.priklady.map((p) => `${p.nazov}: ${eur(p.sDph)} s DPH = ${eur(p.bezDph)} bez DPH`)
  const dalsie = dph.pocet > dph.priklady.length ? ` a ${plural(dph.pocet - dph.priklady.length, 'ďalší riadok', 'ďalšie riadky', 'ďalších riadkov')}` : ''
  return `${plural(dph.pocet, 'riadok má', 'riadky majú', 'riadkov má')} ceny s DPH – uložia sa bez DPH (÷${NB}${fcislo(delitelDph(dph.sadzba), 2, 4)}): ${priklady.join('; ')}${dalsie}.`
}

/**
 * Nová položka s budúcim „Platí od“ v náhľade importu (kolo k24 b-B5): „Od 1. 1. 2027: nákup 216,39 €, predaj
 * 245,90 € – dovtedy bez ceny.“ Peniaze na 2 miesta (nákup po rabate a predaj z lib/kalkulacia – server).
 */
export function vetaBuducejCeny(b: NonNullable<RiadokImportuNovy['buduca']>): string {
  return `Od ${fd(b.platnostOd)}: nákup ${eur(b.nakupMj)}, predaj ${eur(b.predajMj)} – dovtedy bez ceny.`
}

/** Rozpracovaná zákazka slovom: „P5b O v2“ (prvá verzia bez čísla – kolo k23 b-B4). */
export function nazovRozpracovanej(z: Pick<RozpracovanaZakazka, 'nazov' | 'verzia'>): string {
  return z.verzia > 1 ? `${z.nazov} v${z.verzia}` : z.nazov
}

/** Najviac 5 zákaziek menom, ďalšie počtom (aj údaje firmy – kolo k24 b-C8). */
export function zoznamZakaziek(z: readonly RozpracovanaZakazka[]): string {
  const MAX = 5
  const mena = z.slice(0, MAX).map(nazovRozpracovanej).join(', ')
  return z.length > MAX ? `${mena} a ${plural(z.length - MAX, 'ďalšia', 'ďalšie', 'ďalších')}` : mena
}

/**
 * Koho sa zmena cenníka týka (kolo k23 b-B4): „Položky sú v 2 rozpracovaných zákazkách: P5b R, P5b O v2 – tie si
 * doterajšie ceny nechajú, kým ich rozpočtár nenačíta.“; žiadna → null. `jedna` = zmena jednej položky (uloženie ceny).
 */
export function vetaRozpracovanych(z: readonly RozpracovanaZakazka[] | undefined, jedna = false): string | null {
  if (!z || z.length === 0) return null
  const kde = z.length === 1 ? 'v 1 rozpracovanej zákazke' : `v ${z.length} rozpracovaných zákazkách`
  const nechaju = z.length === 1 ? 'tá si' : 'tie si'
  const ceny = jedna ? 'doterajšiu cenu' : 'doterajšie ceny'
  return `${jedna ? 'Položka je' : 'Položky sú'} ${kde}: ${zoznamZakaziek(z)} – ${nechaju} ${ceny} ${z.length === 1 ? 'nechá' : 'nechajú'}, kým ${jedna ? 'ju' : 'ich'} rozpočtár nenačíta.`
}

/**
 * Výsledok „Vrátiť“ (kolo k23 b-B4): čo sa vrátilo jednou vetou a ktoré rozpracované zákazky si novú cenu medzitým
 * načítali (majú snímku – nechajú si ju). `co` = čo sa vracia (import, cena, prirážka).
 */
export function textVratenia(v: VysledokVrateniaCennika, co: 'import' | 'cena' | 'prirazka'): string {
  const nic = v.ceny + v.polozky + v.nove + v.archivovane + v.dodavatelia === 0
  const hlavna = nic
    ? 'Nie je čo vrátiť – zmena už je vrátená.'
    : co === 'import'
      ? 'Import je vrátený – cenník je ako pred ním.'
      : co === 'cena'
        ? 'Nová cena je vrátená – platí doterajšia.'
        : 'Prirážka je vrátená – platí doterajšia.'
  const casti: string[] = [hlavna]
  if (v.archivovane > 0) casti.push(`${plural(v.archivovane, 'nová položka je', 'nové položky sú', 'nových položiek je')} už v zákazke – ${v.archivovane === 1 ? 'ostala archivovaná' : 'ostali archivované'}.`)
  if (v.ostali > 0) casti.push(`${plural(v.ostali, 'zmena ostala', 'zmeny ostali', 'zmien ostalo')} – položky ste medzitým upravili.`)
  if (v.nacitali.length > 0) {
    casti.push(`${zoznamZakaziek(v.nacitali)} ${v.nacitali.length === 1 ? 'si novú cenu medzitým načítala a nechá' : 'si novú cenu medzitým načítali a nechajú'} si ju.`)
  }
  return casti.map((c) => c.charAt(0).toLocaleUpperCase('sk') + c.slice(1)).join(' ')
}
