/**
 * Príkaz agenta – rozpoznanie bez AI (docs/AGENT.md §4). Čistá funkcia: beží v prehliadači nad tým, čo panel vie
 * (skripty firmy, konfigurátory zákazky, šablóny miestností, ciele prechodov podľa roly). Poradie:
 *
 * 1. **skript firmy** – zhoda s názvom alebo spúšťacou frázou (presná, alebo všetky slová frázy v krátkom texte);
 * 2. **pravidlá bez AI** – cieľový príkaz konfigurátora (iba Skladanie; vykoná ho dnešný server poradcu), „ulož ako
 *    skript“, „nová zákazka …“, „otvor …“, prechody, „zapni / vypni konfigurátory“, „pridaj <práca>“ (iba Skladanie
 *    dynamického konfigurátora; keď príkaz sedí na prácu aj na konfigurátor, panel sa opýta), miestnosti;
 * 3. nič z toho → `nic` (panel potom skúsi AI, ak na obrazovke beží, inak pokojná veta s príkladmi).
 *
 * Nič tu nemení dáta – výsledok vykoná panel (operácie cez obchod, server actions, prechod).
 */
import type { Cislo } from '@/lib/kalkulacia'
import { norm, parseNum } from '@/lib/kalkulacia/format'
import { d } from '@/lib/kalkulacia/desatinne'
import { rozoberPrikaz } from '@/lib/ai/prikaz'
import { naPresnost } from '@/lib/operacie'
import { normalizujText, slova, velkymZaciatok, vsetkySlova, vyznamneSlova, zhodaSlova, zvysokTextu } from './slova'

/** Obrazovka, na ktorej je panel otvorený (`obrazovkaZCesty`). */
export type ObrazovkaAgenta = 'zakazky' | 'zakazka' | 'konfiguratory' | 'vymery' | 'skladanie' | 'ponuka' | 'sprava' | 'ucet' | 'ina'

export type SkriptPrikazu = { id: string; nazov: string; frazy: readonly string[] }
export type KonfiguratorPrikazu = { kod: string; nazov: string; zapnuty: boolean }
/** Dlaždica práce otvoreného dynamického konfigurátora (Skladanie) – pravidlo „pridaj / zapni <práca>“ (kolo k11). */
export type DlazdicaPrikazu = { id: string; nazov: string; krok: string; zapnuta: boolean }

/** Cieľ prechodu („ponuka“, „cenník“ …): adresa a slová, ktorými sa dá pomenovať. */
export type CielPrechodu = { kluc: string; nazov: string; href: string; slova: readonly string[] }

export type KontextPrikazu = {
  obrazovka: ObrazovkaAgenta
  /** je aktívna zákazka (konfigurátory, miestnosti, uloženie zákazky ako skriptu) */
  vZakazke: boolean
  /** aktívne skripty, ktoré rola smie spúšťať (Čitateľ žiadne) */
  skripty: readonly SkriptPrikazu[]
  /** konfigurátory aktívnej zákazky */
  konfiguratory: readonly KonfiguratorPrikazu[]
  /** názvy šablón miestností zo Správy (rozpoznanie „obývačka 4x5“) */
  miestnosti: readonly string[]
  /** ciele prechodov, ktoré rola vidí */
  ciele: readonly CielPrechodu[]
  /** dlaždice prác otvoreného dynamického konfigurátora (iba Skladanie s definíciou) */
  dlazdice?: readonly DlazdicaPrikazu[]
}

/** Miestnosť z príkazu: názov ako ho používateľ napísal (veľké začiatočné písmeno), rozmery v m. */
export type MiestnostPrikazu = { nazov: string; dlzka: Cislo; sirka: Cislo; vyska: Cislo | null }

/** Texty Ponuky, ktoré agent vie pripraviť (`/api/ai/generuj`). */
export type TypTextu = 'text_ponuky' | 'email' | 'zhrnutie_zmien'

const TEXTY: { typ: TypTextu; re: RegExp }[] = [
  { typ: 'text_ponuky', re: /^(?:napis\s+|priprav\s+|navrhni\s+)?(?:text|uvodny\s+text|sprievodny\s+text)\s+(?:k\s+|do\s+)?ponuky$/ },
  { typ: 'email', re: /^(?:napis\s+|priprav\s+|navrhni\s+)?(?:sprievodny\s+)?(?:e\s?-?\s?mail|mail)(?:\s+(?:klientovi|pre\s+klienta|k\s+ponuke|s\s+ponukou))?$/ },
  { typ: 'zhrnutie_zmien', re: /^(?:napis\s+|priprav\s+|ukaz\s+)?(?:zhrnutie|prehlad)\s+zmien(?:\s+(?:oproti\s+)?(?:minulej|predchadzajucej|poslednej)\s+verzii)?$/ },
]

