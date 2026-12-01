/**
 * Ľudské texty editora definície v Správe: názvy druhov (zdroj množstva, veličiny, typy parametrov, pravidlá
 * súčastí, výber miestností) a vety o podmienkach („keď Farba je Farebná a Rozsah je Jedna stena“). Čisté funkcie –
 * nič nepočítajú, iba opisujú dáta definície.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, mjL, mjMnozne, plural } from '@/lib/kalkulacia/format'
import { predvolenaHodnota } from '@/lib/kalkulacia/konfigurator/podmienky'
import { jednotkaZakladuSpotreby } from '@/lib/kalkulacia/konfigurator/praca'
import type {
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  MiestoKusu,
  NavrhMnozstva,
  Parameter,
  PodmienkaPrace,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloSpotreby,
  PravidloSucasti,
  Sucast,
  VelicinaMiestnosti,
  VyberMiestnosti,
  ZakladSpotreby,
  ZdrojMnozstva,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { TypParametra } from './upravy'
import { bezPoli, nazovRiadkuIdeZaDlazdicou, nazovRiadkuIdeZaSucastou, vsetkyDlazdice } from './upravy'
import { pracaSkupiny, type ZdrojDefinicieSpravy } from './zdroje'

/**
 * Značka ľudsky (kolo k21 C7): editor podá `nazovZnacky` šablón miestností („mokra“ → „mokrá miestnosť“, „farebna“ →
 * „farebná“); bez neho sa značka ukáže, ako je. Uložená hodnota sa nemení.
 */
export type MenoZnacky = (znacka: string) => string
const TAK_AKO_JE: MenoZnacky = (z) => z

export const ZDROJE_MNOZSTVA: readonly { druh: ZdrojMnozstva['druh']; nazov: string; popis: string }[] = [
  { druh: 'miestnosti', nazov: 'Z miestností', popis: 'Plocha alebo obvod vybraných miestností zákazky.' },
  { druh: 'kusy', nazov: 'Kusy', popis: 'Počítadlo − 1 + (parapety, dvere).' },
  { druh: 'kusyVMiestnostiach', nazov: 'Kusy po miestnostiach', popis: 'Veci v miestnostiach – WC, radiátor. Rozpočtár ťuká miestnosti, kus po kuse.' },
  { druh: 'vypinac', nazov: 'Áno / nie', popis: 'Jedna položka, keď je dlaždica zapnutá (doprava a odvoz).' },
  { druh: 'rozmer', nazov: 'Dĺžka × výška', popis: 'Rozmer steny alebo priečky v metroch.' },
  { druh: 'rucne', nazov: 'Zadané číslo', popis: 'Množstvo, ktoré rozpočtár napíše (lišty, Jolly hrana).' },
  { druh: 'odvodene', nazov: 'Z inej dlaždice', popis: 'Obvod miestností, v ktorých je iná dlaždica (silikón pri obklade).' },
  { druh: 'zPrace', nazov: 'Materiál k práci', popis: 'Materiál sa počíta z práce iného konfigurátora – napríklad lepidlo z obkladu v Stavbe – práca.' },
  {
    druh: 'plochyPrace',
    nazov: 'Plochy z iného konfigurátora',
    popis: 'Výrobok na plochy práce iného konfigurátora – napríklad dlažba na pokládku dlažby v Stavbe – práca. Rozpočtár ťukne na plochy, množstvo sú ich m².',
  },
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
  { typ: 'rezerva', nazov: 'Rezerva v %', popis: 'Koľko materiálu navyše – napríklad 0, 5, 10 alebo 15 %. Pripočíta sa k riadkom „s rezervou“.' },
]

/** Parametre materiálu k práci („Varianty a rezerva“): variant výrobku a rezerva. */
export const TYPY_PARAMETROV_SKUPINY: readonly { typ: TypParametra; nazov: string; popis: string }[] = [
  {
    typ: 'cena',
    nazov: 'Variant materiálu',
    popis: 'Rozpočtár vyberie výrobok (napríklad Štandardné / Flexibilné). Položku cenníka určí riadok materiálu, spotrebu a balenie môže mať každý variant vlastné.',
  },
  { typ: 'rezerva', nazov: 'Rezerva v %', popis: 'Koľko materiálu navyše – napríklad 0, 5, 10 alebo 15 %. Pripočíta sa k riadkom „s rezervou“.' },
]

export const PRAVIDLA_SUCASTI: readonly { druh: PravidloSucasti['druh']; nazov: string }[] = [
  { druh: 'hlavne', nazov: 'Rovnaké ako hlavné množstvo' },
  { druh: 'cleny', nazov: 'Časť hlavného množstva' },
  { druh: 'miestnosti', nazov: 'Z vybraných miestností' },
  { druh: 'pocetMiestnosti', nazov: 'Počet miestností × koeficient' },
  { druh: 'pevne', nazov: 'Pevné množstvo' },
  { druh: 'spotreba', nazov: 'Spotreba z práce' },
  { druh: 'kusyDlazdic', nazov: 'Počet kusov dlaždíc so značkou' },
]

