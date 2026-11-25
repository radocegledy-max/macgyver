/**
 * Ľudské texty editora definície v Správe: názvy druhov (zdroj množstva, veličiny, typy parametrov, pravidlá
 * súčastí, výber miestností) a vety o podmienkach („keď Farba je Farebná a Rozsah je Jedna stena“). Čisté funkcie –
 * nič nepočítajú, iba opisujú dáta definície.
 */
import { fcislo, plural } from '@/lib/kalkulacia/format'
import type {
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  NavrhMnozstva,
  Parameter,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloSucasti,
  VelicinaMiestnosti,
  VyberMiestnosti,
  ZdrojMnozstva,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { TypParametra } from './upravy'
import { vsetkyDlazdice } from './upravy'

export const ZDROJE_MNOZSTVA: readonly { druh: ZdrojMnozstva['druh']; nazov: string; popis: string }[] = [
  { druh: 'miestnosti', nazov: 'Z miestností', popis: 'Plocha alebo obvod vybraných miestností zákazky.' },
  { druh: 'kusy', nazov: 'Kusy', popis: 'Počítadlo − 1 + (parapety, dvere).' },
  { druh: 'vypinac', nazov: 'Áno / nie', popis: 'Jedna položka, keď je dlaždica zapnutá (doprava a odvoz).' },
  { druh: 'rozmer', nazov: 'Dĺžka × výška', popis: 'Rozmer steny alebo priečky v metroch.' },
  { druh: 'rucne', nazov: 'Zadané číslo', popis: 'Množstvo, ktoré rozpočtár napíše (lišty, Jolly hrana).' },
  { druh: 'odvodene', nazov: 'Z inej dlaždice', popis: 'Obvod miestností, v ktorých je iná dlaždica (silikón pri obklade).' },
]

export const VELICINY: readonly { velicina: VelicinaMiestnosti; nazov: string; popis: string }[] = [
  { velicina: 'podlaha', nazov: 'Podlaha', popis: 'dĺžka × šírka' },
  { velicina: 'strop', nazov: 'Strop', popis: 'ako podlaha' },
  { velicina: 'steny', nazov: 'Steny', popis: 'obvod × výška bez dverí a okien' },
  { velicina: 'obvod', nazov: 'Obvod', popis: '2 × (dĺžka + šírka)' },
  { velicina: 'obvodBezDveri', nazov: 'Obvod bez dverí', popis: 'na sokel a lišty' },
  { velicina: 'obkladStien', nazov: 'Obklad stien do výšky', popis: 'potrebuje parameter Výška' },
  { velicina: 'jednaStena', nazov: 'Jedna stena', popis: 'potrebuje parameter Číslo (dĺžka steny)' },
]

export const TYPY_PARAMETROV: readonly { typ: TypParametra; nazov: string; popis: string }[] = [
  { typ: 'cena', nazov: 'Voľby s cenou', popis: 'Každá voľba môže mať položku cenníka (formát, typ, hrúbka).' },
  { typ: 'priplatok', nazov: 'Príplatok v %', popis: 'Voľby zvýšia cenu hlavného riadku (kladenie diagonálne +15 %).' },
  { typ: 'vyska', nazov: 'Výška', popis: 'Výška obkladu – po strop alebo do zadanej výšky.' },
  { typ: 'info', nazov: 'Voľby bez ceny', popis: 'Iba do názvu a podmienok (rozsah, steny / stropy).' },
  { typ: 'prepinac', nazov: 'Zaškrtnutie', popis: 'Áno / nie („aj stropy“).' },
  { typ: 'cislo', nazov: 'Číslo', popis: 'Napríklad dĺžka steny.' },
  { typ: 'text', nazov: 'Text', popis: 'Napríklad odtieň farby.' },
  { typ: 'farba', nazov: 'Farba vzorky', popis: 'Iba ukážka farby v rozpočte naživo.' },
]

export const PRAVIDLA_SUCASTI: readonly { druh: PravidloSucasti['druh']; nazov: string }[] = [
  { druh: 'hlavne', nazov: 'Rovnaké ako hlavné množstvo' },
  { druh: 'cleny', nazov: 'Časť hlavného množstva' },
  { druh: 'miestnosti', nazov: 'Z vybraných miestností' },
  { druh: 'pocetMiestnosti', nazov: 'Počet miestností × koeficient' },
  { druh: 'pevne', nazov: 'Pevné množstvo' },
]

export const VYBERY_MIESTNOSTI: readonly { druh: VyberMiestnosti['druh']; nazov: string }[] = [
  { druh: 'vsetky', nazov: 'Všetky miestnosti' },
  { druh: 'soZnackou', nazov: 'Miestnosti so značkou' },
  { druh: 'bezZnaciek', nazov: 'Miestnosti bez značiek' },
  { druh: 'ziadne', nazov: 'Žiadna – vyberie rozpočtár' },
  { druh: 'prvaSoZnackou', nazov: 'Prvá miestnosť so značkou' },
]

export const NAVRHY_MNOZSTVA: readonly { velicina: NavrhMnozstva['velicina']; nazov: string }[] = [
  { velicina: 'okna', nazov: 'Počet okien' },
  { velicina: 'dvere', nazov: 'Počet dverí' },
  { velicina: 'miestnostiSoZnackou', nazov: 'Počet miestností (so značkou)' },
]

export const nazovZdroja = (druh: ZdrojMnozstva['druh']) => ZDROJE_MNOZSTVA.find((z) => z.druh === druh)?.nazov ?? druh
export const nazovVeliciny = (v: VelicinaMiestnosti) => VELICINY.find((x) => x.velicina === v)?.nazov ?? v
export const nazovTypu = (t: TypParametra) => TYPY_PARAMETROV.find((x) => x.typ === t)?.nazov ?? t

/** „mokra, kupelna“ → „mokrá miestnosť“? Nie – značky sú slová Admina; ukážu sa tak, ako sú. */
export const textZnaciek = (znacky: readonly string[]) => znacky.join(', ')

/** „Miestnosti so značkou mokra“, „Všetky miestnosti“. */
export function textVyberu(v: VyberMiestnosti | null): string {
  if (v === null) return 'predvolené miestnosti dlaždice'
  switch (v.druh) {
    case 'vsetky':
      return 'všetky miestnosti'
    case 'ziadne':
      return 'žiadna miestnosť'
    case 'soZnackou':
      return `miestnosti so značkou ${textZnaciek(v.znacky)}`
    case 'bezZnaciek':
      return `miestnosti bez značiek ${textZnaciek(v.znacky)}`
    case 'prvaSoZnackou':
      return `prvá miestnosť so značkou ${v.znacka}`
  }
}

/** Krátky popis zdroja množstva pre kartu a zoznam („Z miestností · podlaha · mokra“). */
export function textZdroja(m: ZdrojMnozstva, def?: DefiniciaKonfiguratora): string {
  switch (m.druh) {
    case 'kusy':
      return `kusy, predvolene ${fcislo(m.predvolene, 0, 3)}`
    case 'vypinac':
      return 'áno / nie'
    case 'rozmer':
      return `dĺžka × výška, predvolene ${fcislo(m.dlzka, 0, 2)} m`
    case 'rucne':
      return `zadané číslo, predvolene ${fcislo(m.predvolene, 0, 3)}`
    case 'miestnosti':
      return `${m.cleny.map((c) => nazovVeliciny(c.velicina).toLowerCase()).join(' + ') || 'z miestností'} · ${textVyberu(m.predvoleneMiestnosti)}`
    case 'odvodene': {
      const zdroj = def ? vsetkyDlazdice(def).find((x) => x.dlazdica.id === m.zDlazdice)?.dlazdica.nazov : undefined
      return `obvod miestností s dlaždicou ${zdroj ?? 'inou'}`
    }
    case 'zPrace':
      return `materiál k práci ${m.dlazdica} (${m.modul})`
  }
}

/** „Položka cenníka“, „Podľa parametra Formát“, „Bez ceny“. */
export function textCeny(c: Cena, dl: Dlazdica): string {
  if (c.druh === 'ziadna') return 'bez ceny – doplní sa v zákazke'
  if (c.druh === 'katalog') return 'položka cenníka'
  const p = dl.parametre.find((x) => x.id === c.parameter)
  return `podľa parametra ${p?.nazov ?? ''}`.trim()
}

/** „3 voľby“, „zaškrtnutie“, „číslo v m“. */
export function textParametra(p: Parameter): string {
  if ('volby' in p) return `${nazovTypu(p.typ)} · ${plural(p.volby.length, 'voľba', 'voľby', 'volieb')}`
  if (p.typ === 'cislo') return `${nazovTypu(p.typ)}${p.jednotka ? ` v ${p.jednotka}` : ''}`
  return nazovTypu(p.typ)
}

// ---------------------------------------------------------------------------------------------------------------
// Podmienky ako veta
// ---------------------------------------------------------------------------------------------------------------

const nazovVolby = (p: Parameter | undefined, id: string) => (p && 'volby' in p ? (p.volby.find((v) => v.id === id)?.nazov ?? id) : id)

/** „Farba je Farebná“, „Rozsah nie je Jedna stena“, „Stropy zaškrtnuté“. */
export function textPodmienky(dl: Pick<Dlazdica, 'parametre'>, p: PodmienkaVyskytu | null): string {
  if (p === null) return 'vždy'
  if ('vsetky' in p) return p.vsetky.map((x) => obal(dl, x)).join(' a ')
  if ('niektora' in p) return p.niektora.map((x) => obal(dl, x)).join(' alebo ')
  if ('nie' in p) {
    const x = p.nie
    if ('parameter' in x) return zakladna(dl, x, true)
    return `neplatí (${textPodmienky(dl, x)})`
  }
  return zakladna(dl, p, false)
}

function obal(dl: Pick<Dlazdica, 'parametre'>, p: PodmienkaVyskytu): string {
  const t = textPodmienky(dl, p)
  return 'vsetky' in p || 'niektora' in p ? `(${t})` : t
}

function zakladna(dl: Pick<Dlazdica, 'parametre'>, p: Extract<PodmienkaVyskytu, { parameter: string }>, nie: boolean): string {
  const par = dl.parametre.find((x) => x.id === p.parameter)
  const nazov = par?.nazov ?? 'parameter'
  if ('zapnuty' in p) return `${nazov} ${p.zapnuty !== nie ? 'zaškrtnuté' : 'nezaškrtnuté'}`
  if ('znacka' in p) return `${nazov} ${nie ? 'nemá' : 'má'} značku ${p.znacka}`
  const volby = p.je.map((v) => nazovVolby(par, v))
  return `${nazov} ${nie ? 'nie je' : 'je'} ${volby.join(' alebo ')}`
}

/** „je vybraná Obklad stien a nie je Maľba“ nad celými voľbami modulu. */
export function textPodmienkyStavu(def: DefiniciaKonfiguratora, p: PodmienkaStavu): string {
  const dlazdice = new Map(vsetkyDlazdice(def).map((m) => [m.dlazdica.id, m.dlazdica.nazov]))
  const kroky = new Map(def.kroky.map((k) => [k.id, k.nazov]))
  const t = (x: PodmienkaStavu, nie = false): string => {
    if ('vsetky' in x) return x.vsetky.map((y) => t(y)).join(' a ')
    if ('niektora' in x) return x.niektora.map((y) => t(y)).join(' alebo ')
    if ('nie' in x) return t(x.nie, !nie)
    if ('dlazdica' in x) return `${nie ? 'nie je' : 'je'} vybraná ${dlazdice.get(x.dlazdica) ?? 'dlaždica'}`
    return `v kroku ${kroky.get(x.krok) ?? ''} ${nie ? 'nie je nič vybrané' : 'je niečo vybrané'}`
  }
  return t(p)
}

/** Popis pravidla súčasti pre zoznam („rovnaké ako hlavné“, „obvod bez dverí vybraných miestností“). */
export function textPravidla(p: PravidloSucasti, dl: Dlazdica): string {
  switch (p.druh) {
    case 'hlavne':
      return 'rovnaké ako hlavné množstvo'
    case 'cleny': {
      const cleny = dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny : []
      return `časť: ${p.cleny.map((c) => nazovVeliciny(cleny.find((x) => x.id === c)?.velicina ?? 'podlaha').toLowerCase()).join(', ')}`
    }
    case 'miestnosti':
      return `${nazovVeliciny(p.velicina).toLowerCase()} vybraných miestností`
    case 'pocetMiestnosti':
      return `${fcislo(p.koeficient, 0, 3)} × počet miestností`
    case 'pevne':
      return `vždy ${fcislo(p.mnozstvo, 0, 3)}`
    case 'spotreba':
      return `${fcislo(p.spotreba, 0, 3)} ${p.jednotka}${p.balenie === null ? '' : ` · balenie ${fcislo(p.balenie, 0, 3)} ${p.jednotka}`}${p.rezerva ? ' · s rezervou' : ''}`
  }
}