/** Text Ponuky podľa príkazu („text ponuky“, „e-mail klientovi“, „zhrnutie zmien“). */
export function textPrikazu(text: string): TypTextu | null {
  const n = normalizujText(text).replace(/[.,]+$/, '')
  return TEXTY.find((t) => t.re.test(n))?.typ ?? null
}

export type Rozpoznanie =
  | { druh: 'prazdny' }
  | { druh: 'skript'; skriptId: string }
  | { druh: 'vyberSkriptu'; skriptIds: string[] }
  /** cieľový príkaz konfigurátora („zaokrúhli predaj na 9 000 €“) – vykoná server poradcu bez AI */
  | { druh: 'ciel' }
  | { druh: 'ulozitSkript'; nazov: string | null }
  | { druh: 'novaZakazka'; nazov: string }
  /** „nová zákazka <dlhý popis>“ → AI sprievodca s predvyplneným popisom */
  | { druh: 'sprievodca'; popis: string }
  | { druh: 'otvor'; hladanie: string }
  | { druh: 'prechod'; ciel: CielPrechodu }
  /** `nejasne` = časť príkazu sedí rovnako na viac konfigurátorov („elektro“) – panel sa opýta čipmi, nič nehádá */
  | { druh: 'konfiguratory'; zapnut: string[]; vypnut: string[]; nenajdene: string[]; nejasne: { cast: string; kody: string[] }[] }
  | { druh: 'miestnosti'; miestnosti: MiestnostPrikazu[] }
  /**
   * „pridaj / zapni <práca>“ v Skladaní dynamického konfigurátora (kolo k11): dlaždice na zapnutie ako klik, už
   * zapnuté, nenájdené časti a nejasné časti (rovnako silná zhoda na viac dlaždíc – čipy, nič sa nehádá)
   */
  | { druh: 'dlazdice'; zapnut: string[]; uzZapnute: string[]; nenajdene: string[]; nejasne: { cast: string; ids: string[] }[] }
  /**
   * Skladanie dynamického konfigurátora: celý príkaz sedí na prácu (dlaždicu) aj na konfigurátor („pridaj dlažbu“ =
   * práca Dlažba aj konfigurátor Batérie / sanita / obklad / dlažba …) – panel sa opýta čipmi, nič nehádá. `zvysok` =
   * čo používateľ napísal za slovesom; čip príkaz zopakuje so slovom „prácu“ alebo „konfigurátor“.
   */
  | { druh: 'pracaCiKonfigurator'; zvysok: string; dlazdice: string[]; konfiguratory: string[] }
  /** text pre klienta v Ponuke (text ponuky, sprievodný e-mail – AI; zhrnutie zmien – bez AI) */
  | { druh: 'text'; typ: TypTextu }
  /** pravidlo platí iba v zákazke (konfigurátory, miestnosti, uloženie ako skript) */
  | { druh: 'mimoZakazky'; co: 'konfiguratory' | 'miestnosti' | 'ulozitSkript' }
  | { druh: 'nic' }

// ---------------------------------------------------------------------------------------------------------------
// Skripty
// ---------------------------------------------------------------------------------------------------------------

/** Slovesá na začiatku, ktoré iba hovoria „spusti skript“ („spusti Kúpeľňu“, „skript Kúpeľňa“). */
const SPUSTI = new Set(['spusti', 'spustit', 'pouzi', 'pouzit', 'skript', 'skriptom', 'urob', 'sprav', 'daj'])

/** Slovesá pravidiel – text, ktorý nimi začína, berie skript iba pri presnej zhode. */
const SLOVESA_PRAVIDIEL = new Set(['zapni', 'zapnut', 'vypni', 'vypnut', 'otvor', 'otvorit', 'nova', 'novu', 'zaloz', 'uloz', 'ulozit', 'chod', 'prejdi', 'zobraz', 'ukaz', 'pridaj', 'odober'])

/** Text pre porovnanie so skriptom: bez úvodného „spusti / skript“. */
function textSkriptu(text: string): string[] {
  const s = slova(text)
  let i = 0
  while (i < s.length - 1 && SPUSTI.has(s[i] as string)) i++
  return s.slice(i)
}