/** Pravidlá riadku materiálu k práci (iné skupina nepovolí). */
export const PRAVIDLA_RIADKU_MATERIALU: readonly { druh: PravidloSucasti['druh']; nazov: string }[] = [
  { druh: 'spotreba', nazov: 'Spotreba z práce (kg na m², vystačí na …)' },
  { druh: 'pevne', nazov: 'Pevný počet (napríklad 1 ks)' },
  { druh: 'hlavne', nazov: 'Rovnaké ako množstvo práce' },
]

/** Čo sa ráta pri odvodenom množstve („Z inej dlaždice“) – 01 silikón obvod, 05 lišty obvod bez dverí a prechody počet. */
export const VELICINY_ODVODENE: readonly { velicina: Extract<ZdrojMnozstva, { druh: 'odvodene' }>['velicina']; nazov: string; popis: string }[] = [
  { velicina: 'obvod', nazov: 'Obvod miestností', popis: 'Napríklad silikón okolo obkladu – obvod miestností, kde je tá dlaždica.' },
  { velicina: 'obvodBezDveri', nazov: 'Obvod miestností bez dverí', popis: 'Napríklad soklové lišty – obvod miestností s podlahou bez šírky dverí.' },
  { velicina: 'pocetMiestnosti', nazov: 'Počet miestností', popis: 'Napríklad prechodové lišty – koľko miestností má tú dlaždicu (s „o koľko menej“).' },
  { velicina: 'dvere', nazov: 'Počet dverí', popis: 'Napríklad lišta pri dverách – koľko dverí majú miestnosti, kde je tá dlaždica.' },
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
  { velicina: 'miestnostiSOknom', nazov: 'Miestnosti s oknom' },
  { velicina: 'miestnostiSDverami', nazov: 'Miestnosti s dverami' },
]

/** Druhy kritéria „Kam ide prvý kus“ (zdroj Kusy po miestnostiach) – v poradí, v akom sa skúšajú. */
export const MIESTA_KUSU: readonly { druh: 'znacka' | 'okno' | 'kazda'; nazov: string }[] = [
  { druh: 'znacka', nazov: 'Miestnosť so značkou' },
  { druh: 'okno', nazov: 'Miestnosť s oknom' },
  { druh: 'kazda', nazov: 'Ktorákoľvek miestnosť' },
]

/** Názov miesta bez miestnosti („Inde“ – texty definície, chýba = „Inde“). */
export const textInde = (texty: Pick<DefiniciaKonfiguratora['texty'], 'inde'>) => texty.inde?.trim() || 'Inde'

/**
 * Kritérium miesta prvého kusu ľudsky: značka, ktorú má v šablóne miestností práve jedna miestnosť, jej názvom („WC“,
 * „kúpeľňa“), inak „miestnosť so značkou kupelna“; „miestnosť s oknom“, „ktorákoľvek miestnosť“.
 */
export function textMiestaKusu(k: MiestoKusu, sablona: readonly { nazov: string; znacky: readonly string[] }[] = [], meno: MenoZnacky = TAK_AKO_JE): string {
  if ('okno' in k) return 'miestnosť s oknom'
  if ('kazda' in k) return 'ktorákoľvek miestnosť'
  // k17 (J-N2-3 = J-N5-2): „miestnosť so značkou izba okrem mokra, kuchyna“
  const okrem = k.okrem?.length ? ` okrem ${k.okrem.map(meno).join(', ')}` : ''
  if (k.znacka === '') return 'miestnosť so značkou, ktorá ešte nie je vybraná'
  const s = sablona.filter((x) => x.znacky.includes(k.znacka) && !(k.okrem ?? []).some((z) => x.znacky.includes(z)))
  if (s.length !== 1) return `miestnosť so značkou ${meno(k.znacka)}${okrem}`
  const n = s[0]!.nazov.trim()
  return n.length > 1 && n === n.toUpperCase() ? n : n.charAt(0).toLowerCase() + n.slice(1)
}

/**
 * Značka vo výbere „Kam ide prvý kus“ ľudsky (kolo k24 b-B2): meno značky (`nazovZnacky`) a miestnosti šablóny, ktoré
 * ju majú – „Kúpeľňa“, „Mokrá miestnosť – Kúpeľňa, WC“; bez miestnosti „Chodba – v šablóne ju nemá žiadna miestnosť“.
 */
export function textZnackyMiesta(znacka: string, sablona: readonly { nazov: string; znacky: readonly string[] }[], meno: MenoZnacky = TAK_AKO_JE): string {
  const m = meno(znacka).trim() || znacka
  const nazov = m.charAt(0).toLocaleUpperCase('sk') + m.slice(1)
  const mena = sablona.filter((x) => x.znacky.includes(znacka)).map((x) => x.nazov.trim())
  if (mena.length === 0) return `${nazov} – v šablóne ju nemá žiadna miestnosť`
  if (mena.length === 1 && mena[0]!.toLocaleLowerCase('sk') === nazov.toLocaleLowerCase('sk')) return nazov
  return `${nazov} – ${mena.slice(0, 3).join(', ')}${mena.length > 3 ? ' …' : ''}`
}