/**
 * Skripty, ktoré text spúšťa: presná zhoda s názvom alebo frázou má prednosť; inak všetky významné slová frázy sú
 * v krátkom texte (najviac o dve slová dlhšom) – a vtedy iba frázy s najviac zhodnými slovami.
 */
export function skriptyPrikazu(text: string, skripty: readonly SkriptPrikazu[]): string[] {
  const t = textSkriptu(text)
  const spojene = t.join(' ')
  if (spojene === '') return []
  // fráza aj text bez úvodného „spusti / daj …“ – fráza uložená z príkazu („daj svietidlám prirážku“) sa zhoduje sama so sebou
  const presne = skripty.filter((s) => [s.nazov, ...s.frazy].some((f) => textSkriptu(f).join(' ') === spojene)).map((s) => s.id)
  if (presne.length > 0) return presne
  if (SLOVESA_PRAVIDIEL.has(slova(text)[0] ?? '')) return []
  const vyznamne = t.filter((x) => vyznamneSlova(x).length > 0)
  let najlepsie = 0
  const podlaPoctu = new Map<string, number>()
  for (const s of skripty) {
    for (const f of [s.nazov, ...s.frazy]) {
      const fs = vyznamneSlova(f)
      if (fs.length === 0 || vyznamne.length > fs.length + 2 || !vsetkySlova(fs, vyznamne)) continue
      podlaPoctu.set(s.id, Math.max(podlaPoctu.get(s.id) ?? 0, fs.length))
      najlepsie = Math.max(najlepsie, fs.length)
    }
  }
  return [...podlaPoctu].filter(([, n]) => n === najlepsie).map(([id]) => id)
}

/**
 * Skripty, ktorých názov alebo fráza obsahuje všetky významné slová krátkeho textu („kúpeľňa“ → „Kúpeľňa komplet“,
 * „Kúpeľňa malá“) – iba ponuka na výber, skript sa sám nespustí. Slová kratšie ako 4 znaky sa nerátajú.
 */
export function skriptyCiastocne(text: string, skripty: readonly SkriptPrikazu[]): string[] {
  const t = textSkriptu(text).filter((x) => x.length >= 4 && vyznamneSlova(x).length > 0)
  if (t.length === 0 || t.length > 3) return []
  return skripty.filter((s) => [s.nazov, ...s.frazy].some((f) => vsetkySlova(t, vyznamneSlova(f)))).map((s) => s.id)
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlá
// ---------------------------------------------------------------------------------------------------------------

const RE_ULOZ = /^(?:uloz|ulozit|uloz\s+mi)\s+(?:(?:tuto\s+|celu\s+)?zakazku\s+)?(?:ako|do|za)\s+skript(?:u)?\b/

/** Viac slov alebo veta = popis pre sprievodcu, nie názov zákazky. */
const SLOV_POPISU = 6

function novaZakazka(text: string, n: string): Rozpoznanie | null {
  const m = /^(?:nova|novu|zaloz|zalozit|vytvor|vytvorit)\s+(?:novu\s+)?zakazk[aauy]\b/.exec(n)
  if (!m) return null
  const pocet = m[0].split(' ').length
  let zvysok = zvysokTextu(text, pocet)
  const zPopisu = /^z\s+popisu\b/.exec(normalizujText(zvysok))
  if (zPopisu) zvysok = zvysokTextu(zvysok, 2)
  const slovZvysku = zvysok.split(/\s+/).filter(Boolean).length
  if (zPopisu || slovZvysku >= SLOV_POPISU) return zvysok ? { druh: 'sprievodca', popis: zvysok } : { druh: 'novaZakazka', nazov: '' }
  return { druh: 'novaZakazka', nazov: zvysok }
}

const VYPLN_PRECHODU = /^(?:chod|chodte|prejdi|prejdite|zobraz|ukaz|otvor|otvorit|na|do|mi|stranku|obrazovku|krok)\s+/

/** Cieľ prechodu podľa textu („ponuka“, „choď na cenník“, „otvor skripty“). */
export function cielPrechodu(text: string, ciele: readonly CielPrechodu[]): CielPrechodu | null {
  let t = normalizujText(text).replace(/[.,]+$/, '')
  for (let i = 0; i < 4; i++) t = t.replace(VYPLN_PRECHODU, '')
  t = t.trim()
  if (t === '') return null
  return ciele.find((c) => c.slova.some((s) => normalizujText(s) === t)) ?? null
}

const RE_KONFIGURATORY = /^(zapni|zapnut|zapnite|pridaj|pridat|pridajte|vypni|vypnut|vypnite|odober|odobrat|odstran)\s+(?:(?:aj\s+)?(?:konfiguratory|konfigurator)\s+)?(.+)$/
const VYPINA = new Set(['vypni', 'vypnut', 'vypnite', 'odober', 'odobrat', 'odstran'])

/** Sila zhody slova príkazu so slovom názvu: 3 rovnaké, 2 začiatok slova, 1 iná koncovka, 0 nič. */
function silaZhody(prikaz: string, nazov: string): number {
  if (prikaz === nazov) return 3
  if (prikaz.length >= 3 && nazov.startsWith(prikaz)) return 2
  return zhodaSlova(prikaz, nazov) ? 1 : 0
}

/**
 * Kandidáti (konfigurátory, dlaždice prác), na ktorých názov sedí časť príkazu (každé slovo časti je začiatkom slova
 * názvu alebo rovnaký základ). Pri viacerých vyhrá najsilnejšia zhoda (rovnaké slovo pred inou koncovkou, prvé slovo
 * názvu navyše): „batérie“ = „Batérie / sanita …“, nie „Drez, batéria …“; „stavbu“ ostane oboje (Stavba – práca aj
 * materiál); „priečky“ = „Priečky“ pred „Nové priečky“. `vynechat` = slová, ktoré iba hovoria, čo je to za vec.
 */
function najsilnejsieZhody(cast: string, kandidati: readonly { kluc: string; nazov: string }[], vynechat: ReadonlySet<string>): string[] {
  const hladane = vyznamneSlova(cast).filter((s) => !vynechat.has(s))
  if (hladane.length === 0) return []
  const skore = kandidati.flatMap((k) => {
    const slovaNazvu = vyznamneSlova(k.nazov)
    let spolu = 0
    for (const h of hladane) {
      let najlepsie = 0
      slovaNazvu.forEach((s, i) => (najlepsie = Math.max(najlepsie, silaZhody(h, s) * 2 + (i === 0 && silaZhody(h, s) > 0 ? 1 : 0))))
      if (najlepsie === 0) return []
      spolu += najlepsie
    }
    return [{ kluc: k.kluc, spolu }]
  })
  const max = Math.max(0, ...skore.map((x) => x.spolu))
  return [...new Set(skore.filter((x) => x.spolu === max).map((x) => x.kluc))]
}

const SLOVA_KONFIGURATORA = new Set(['konfigurator', 'konfiguratory'])

function konfiguratoryCasti(cast: string, konfiguratory: readonly KonfiguratorPrikazu[]): string[] {
  return najsilnejsieZhody(
    cast,
    konfiguratory.map((k) => ({ kluc: k.kod, nazov: k.nazov })),
    SLOVA_KONFIGURATORA,
  )
}

/** Časti príkazu oddelené čiarkou, „a“, „aj“, „+“, „plus“, „i“. */
function castiPrikazu(text: string): string[] {
  return text
    .split(/\s*(?:,|;|\+|\ba\b|\baj\b|\bplus\b|\bi\b)\s*/)
    .map((c) => c.trim())
    .filter(Boolean)
}

function konfiguratory(n: string, k: KontextPrikazu): Rozpoznanie | null {
  const m = RE_KONFIGURATORY.exec(n)
  if (!m) return null
  const vypnut = VYPINA.has(m[1] as string)
  const casti = castiPrikazu(m[2] as string)
  const najdene: string[] = []
  const nenajdene: string[] = []
  const nejasne: { cast: string; kody: string[] }[] = []
  for (const c of casti) {
    const kody = konfiguratoryCasti(c, k.konfiguratory)
    if (kody.length === 0) nenajdene.push(c)
    else if (kody.length > 1) nejasne.push({ cast: c, kody })
    else if (!najdene.includes(kody[0] as string)) najdene.push(kody[0] as string)
  }
  if (najdene.length === 0 && nejasne.length === 0) return null
  if (!k.vZakazke) return { druh: 'mimoZakazky', co: 'konfiguratory' }
  return { druh: 'konfiguratory', zapnut: vypnut ? [] : najdene, vypnut: vypnut ? najdene : [], nenajdene, nejasne }
}

const RE_DLAZDICE = /^(?:zapni|zapnut|zapnite|pridaj|pridat|pridajte)\s+(?:(?:aj\s+)?(?:pracu|prace|dlazdicu|dlazdice)\s+)?(.+)$/
const SLOVA_PRACE = new Set(['praca', 'pracu', 'prace', 'dlazdica', 'dlazdicu', 'dlazdice'])

/**
 * „pridaj / zapni <práca>“ (kolo k11) – iba v Skladaní dynamického konfigurátora: každá časť príkazu sedí na dlaždicu
 * prác rovnako ako na konfigurátor (`najsilnejsieZhody`); rovnako silná zhoda na viac dlaždíc = nejasné (čipy), časť
 * bez zhody = nenájdená. Nič nenájdené → null (ďalšie pravidlá, AI). Čo spraviť, keď príkaz sedí aj na konfigurátor,
 * rozhoduje `pracaAleboKonfigurator`.
 */
function dlazdice(t: string, n: string, k: KontextPrikazu): Rozpoznanie | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice || k.dlazdice.length === 0) return null
  const m = RE_DLAZDICE.exec(n)
  if (!m) return null
  const kandidati = k.dlazdice.map((d) => ({ kluc: d.id, nazov: d.nazov }))
  const zapnute = new Set(k.dlazdice.filter((d) => d.zapnuta).map((d) => d.id))
  const zapnut: string[] = []
  const uzZapnute: string[] = []
  const nenajdene: string[] = []
  const nejasne: { cast: string; ids: string[] }[] = []
  const casti = castiPrikazu(m[1] as string)
  // časti tak, ako ich používateľ napísal (s diakritikou) – do viet a otázky nad čipmi
  const povodne = castiPrikazu(zvysokTextu(t, n.split(' ').length - (m[1] as string).split(' ').length))
  const ako = (i: number, c: string) => (povodne.length === casti.length ? (povodne[i] as string) : c)
  for (const [i, c] of casti.entries()) {
    const ids = najsilnejsieZhody(c, kandidati, SLOVA_PRACE)
    if (ids.length === 0) nenajdene.push(ako(i, c))
    else if (ids.length > 1) nejasne.push({ cast: ako(i, c), ids })
    else {
      const id = ids[0] as string
      const ciel = zapnute.has(id) ? uzZapnute : zapnut
      if (!ciel.includes(id)) ciel.push(id)
    }
  }
  if (zapnut.length + uzZapnute.length + nejasne.length === 0) return null
  return { druh: 'dlazdice', zapnut, uzZapnute, nenajdene, nejasne }
}