/** „najprv WC, potom kúpeľňa, inak Inde“ – kam ide prvý kus (prázdne kritériá = „vždy Inde“). */
export function textKamIdePrvyKus(predvolene: readonly MiestoKusu[], inde = 'Inde', sablona: readonly { nazov: string; znacky: readonly string[] }[] = [], meno: MenoZnacky = TAK_AKO_JE): string {
  if (predvolene.length === 0) return `vždy ${inde}`
  const casti = predvolene.map((k) => textMiestaKusu(k, sablona, meno))
  return `najprv ${casti[0]}${casti.slice(1).map((c) => `, potom ${c}`).join('')}, inak ${inde}`
}

export const nazovZdroja = (druh: ZdrojMnozstva['druh']) => ZDROJE_MNOZSTVA.find((z) => z.druh === druh)?.nazov ?? druh
/** Veličina slovom; nevybraná (nový člen – k24 b-C5) „nevybraná veličina“. */
export const nazovVeliciny = (v: VelicinaMiestnosti) => VELICINY.find((x) => x.velicina === v)?.nazov ?? ((v as string) === '' ? 'nevybraná veličina' : v)
export const nazovTypu = (t: TypParametra) => TYPY_PARAMETROV.find((x) => x.typ === t)?.nazov ?? t

/** „mokra, kupelna“; s `meno` ľudsky „mokrá miestnosť, kúpeľňa“ (kolo k21 C7 – editor definície). */
export const textZnaciek = (znacky: readonly string[], meno: MenoZnacky = TAK_AKO_JE) => znacky.map(meno).join(', ')

/** „Miestnosti so značkou mokra“ (s `meno` „… mokrá miestnosť“), „Všetky miestnosti“. */
export function textVyberu(v: VyberMiestnosti | null, meno: MenoZnacky = TAK_AKO_JE): string {
  if (v === null) return 'predvolené miestnosti dlaždice'
  switch (v.druh) {
    case 'vsetky':
      return 'všetky miestnosti'
    case 'ziadne':
      return 'žiadna miestnosť'
    case 'soZnackou':
      return `miestnosti so značkou ${textZnaciek(v.znacky, meno)}${v.okrem?.length ? ` okrem ${textZnaciek(v.okrem, meno)}` : ''}`
    case 'bezZnaciek':
      return `miestnosti bez značiek ${textZnaciek(v.znacky, meno)}`
    case 'prvaSoZnackou':
      return `prvá miestnosť so značkou ${meno(v.znacka)}`
  }
}

/** Krátky popis zdroja množstva pre kartu a zoznam („Z miestností · podlaha · mokra“). */
export function textZdroja(m: ZdrojMnozstva, def?: DefiniciaKonfiguratora, zdroje: readonly ZdrojDefinicieSpravy[] = []): string {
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
      const s = `s dlaždicou ${zdroj ?? 'inou'}`
      if (m.velicina === 'obvodBezDveri') return `obvod bez dverí miestností ${s}`
      if (m.velicina === 'dvere') return `počet dverí miestností ${s}`
      if (m.velicina === 'pocetMiestnosti') return `počet miestností ${s}${m.menej !== undefined && !d(m.menej).isZero() ? ` − ${fcislo(m.menej, 0, 0)}` : ''}`
      return `obvod miestností ${s}`
    }
    case 'zPrace': {
      const p = pracaSkupiny(zdroje, m)
      return p ? `materiál k práci ${p.dlazdica.nazov} (${p.zdroj.nazov})` : 'materiál k práci, ktorá už nie je'
    }
    case 'kusyVMiestnostiach':
      return `kusy po miestnostiach – ${textKamIdePrvyKus(m.predvolene, def ? textInde(def.texty) : 'Inde')}`
    case 'plochyPrace': {
      // plochy práce iného konfigurátora (kolo k17, J-N1-1): „plochy práce Dlažba (Stavba – práca)“
      const p = pracaSkupiny(zdroje, m)
      return p ? `plochy práce ${p.dlazdica.nazov} (${p.zdroj.nazov})${m.ak ? ' – iba niektoré' : ''}` : 'plochy práce, ktorá už nie je'
    }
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
  if (p.typ === 'cislo') {
    // rozsah pri poli (kolo k25 R5): „číslo v cm · 3 – 8 cm“
    const rozsah = textRozsahu(p.min, p.max, p.jednotka)
    return `${nazovTypu(p.typ)}${p.jednotka ? ` v ${p.jednotka}` : ''}${rozsah ? ` · ${rozsah}` : ''}`
  }
  return nazovTypu(p.typ)
}

/** Rozsah čísla pri poli: „3 – 8 cm“, „najmenej 3 cm“, „najviac 8 cm“; bez rozsahu prázdne (kolo k25 R5). */
export function textRozsahu(min: Cislo | undefined, max: Cislo | undefined, jednotka: string): string {
  const j = jednotka ? ` ${jednotka}` : ''
  const c = (x: Cislo) => fcislo(x, 0, 3)
  if (min !== undefined && max !== undefined) return `${c(min)} – ${c(max)}${j}`
  if (min !== undefined) return `najmenej ${c(min)}${j}`
  if (max !== undefined) return `najviac ${c(max)}${j}`
  return ''
}

// ---------------------------------------------------------------------------------------------------------------
// Podmienky ako veta
// ---------------------------------------------------------------------------------------------------------------