/** Príkaz výslovne povedal, čo myslí: „zapni konfigurátor podlahy“, „pridaj prácu dlažba“. */
const RE_VYSLOVNE_KONFIGURATOR = /^\S+\s+(?:aj\s+)?(?:konfiguratory|konfigurator)\s/
const RE_VYSLOVNE_PRACA = /^\S+\s+(?:aj\s+)?(?:pracu|prace|dlazdicu|dlazdice)\s/

type Konfiguratory = Extract<Rozpoznanie, { druh: 'konfiguratory' }>
type Dlazdice = Extract<Rozpoznanie, { druh: 'dlazdice' }>

/**
 * Skladanie dynamického konfigurátora, príkaz „pridaj / zapni …“ sedí na konfigurátor aj na prácu (dlaždicu):
 * 1. príkaz to povedal slovom („konfigurátor“, „prácu“) → to;
 * 2. iba jedno z pravidiel vysvetlí všetky časti príkazu („pridaj dlažbu a maľbu“ = dve práce, „zapni dlažbu
 *    a elektroinštaláciu“ = dva konfigurátory) → to;
 * 3. obe vysvetlia celý príkaz („pridaj dlažbu“, „zapni podlahy“) → otázka čipmi (`pracaCiKonfigurator`);
 * 4. obe iba časť → konfigurátory ako pred kolom k11 (veta povie, čo sa nenašlo).
 */
function pracaAleboKonfigurator(t: string, n: string, konf: Konfiguratory, dl: Dlazdice): Rozpoznanie {
  if (RE_VYSLOVNE_KONFIGURATOR.test(n)) return konf
  if (RE_VYSLOVNE_PRACA.test(n)) return dl
  const celyKonf = konf.nenajdene.length === 0
  const celyDl = dl.nenajdene.length === 0
  if (celyDl && !celyKonf) return dl
  if (!celyKonf || !celyDl) return konf
  return {
    druh: 'pracaCiKonfigurator',
    zvysok: zvysokTextu(t, 1),
    dlazdice: [...new Set([...dl.zapnut, ...dl.uzZapnute, ...dl.nejasne.flatMap((x) => x.ids)])],
    konfiguratory: [...new Set([...konf.zapnut, ...konf.nejasne.flatMap((x) => x.kody)])],
  }
}

/** Najväčší rozmer miestnosti z príkazu (m) – „dlažba 60x60“ nie je miestnosť. */
const MAX_ROZMER = '50'
const CISLO = String.raw`(\d+(?:[.,]\d+)?)`
const KRAT = String.raw`\s*(?:m\s*)?[x×*]\s*`
/** nad normalizovaným textom (bez diakritiky, malými písmenami) */
const RE_MIESTNOST = new RegExp(String.raw`([\p{L}][\p{L}\d .\-]*?)\s+${CISLO}${KRAT}${CISLO}(?:${KRAT}${CISLO})?\s*(?:m2|m²|m)?(?=\s|,|;|$)`, 'gu')
const RE_VYSKA = new RegExp(String.raw`(?:^|[\s,;])(?:svetla\s+)?(?:vyska|vysky|vyske)(?:\s+(?:miestnosti|stropu))?\s*[:=]?\s*${CISLO}\s*m?(?=\s|,|;|$)`, 'u')
/** slová, ktoré môžu stáť pred názvom miestnosti alebo medzi miestnosťami */
const UVODNE = new Set(['a', 'aj', 'pridaj', 'pridat', 'pridajte', 'miestnost', 'miestnosti', 'nova', 'nove', 'zaloz'])

function rozmer(text: string): Cislo | null {
  const num = parseNum(text)
  if (num === null) return null
  const x = naPresnost(num, 'mnozstvo')
  return d(x).gt(0) && d(x).lte(MAX_ROZMER) ? x : null
}

/** Úsek textu nahradený medzerami (pozície ostatných častí sa nezmenia). */
function vymaz(text: string, od: number, dlzka: number): string {
  return text.slice(0, od) + ' '.repeat(dlzka) + text.slice(od + dlzka)
}

/**
 * Miestnosti z príkazu „obývačka 4x5, kúpeľňa 2 × 2,5, výška 2,6“ (aj „kúpeľňa 2x2,5x2,6“ s výškou miestnosti).
 * Celý text musí tvoriť iba miestnosti, výška a oddeľovače; prvé slovo názvu musí sedieť so slovom šablóny miestností
 * zo Správy, alebo príkaz začína slovom „miestnosť“. Výška „výška 2,6“ platí pre miestnosti príkazu bez vlastnej
 * výšky. Rozmer 0 alebo nad 50 m → nie je to miestnosť (null).
 */