const nazovVolby = (p: Parameter | undefined, id: string) => (p && 'volby' in p ? (p.volby.find((v) => v.id === id)?.nazov ?? id) : id)

/** „Farba je Farebná“, „Rozsah nie je Jedna stena“, „Stropy zaškrtnuté“, „Farba má značku farebna“ (s `meno` „farebná“). */
export function textPodmienky(dl: Pick<Dlazdica, 'parametre'>, p: PodmienkaVyskytu | null, meno: MenoZnacky = TAK_AKO_JE): string {
  if (p === null) return 'vždy'
  if ('vsetky' in p) return p.vsetky.map((x) => obal(dl, x, meno)).join(' a ')
  if ('niektora' in p) return p.niektora.map((x) => obal(dl, x, meno)).join(' alebo ')
  if ('nie' in p) {
    const x = p.nie
    if ('parameter' in x) return zakladna(dl, x, true, meno)
    return `neplatí (${textPodmienky(dl, x, meno)})`
  }
  return zakladna(dl, p, false, meno)
}

function obal(dl: Pick<Dlazdica, 'parametre'>, p: PodmienkaVyskytu, meno: MenoZnacky): string {
  const t = textPodmienky(dl, p, meno)
  return 'vsetky' in p || 'niektora' in p ? `(${t})` : t
}

function zakladna(dl: Pick<Dlazdica, 'parametre'>, p: Extract<PodmienkaVyskytu, { parameter: string }>, nie: boolean, meno: MenoZnacky = TAK_AKO_JE): string {
  const par = dl.parametre.find((x) => x.id === p.parameter)
  const nazov = par?.nazov ?? 'parameter'
  if ('zapnuty' in p) return `${nazov} ${p.zapnuty !== nie ? 'zaškrtnuté' : 'nezaškrtnuté'}`
  if ('znacka' in p) return `${nazov} ${nie ? 'nemá' : 'má'} značku ${meno(p.znacka)}`
  const volby = p.je.map((v) => nazovVolby(par, v))
  return `${nazov} ${nie ? 'nie je' : 'je'} ${volby.join(' alebo ')}`
}

/** „je vybraná Obklad stien a nie je Maľba“ nad celými voľbami modulu. */
export function textPodmienkyStavu(def: DefiniciaKonfiguratora, p: PodmienkaStavu): string {
  const dlazdice = new Map(vsetkyDlazdice(def).map((m) => [m.dlazdica.id, m.dlazdica]))
  const kroky = new Map(def.kroky.map((k) => [k.id, k.nazov]))
  const t = (x: PodmienkaStavu, nie = false): string => {
    if ('vsetky' in x) return x.vsetky.map((y) => t(y)).join(' a ')
    if ('niektora' in x) return x.niektora.map((y) => t(y)).join(' alebo ')
    if ('nie' in x) return t(x.nie, !nie)
    if ('dlazdica' in x) {
      const dl = dlazdice.get(x.dlazdica)
      // „je vybraná Zásuvky (Čo sa robí je Nový vývod)“ – dlaždica pridaná s takou voľbou (§6 bod 5)
      const ak = x.ak && dl ? ` (${textPodmienky(dl, x.ak)})` : ''
      // „nie je vybraná dlaždica Kontajner na odpad“ – „vybraná“ sa zhoduje s dlaždicou, nie s jej názvom (k23 b-C9)
      return `${nie ? 'nie je' : 'je'} vybraná ${dl ? `dlaždica ${dl.nazov}` : 'dlaždica'}${ak}${x.sMiestnostou ? ' s miestnosťou' : ''}`
    }
    return `v kroku ${kroky.get(x.krok) ?? ''} ${nie ? 'nie je nič vybrané' : 'je niečo vybrané'}`
  }
  return t(p)
}

/**
 * Počet na kus s jednotkou riadku: „4 m na kus“; pri kusoch (MJ ks alebo bez MJ) iba „2 na kus“ (03 bez zmeny).
 */
export function textNaKus(krat: Cislo, mj: string | null): string {
  return mj === null || mj === 'ks' ? `${fcislo(krat, 0, 3)} na kus` : `${fcislo(krat, 0, 3)} ${mjL(mj)} na kus`
}

/** „1 na každé 4“ (2 – 4), „1 na každých 5“ (5 a viac), „1 na 1“ – deliteľ pravidla kusov so značkou. */
export function textDelitela(delitel: Cislo): string {
  const n = d(delitel)
  if (n.lte(1)) return `1 na ${fcislo(delitel, 0, 3)}`
  return `1 na ${n.lt(5) ? 'každé' : 'každých'} ${fcislo(delitel, 0, 3)}`
}

/** „jedno vystačí na 15 m²“ – deliteľ plochy s textom pravidla (bez textu „1 na 15 m²“). */
export function textDelitelaPlochy(delitel: Cislo, jednotka: string, text?: string): string {
  return `${text?.trim() || '1 na'} ${fcislo(delitel, 0, 3)} ${jednotka}`.trim()
}