export function miestnostiPrikazu(text: string, sablony: readonly string[]): MiestnostPrikazu[] | null {
  const povodny = text.normalize('NFC').trim()
  const n = norm(povodny)
  // názov sa berie z pôvodného textu (diakritika); normalizácia zloženého písma dĺžku nemení
  const zdroj = n.length === povodny.length ? povodny : n
  const vyslovne = /^(?:pridaj\s+|pridat\s+)?miestnost/.test(n)
  let praca = n
  let vyska: Cislo | null = null
  const v = RE_VYSKA.exec(praca)
  if (v) {
    vyska = rozmer(v[1] as string)
    if (vyska === null) return null
    praca = vymaz(praca, v.index, v[0].length)
  }
  const miestnosti: MiestnostPrikazu[] = []
  let zostatok = praca
  for (const m of praca.matchAll(RE_MIESTNOST)) {
    const slovaNazvu = zdroj.slice(m.index, m.index + (m[1] as string).length).trim().split(/\s+/)
    while (slovaNazvu.length > 0 && UVODNE.has(norm(slovaNazvu[0] as string).replace(/[,;]/g, ''))) slovaNazvu.shift()
    const nazov = slovaNazvu.join(' ').replace(/^[,;\s]+/, '').trim()
    const dlzka = rozmer(m[2] as string)
    const sirka = rozmer(m[3] as string)
    const vlastnaVyska = m[4] !== undefined ? rozmer(m[4]) : null
    if (!nazov || dlzka === null || sirka === null || (m[4] !== undefined && vlastnaVyska === null)) return null
    miestnosti.push({ nazov: velkymZaciatok(nazov), dlzka, sirka, vyska: vlastnaVyska })
    zostatok = vymaz(zostatok, m.index, m[0].length)
  }
  if (miestnosti.length === 0) return null
  // okrem miestností, výšky a oddeľovačov nič iné
  const zvysne = zostatok
    .replace(/[,;.]/g, ' ')
    .split(/\s+/)
    .filter((s) => s && !UVODNE.has(s))
  if (zvysne.length > 0) return null
  if (!vyslovne) {
    const slovaSablon = sablony.flatMap((s) => vyznamneSlova(s))
    const sedi = (nazov: string) => {
      const prve = vyznamneSlova(nazov)[0]
      return prve !== undefined && slovaSablon.some((s) => zhodaSlova(prve, s) || zhodaSlova(s, prve))
    }
    if (!miestnosti.every((m) => sedi(m.nazov))) return null
  }
  return miestnosti.map((m) => ({ ...m, vyska: m.vyska ?? vyska }))
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpoznanie
// ---------------------------------------------------------------------------------------------------------------

/** Rozpozná príkaz v poradí skript → pravidlá (docs/AGENT.md §4). `nic` = nič bez AI. */
export function rozpoznajPrikaz(text: string, k: KontextPrikazu): Rozpoznanie {
  const t = text.trim()
  const n = normalizujText(t)
  if (n === '') return { druh: 'prazdny' }

  // 1. skript firmy
  const skripty = skriptyPrikazu(t, k.skripty)
  if (skripty.length === 1) return { druh: 'skript', skriptId: skripty[0] as string }
  if (skripty.length > 1) return { druh: 'vyberSkriptu', skriptIds: skripty }

  // 2. pravidlá bez AI
  if (k.obrazovka === 'skladanie' && rozoberPrikaz(t) !== null) return { druh: 'ciel' }

  if (RE_ULOZ.test(n)) {
    if (!k.vZakazke) return { druh: 'mimoZakazky', co: 'ulozitSkript' }
    const pocet = (RE_ULOZ.exec(n) as RegExpExecArray)[0].split(' ').length
    const nazov = zvysokTextu(t, pocet)
    return { druh: 'ulozitSkript', nazov: nazov || null }
  }

  const nova = novaZakazka(t, n)
  if (nova) return nova

  if (k.obrazovka === 'ponuka') {
    const typ = textPrikazu(t)
    if (typ) return { druh: 'text', typ }
  }

  const prechod = cielPrechodu(t, k.ciele)
  if (prechod) return { druh: 'prechod', ciel: prechod }

  const otvor = /^(?:otvor|otvorit|otvorte)\s+(?:mi\s+)?(?:zakazku\s+|zakazky\s+)?(.+)$/.exec(n) ?? /^(?:najdi|najst|hladaj)\s+(?:mi\s+)?(?:zakazku|zakazky)\s+(.+)$/.exec(n)
  if (otvor) {
    const pocet = n.split(' ').length - (otvor[1] as string).split(' ').length
    const hladanie = zvysokTextu(t, pocet)
    if (hladanie) return { druh: 'otvor', hladanie }
  }

  // konfigurátory a práce otvoreného dynamického konfigurátora (kolo k11); sedí oboje → `pracaAleboKonfigurator`
  const konf = konfiguratory(n, k)
  const dl = dlazdice(t, n, k)
  if (konf?.druh === 'konfiguratory' && dl?.druh === 'dlazdice') return pracaAleboKonfigurator(t, n, konf, dl)
  if (konf) return konf
  if (dl) return dl

  const miestnosti = miestnostiPrikazu(t, k.miestnosti)
  if (miestnosti) return k.vZakazke ? { druh: 'miestnosti', miestnosti } : { druh: 'mimoZakazky', co: 'miestnosti' }

  // časť názvu skriptu – ponuka na výber (nič sa nespustí samo)
  const ciastocne = skriptyCiastocne(t, k.skripty)
  if (ciastocne.length > 0) return { druh: 'vyberSkriptu', skriptIds: ciastocne }

  return { druh: 'nic' }
}

/** Slová, podľa ktorých panel spozná, že text je iba prechod (pre testy a príklady). */
export function jePrechod(text: string, ciele: readonly CielPrechodu[]): boolean {
  return cielPrechodu(text, ciele) !== null
}

export { zhodaSlova }