/** „Dĺžka trasy na kus“ / „2 × Dĺžka trasy na kus“ – pravidlo s násobkom číselným parametrom (k17, J-N2-1 = J-N5-3). */
export function textZParametra(p: Extract<PravidloSucasti, { druh: 'hlavne' }>, dl: Pick<Dlazdica, 'parametre'>): string {
  const par = dl.parametre.find((x) => x.id === p.zParametra)
  const krat = p.krat !== undefined && !d(p.krat).eq(1) ? `${fcislo(p.krat, 0, 3)} × ` : ''
  return `${krat}${par?.nazov ?? 'číslo, ktoré už nie je'} na kus`
}

/** „+ 5 % · lišta má 2,4 m“ – rezerva a dĺžka kusu pravidla „Počet z množstva“ (05); bez nich prázdne. */
export function textRezervyADlzky(p: Extract<PravidloSucasti, { druh: 'hlavne' }>, mjDlzky: string): string {
  const casti: string[] = []
  if (p.rezerva !== undefined) casti.push(`+ ${fcislo(p.rezerva, 0, 3)} %`)
  if (p.delitel !== undefined) casti.push(`${p.textDelitela?.trim() || 'jeden kus na'} ${fcislo(p.delitel, 0, 3)} ${mjL(mjDlzky)}`)
  return casti.join(' · ')
}

/**
 * Popis pravidla súčasti pre zoznam („rovnaké ako hlavné“, „obvod bez dverí vybraných miestností“); `mj` = MJ riadku,
 * `def` = definícia (podmienka „iba pri voľbe“ pravidla plochy názvami parametrov dlaždíc so značkou).
 */
export function textPravidla(p: PravidloSucasti, dl: Dlazdica, mj: string | null = null, def?: DefiniciaKonfiguratora): string {
  switch (p.druh) {
    case 'hlavne':
      // k17 (J-N2-1 = J-N5-3): „Dĺžka trasy na kus“, „2 × Dĺžka linky na kus · + 5 %“
      if (p.zParametra !== undefined) return [textZParametra(p, dl), textRezervyADlzky(bezPoli(p, 'krat'), dl.mj)].filter(Boolean).join(' · ')
      // 05: „rovnaké ako hlavné množstvo + 5 % · lišta má 2,4 m“
      if (p.rezerva !== undefined || p.delitel !== undefined) return `${p.krat !== undefined && !d(p.krat).eq(1) ? `${fcislo(p.krat, 0, 3)} × hlavné množstvo` : 'rovnaké ako hlavné množstvo'} ${textRezervyADlzky(p, dl.mj)}`
      // kusy po miestnostiach (a počet na kus pri iných zdrojoch): „2 na kus“, „4 m na kus“
      if (dl.mnozstvo.druh === 'kusyVMiestnostiach' || (p.krat !== undefined && dl.mnozstvo.druh === 'kusy')) return textNaKus(p.krat ?? '1', mj)
      // dlaždica áno / nie (Nový rozvádzač, Trojfázový prívod): množstvo = číslo – „2 ks“, „15 m“
      if (p.krat !== undefined && dl.mnozstvo.druh === 'vypinac') return `${fcislo(p.krat, 0, 3)} ${mjL(mj ?? dl.mj)}`
      if (p.krat !== undefined && !d(p.krat).eq(1)) return `${fcislo(p.krat, 0, 3)} × ${dl.mnozstvo.druh === 'zPrace' ? 'množstvo práce' : 'hlavné množstvo'}`
      return dl.mnozstvo.druh === 'zPrace' ? 'rovnaké ako množstvo práce' : 'rovnaké ako hlavné množstvo'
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
      return textSpotreby(p, dl, mj)
    case 'kusyDlazdic': {
      // plocha (05): „jedno vystačí na 15 m² · plocha dlaždíc so značkou podlaha · iba keď Podlaha má značku podlozka“
      if (p.textDelitela !== undefined || p.ak !== undefined) {
        const zdroj = def ? vsetkyDlazdice(def).find((x) => x.dlazdica.id !== dl.id && (x.dlazdica.znacky ?? []).includes(p.znacka))?.dlazdica : undefined
        const casti = [p.delitel !== undefined ? textDelitelaPlochy(p.delitel, p.tvary[2], p.textDelitela) : null, `plocha dlaždíc so značkou ${p.znacka}`, p.ak ? `iba keď ${textPodmienky(zdroj ?? { parametre: [] }, p.ak)}` : null]
        return casti.filter(Boolean).join(' · ')
      }
      // s deliteľom „1 na každé 4 · kusy so značkou zasuvka“, z riadkov „1 na každé 3 · riadky so značkou krabica“
      if (p.delitel !== undefined) return `${textDelitela(p.delitel)} · ${p.zRiadkov ? 'riadky' : 'kusy'} so značkou ${p.znacka}`
      return p.zRiadkov ? `počet riadkov so značkou ${p.znacka}` : `počet kusov dlaždíc so značkou ${p.znacka}`
    }
  }
}

/**
 * Typ miestnosti (značka) s miestnosťami šablóny, ktoré ho majú: „Kúpeľňa“, „Obývačka, Kuchyňa, Spálňa …“; žiadna =
 * prázdne (matica zvyčajných počtov – „kupelna · Kúpeľňa“).
 */
export function miestnostiSoZnackou(znacka: string, sablona: readonly { nazov: string; znacky: readonly string[] }[]): string {
  const mena = sablona.filter((s) => s.znacky.includes(znacka)).map((s) => s.nazov)
  return mena.length > 3 ? `${mena.slice(0, 3).join(', ')} …` : mena.join(', ')
}

/**
 * Popis riadku veci (súčasti) do zoznamu: pravidlo, „iba keď Batéria je Stojanková“, cena, „ešte sa hodí: <čip>“ –
 * „2 na kus · iba keď Batéria je Stojanková · položka cenníka“.
 */
export function textSucastiVeci(s: Pick<Sucast, 'mnozstvo' | 'podmienka' | 'cena' | 'zapnuta' | 'cip' | 'nazov' | 'mj' | 'hlavna'>, dl: Dlazdica, def?: DefiniciaKonfiguratora): string {
  return [
    textPravidla(s.mnozstvo, dl, s.mj, def),
    s.hlavna ? 'nesie dlaždicu' : null,
    s.podmienka ? `iba keď ${textPodmienky(dl, s.podmienka)}` : null,
    textCeny(s.cena, dl),
    s.zapnuta ? null : `ešte sa hodí: ${s.cip ?? s.nazov}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ---------------------------------------------------------------------------------------------------------------
// Materiál k práci (docs/KONFIGURATOR-MATERIAL.md §7)
// ---------------------------------------------------------------------------------------------------------------

/** Na čom sa meria spotreba – voľby poľa „Počíta sa z“ (kód: `mnozstvo`, `dlzka`, `m:<veličina>`). */
export const ZAKLADY_SPOTREBY: readonly { kod: string; nazov: string; popis: string }[] = [
  { kod: 'mnozstvo', nazov: 'Množstvo práce', popis: 'm² obkladu, bm silikónu, ks drážok – v jednotke práce.' },
  { kod: 'dlzka', nazov: 'Dĺžka práce', popis: 'Pri práci „dĺžka × výška“ (priečka) – iba dĺžka v m.' },
  { kod: 'm:podlaha', nazov: 'Podlaha miestností práce', popis: 'm² podlahy miestností, v ktorých sa práca robí.' },
  { kod: 'm:strop', nazov: 'Strop miestností práce', popis: 'm² stropu miestností, v ktorých sa práca robí.' },
  { kod: 'm:steny', nazov: 'Steny miestností práce', popis: 'm² stien (bez dverí a okien) miestností, v ktorých sa práca robí.' },
  { kod: 'm:obvod', nazov: 'Obvod miestností práce', popis: 'Obvod miestností v m – napríklad tesniaca páska okolo podlahy.' },
  { kod: 'm:obvodBezDveri', nazov: 'Obvod miestností bez dverí', popis: 'Obvod miestností v m bez šírky dverí.' },
  // raster z rozmerov každej miestnosti (kolo k25 R6 – SDK strop)
  { kod: 'r:dlzka', nazov: 'Rady profilov – metre radov', popis: 'Rady z rozmerov každej miestnosti práce (CD profily v strope) – spolu metre radov.' },
  { kod: 'r:rady', nazov: 'Rady profilov – počet radov', popis: 'Koľko radov sa zmestí do každej miestnosti práce – kus na každý rad.' },
  { kod: 'r:body', nazov: 'Body závesov v radoch', popis: 'Závesy pozdĺž každého radu v každej miestnosti práce – počet kusov.' },
]

/** Rozmer z dokumentu (m) v milimetroch na zobrazenie: „0.5“ → „500 mm“. */
export function textMm(m: Cislo): string {
  return `${fcislo(d(m).times(1000), 0, 1)} mm`
}

/** „rady pozdĺž dlhšej strany po 500 mm, 100 mm od steny · závesy po 800 mm“ – popis rastra (kolo k25 R6). */
export function textRastra(z: Extract<ZakladSpotreby, { druh: 'raster' }>): string {
  const rady = `rady pozdĺž ${z.smer === 'dlhsia' ? 'dlhšej' : 'kratšej'} strany po ${textMm(z.rozostup)}, ${textMm(z.odSteny)} od steny`
  return z.meria === 'body' && z.rozostupBodov !== undefined ? `${rady} · závesy po ${textMm(z.rozostupBodov)}` : rady
}

/** Jednotka základu spotreby: dĺžka a obvod v m, plochy miestností v m², množstvo v MJ práce (`mjPrace`). */
export function jednotkaZakladu(z: ZakladSpotreby, mjPrace: string): string {
  // jeden zdroj s jadrom (kolo k25 – aj raster)
  return jednotkaZakladuSpotreby(z, mjL(mjPrace))
}

/** „5,5 kg na m²“, pri delení „1 l na 10 m²“ (jednotka vystačí na). */
export function textSpotrebyNaJednotku(p: Pick<PravidloSpotreby, 'spotreba' | 'delit' | 'jednotka' | 'zaklad'>, mjPrace: string, spotreba: Cislo = p.spotreba): string {
  const jz = jednotkaZakladu(p.zaklad, mjPrace)
  return p.delit ? `1 ${mjL(p.jednotka)} na ${fcislo(spotreba, 0, 3)} ${jz}` : `${fcislo(spotreba, 0, 3)} ${mjL(p.jednotka)} na ${jz}`
}

/** „vrece 25 kg“ (MJ riadku a veľkosť balenia); bez balenia „bez balenia“; kus po 1 kuse sa nevypisuje (null). */
export function textBalenia(balenie: Cislo | null, jednotka: string, mj: string | null): string | null {
  if (balenie === null) return 'bez balenia'
  if (mj !== null && mj === jednotka && d(balenie).eq(1)) return null
  return `${mj === null ? 'balenie' : mjL(mj)} ${fcislo(balenie, 0, 3)} ${mjL(jednotka)}`
}

/**
 * Riadok materiálu s položkou cenníka v inej MJ, než v akej riadok počíta (položka za kg, riadok vrecia): jedna veta
 * pri výbere položky – neblokuje (cena za kg pri vreciach by v zákazke dala zlú sumu). Rovnaká alebo neznáma MJ = null.
 */
export function vetaInejMj(mjPolozky: string, mjRiadku: string): string | null {
  const a = mjPolozky.trim()
  const b = mjRiadku.trim()
  if (!a || !b || a === b) return null
  return `Cena položky je za ${mjL(a)}, riadok počíta ${mjMnozne(b)} – skontrolujte cenu.`
}

/** Popis pravidla spotreby do zoznamu: „5,5 kg na m² · vrece 25 kg · s rezervou“. */
function textSpotreby(p: PravidloSpotreby, dl: Dlazdica, mj: string | null): string {
  let prve = textSpotrebyNaJednotku(p, dl.mj)
  for (const n of p.nasobky) {
    if (n.druh === 'cislo') prve += ` × ${fcislo(n.hodnota, 0, 3)} ${n.popis}`.trimEnd()
    // číslo pri práci (kolo k25 R5) – hrúbka, ktorú rozpočtár napíše pri práci
    else if (n.druh === 'cisloPrace') prve += ` × číslo pri práci${n.jednotka ? ` (${n.jednotka})` : ''}`
    else prve += ` × podľa voľby práce${n.jednotka ? ` (${n.jednotka})` : ''}`
  }
  const casti = [prve]
  if (p.zaklad.druh === 'raster') casti.push(textRastra(p.zaklad))
  if (p.navyse !== null) casti.push(`+ ${fcislo(p.navyse, 0, 3)} na každú prácu`)
  const balenie = textBalenia(p.balenie, p.jednotka, mj)
  if (balenie) casti.push(balenie)
  // riadok v jednotke spotreby z celých balení (kolo k25 R4)
  if (p.riadokV === 'jednotke' && p.balenie !== null) casti.push(`v rozpočte v ${mjL(mj ?? p.jednotka)}`)
  if (p.zaVyskyt) casti.push('celé za každú prácu')
  if (p.variant !== null) casti.push(`podľa variantu ${dl.parametre.find((x) => x.id === p.variant)?.nazov ?? ''}`.trim())
  if (p.rezerva) casti.push('s rezervou')
  return casti.join(' · ')
}

/** Podmienka nad prácou ako veta: „Materiál je Murovaná a Hrúbka je 10 cm“, „práca má zapnuté Sieťka“. */
export function textPodmienkyPrace(praca: Pick<Dlazdica, 'parametre' | 'sucasti'> | null, p: PodmienkaPrace | null): string {
  if (p === null) return 'vždy'
  if ('vsetky' in p) return p.vsetky.map((x) => obalPrace(praca, x)).join(' a ')
  if ('niektora' in p) return p.niektora.map((x) => obalPrace(praca, x)).join(' alebo ')
  if ('sucast' in p) return textSucastiPrace(praca, p.sucast, p.zapnuta)
  if ('nie' in p) {
    const x = p.nie
    if ('sucast' in x) return textSucastiPrace(praca, x.sucast, !x.zapnuta)
    if ('parameter' in x) return zakladna(praca ?? { parametre: [] }, x, true)
    return `neplatí (${textPodmienkyPrace(praca, x)})`
  }
  return zakladna(praca ?? { parametre: [] }, p, false)
}

function obalPrace(praca: Pick<Dlazdica, 'parametre' | 'sucasti'> | null, p: PodmienkaPrace): string {
  const t = textPodmienkyPrace(praca, p)
  return 'vsetky' in p || 'niektora' in p ? `(${t})` : t
}

function textSucastiPrace(praca: Pick<Dlazdica, 'sucasti'> | null, id: string, zapnuta: boolean): string {
  const nazov = praca?.sucasti.find((s) => s.id === id)?.nazov ?? 'súčasť, ktorá už nie je'
  return `práca má ${zapnuta ? 'zapnuté' : 'vypnuté'} ${nazov}`
}

/**
 * Veta pod nadpisom Dlaždíc a volieb (kolo k21 C9 – sloveso podľa čísla): „Túto podobu používa 1 zákazka – zmena platí
 * pre nové, tá si nechá svoju.“, „… používajú 2 zákazky – … tie si nechajú svoju.“, „… používa 5 zákaziek …“; 0 = „Zmena
 * platí pre nové zákazky.“
 */
export function vetaPouzitiaPodoby(pouziva: number): string {
  if (pouziva <= 0) return 'Zmena platí pre nové zákazky.'
  const sloveso = pouziva >= 2 && pouziva <= 4 ? 'používajú' : 'používa'
  return `Túto podobu ${sloveso} ${plural(pouziva, 'zákazka', 'zákazky', 'zákaziek')} – zmena platí pre nové, ${pouziva === 1 ? 'tá si nechá svoju' : 'tie si nechajú svoju'}.`
}

/**
 * Pomocná veta záložky Názov v paneli dlaždice (kolo k22 A4) – povie, čo platí: kým prvý text ide za názvom dlaždice
 * (`nazovRiadkuIdeZaDlazdicou`), že ho premenovanie dlaždice zmení; vždy, prečo má názov začínať ako položka cenníka.
 */
export function vetaNazvuRiadku(dl: Pick<Dlazdica, 'nazov' | 'nazovRiadku'>): string {
  const agent = 'Agent podľa názvu riadku hľadá súvislosti – je dobré, keď sa začína ako položka cenníka („Pokládka dlažby …“).'
  return nazovRiadkuIdeZaDlazdicou(dl) ? `Prvý text ide za názvom dlaždice, kým ho nezmeníte. ${agent}` : agent
}

/**
 * Nula v čísle, ktoré musí byť viac ako 0 (kolo k24 b-C2), tou istou vetou pri poli ako záporné číslo: „V balení musí
 * byť viac ako 0 m².“, „Počet na kus musí byť viac ako 0.“ – názov poľa bez „(nepovinné)“.
 */
export function vetaNuly(popis: string, jednotka?: string): string {
  const pole = popis.replace(/\s*\(nepovinné\)\s*$/, '').trim() || 'Číslo'
  const j = jednotka?.trim()
  return `${pole} musí byť viac ako 0${j ? ` ${j}` : ''}.`
}

/**
 * Nápoveda pri názve súčasti (kolo k24 b-A2) – pravda o tom, čo bude v ponuke: „V ponuke bude riadok „Montáž bidetu –
 * WC“ – názov riadku v rozpočte ide za týmto názvom, kým ho nezmeníte (Názov riadku v rozpočte nižšie).“ Keď ho Admin
 * zmenil, veta povie, že ponuka berie ten. `vPonuke` = `nahladRiadkuSucasti`.
 */
export function vetaNazvuSucasti(s: Pick<Sucast, 'nazov' | 'nazovRiadku'>, vPonuke: string): string {
  const zaNazvom = nazovRiadkuIdeZaSucastou(s)
  const riadok = vPonuke.trim() ? `V ponuke bude riadok „${vPonuke.trim()}“` : 'Riadok v ponuke zatiaľ nemá názov'
  return zaNazvom ? `${riadok} – ide za týmto názvom, kým ho nezmeníte v „Názov riadku v rozpočte“ nižšie.` : `${riadok} – podľa „Názov riadku v rozpočte“ nižšie, tento názov je iba pri prepínači.`
}

/**
 * Voľba „predvolená“ pri výskyte rýchleho štartu povie, ktorá to v zákazke bude (kolo k23 b-C4): „predvolená (Biela)“,
 * prepínač „predvolené (nie)“, číslo „predvolené (2,50 m)“; parameter bez predvolenej voľby „nevybraná – vyberie
 * rozpočtár“. Hodnotu dá jadro (`predvolenaHodnota`) – to isté, čo dostane nový výskyt v zákazke.
 */
export function textPredvolenej(p: Parameter): string {
  const h = predvolenaHodnota(p)
  if (p.typ === 'prepinac') return `predvolené (${h === true ? 'áno' : 'nie'})`
  if (p.typ === 'cislo') return `predvolené (${fcislo(p.predvolene, 0, 3)}${p.jednotka.trim() ? ` ${p.jednotka.trim()}` : ''})`
  if ('volby' in p) {
    const v = p.volby.find((x) => x.id === h)
    return v ? `predvolená (${v.nazov})` : 'nevybraná – vyberie rozpočtár'
  }
  return 'predvolená'
}

/** Zástupný text v „Texte tlačidla“ návrhu z iného konfigurátora – v zákazke ho nahradia krátke názvy navrhnutých volieb. */
export const ZASTUPNY_VOLBY = '{volby}'

/**
 * Tlačidlo pásu návrhu tak, ako ho uvidí rozpočtár (kolo k23 b-C5): „{volby}“ nahradia krátke názvy volieb, ktoré
 * návrh navrhne (kratko alebo názov malým, ako zákazka – `pasPrepojenia`), prvé s veľkým písmenom – „Laminát a vinyl do
 * tých istých miestností“. Bez volieb ostane „Voľby“.
 */
export function ukazkaTlacidlaNavrhu(tlacidlo: string, volby: readonly { nazov: string; kratko?: string | null }[]): string {
  const mena = [...new Set(volby.map((v) => v.kratko ?? v.nazov.charAt(0).toLocaleLowerCase('sk') + v.nazov.slice(1)))]
  const text = mena.length === 0 ? 'voľby' : mena.length === 1 ? mena[0]! : `${mena.slice(0, -1).join(', ')} a ${mena[mena.length - 1]}`
  const vysledok = tlacidlo.split(ZASTUPNY_VOLBY).join(text)
  return vysledok.charAt(0).toLocaleUpperCase('sk') + vysledok.slice(1)
}
