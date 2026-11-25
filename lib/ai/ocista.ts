/**
 * Serverová poistka textu modelu pre používateľa (iba server): text, ktorý vidí rozpočtár (vysvetlenie návrhu,
 * odpoveď poradcu, dôvody, kroky a otázky sprievodcu, generované texty), nesmie obsahovať interné názvy nástrojov
 * ani interné kódy. Prompt to modelu zakazuje (prompty.ts, pravidlá 2 a 3); táto poistka je druhá vrstva:
 *
 * 1. „spustiť skontroluj_modul“ → „skontrolovať konfigurátor“ (sloveso v neurčitku + nástroj → vecná činnosť),
 * 2. „… nástrojom navrhni_cenu“, „(prepocitaj_scenar)“, „cez hladaj_v_katalogu“ → vynechá sa iba odkaz,
 * 3. veta, v ktorej názov nástroja aj tak ostal, sa vynechá celá,
 * 4. kódy konfigurátorov a výmer („stavba-praca“, „podlaha_laminat“, „mobiliar“) → názov, ako ho vidí rozpočtár,
 *    UUID a „zdrojId K3“ sa vynechajú.
 *
 * Peňažné sumy poistka nemení (nedajú sa spoľahlivo odlíšiť od množstiev bez rizika, že pokazí vetu) – tie
 * vylučuje prompt a overujú evaluácie (`lib/ai/evaluacie/pripady.ts`).
 */
import { MODULY } from '@/lib/moduly'

import { NAZVY_NASTROJOV, VYMERY_ZAKAZKY } from './nastroje'

/** Vecná činnosť (neurčitok) pre každý nástroj – nahradí „spustiť <nástroj>“. */
export const CINNOSTI_NASTROJOV: Readonly<Record<string, string>> = {
  citaj_zakazku: 'prečítať zákazku',
  hladaj_v_katalogu: 'vyhľadať v katalógu',
  historia_podobnych_zakaziek: 'pozrieť históriu podobných zákaziek',
  navrhni_moduly: 'navrhnúť konfigurátory',
  navrhni_vymery: 'odhadnúť výmery',
  navrhni_polozky: 'navrhnúť položky',
  navrhni_cenu: 'navrhnúť cenu',
  navrhni_zmenu_prirazky: 'navrhnúť zmenu prirážky',
  navrhni_miestnosti: 'navrhnúť miestnosti',
  navrhni_prace: 'navrhnúť práce',
  skontroluj_modul: 'skontrolovať konfigurátor',
  prepocitaj_scenar: 'prepočítať scenár',
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** dlhšie skôr (aby „navrhni_zmenu_prirazky“ nevyhral kratší prefix) */
const podlaDlzky = (xs: readonly string[]) => [...xs].sort((a, b) => b.length - a.length).map(esc).join('|')

const NIE_PISMENO_PRED = '(?<![\\p{L}\\p{N}_-])'
const NIE_PISMENO_ZA = '(?![\\p{L}\\p{N}_])'
const UVODZOVKA_L = '[`„"“\'»«‚]?'
const UVODZOVKA_P = '(?:\\(\\))?[`“"”\'«»‘]?'
const NASTROJ = `${NIE_PISMENO_PRED}(${podlaDlzky(NAZVY_NASTROJOV)})${NIE_PISMENO_ZA}`

/** 1. sloveso v neurčitku (+ voliteľne „nástroj“) + nástroj */
const RE_SLOVESO = new RegExp(
  `${NIE_PISMENO_PRED}(spustiť|použiť|zavolať|vykonať|zapnúť|pustiť)\\s+(?:(?:nástroj|funkciu|príkaz)\\s+)?${UVODZOVKA_L}${NASTROJ}${UVODZOVKA_P}`,
  'giu',
)
/** 2. odkaz na nástroj („(X)“, „nástrojom X“, „pomocou X“, „cez X“) – vynechá sa iba odkaz */
const RE_ODKAZ_V_ZATVORKE = new RegExp(`\\s*\\(\\s*(?:(?:pomocou|cez|použitím|nástrojom|nástroj)\\s+)?${UVODZOVKA_L}${NASTROJ}${UVODZOVKA_P}\\s*\\)`, 'giu')
const RE_ODKAZ_PREDLOZKOU = new RegExp(`\\s+(?:pomocou|cez|použitím|nástrojom|funkciou)\\s+(?:nástroja\\s+)?${UVODZOVKA_L}${NASTROJ}${UVODZOVKA_P}`, 'giu')
const RE_NASTROJ = new RegExp(NASTROJ, 'iu')

/**
 * Jednoslovné kódy konfigurátorov, ktoré nie sú slovenským slovom (chýba im diakritika: „mobiliar“, „calunenie“).
 * Kódy, ktoré slovom sú („dvere“, „podlaha“, „okna“ = 2. pád od „okno“, „svietidla“, „zdravotechnika“), sa nemenia.
 */
const KODY_BEZ_SPOJOVNIKA = ['elektroinstalacia', 'kamenarstvo', 'kovovyroba', 'elektrospotrebice', 'calunenie', 'mobiliar', 'klimatizacie']

/** Kódy, ktoré sa v bežnom texte nevyskytnú (so spojovníkom, podčiarkovníkom alebo bez diakritiky) → názov. */
const KODY: ReadonlyMap<string, string> = new Map<string, string>([
  ...MODULY.filter((m) => /[-_]/.test(m.kod) || KODY_BEZ_SPOJOVNIKA.includes(m.kod)).map((m) => [m.kod, m.nazov] as [string, string]),
  ...VYMERY_ZAKAZKY.filter((v) => /[-_]/.test(v.kod)).map((v) => [v.kod, v.nazov] as [string, string]),
])
const RE_KOD = new RegExp(`${UVODZOVKA_L}${NIE_PISMENO_PRED}(${podlaDlzky([...KODY.keys()])})${NIE_PISMENO_ZA}[\`“"”'«»‘]?`, 'giu')
const RE_UUID = /\s*\(?\s*(?:id\s*[:=]?\s*)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s*\)?/giu
const RE_ZDROJ_ID = /\s*\(?\s*zdrojId\s*[:=]?\s*[„"`]?[KH]\d{1,4}[“"`]?\s*\)?/gu

/** Veta s oddeľovačom za ňou: [veta, oddeľovač, veta, oddeľovač, …]. Hranica = .!?… a biely znak, alebo nový riadok. */
function rozdelNaVety(text: string): string[] {
  return text.split(/((?<=[.!?…])[ \t]+|[ \t]*\n+[ \t]*)/u)
}

function velkePrve(povodna: string, nova: string): string {
  const p = povodna.trimStart()
  const i = nova.search(/\p{L}/u)
  if (i < 0 || !/^[-–•*\d.)\s]*\p{Lu}/u.test(p)) return nova
  return nova.slice(0, i) + nova.charAt(i).toLocaleUpperCase('sk') + nova.slice(i + 1)
}

/** Očistí jednu vetu; null = veta sa vynechá. */
function ocistiVetu(veta: string): string | null {
  if (!RE_NASTROJ.test(veta)) return veta
  let t = veta.replace(RE_SLOVESO, (cele: string, _sloveso: string, nastroj: string) => {
    const cinnost = CINNOSTI_NASTROJOV[nastroj.toLowerCase()]
    return cinnost ?? cele
  })
  t = t.replace(RE_ODKAZ_V_ZATVORKE, '').replace(RE_ODKAZ_PREDLOZKOU, '')
  if (RE_NASTROJ.test(t)) return null
  t = t.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,;:!?…])/g, '$1')
  return velkePrve(veta, t)
}

/**
 * Interné id dynamického konfigurátora, ktoré sa v bežnom texte nevyskytne: s číslicou alebo veľkým písmenom vo
 * vnútri („f60x60“, „h10“, „bezpDvere“), aspoň 3 znaky. Slová ako „biela“, „typ“, „stena“ sa nenahrádzajú – sú to
 * bežné slová a model ich dostal ako názvy.
 */
export function jeBezpecneId(id: string): boolean {
  return id.length >= 3 && /^[a-z][a-zA-Z0-9_-]*$/.test(id) && (/\d/.test(id) || /[a-z][A-Z]/.test(id))
}

function reKodov(kody: ReadonlyMap<string, string>): RegExp | null {
  const ids = [...kody.keys()].filter(jeBezpecneId)
  return ids.length > 0 ? new RegExp(`${UVODZOVKA_L}${NIE_PISMENO_PRED}(${podlaDlzky(ids)})${NIE_PISMENO_ZA}[\`“"”'«»‘]?`, 'gu') : null
}

/**
 * Nahradí kódy názvami a vynechá UUID, zdrojId a značky tučného písma (`**` – rozhranie text neformátuje, hviezdičky by
 * ostali v texte); bez zmeny viet. `kody` = interné id dynamických konfigurátorov.
 */
function nahradKody(text: string, kody?: ReadonlyMap<string, string>): string {
  const re = kody ? reKodov(kody) : null
  const t = re ? text.replace(re, (_cele: string, id: string) => `„${kody?.get(id) ?? id}“`) : text
  return t
    .replace(RE_KOD, (_cele: string, kod: string) => `„${KODY.get(kod.toLowerCase()) ?? kod}“`)
    .replace(RE_UUID, '')
    .replace(RE_ZDROJ_ID, '')
    .replace(/\*\*/g, '')
    .replace(/„„/g, '„')
    .replace(/““/g, '“')
}

/**
 * Očistí časť textu (bez orezania okrajov – kúsky streamu sa skladajú za sebou). Vety, ktoré by po vynechaní
 * nástroja nedávali zmysel, sa vynechajú aj s oddeľovačom za nimi.
 */
export function ocistiCast(text: string, kody?: ReadonlyMap<string, string>): string {
  if (text === '') return text
  const casti = rozdelNaVety(text)
  let out = ''
  for (let i = 0; i < casti.length; i += 2) {
    const veta = casti[i] ?? ''
    const oddelovac = casti[i + 1] ?? ''
    const cista = ocistiVetu(veta)
    if (cista === null || (cista.trim() === '' && veta.trim() !== '')) {
      // vynechaná veta: nový riadok za ňou ostane, ak oddeľoval odseky (a predchádzajúci text ho ešte nemá)
      if (oddelovac.includes('\n') && out !== '' && !out.endsWith('\n')) out = out.replace(/[ \t]+$/, '') + oddelovac.replace(/^[ \t]+/, '')
      continue
    }
    out += cista + oddelovac
  }
  return nahradKody(out, kody)
}

/** Očistí celý text pre používateľa (poistka + orezanie okrajov). */
export function ocistiText(text: string, kody?: ReadonlyMap<string, string>): string {
  return ocistiCast(text, kody).replace(/[ \t]+$/gm, '').trim()
}

/** Očistí zoznam (kroky, otázky, poznámky): prázdne položky po očistení vypadnú. */
export function ocistiZoznam(zoznam: readonly string[]): string[] {
  return zoznam.map((x) => ocistiText(x)).filter((x) => x !== '')
}

/** Obsahuje text názov niektorého nástroja? (evaluácie, testy) */
export function obsahujeNazovNastroja(text: string): boolean {
  return RE_NASTROJ.test(text)
}

/**
 * Obsahuje text interný kód konfigurátora alebo výmery, UUID alebo zdrojId? `kody` = aj interné id dynamického
 * konfigurátora (iba tie, ktoré sa v bežnom texte nevyskytnú – `jeBezpecneId`). (evaluácie, testy)
 */
export function obsahujeInternyKod(text: string, kody?: ReadonlyMap<string, string>): boolean {
  RE_KOD.lastIndex = 0
  RE_UUID.lastIndex = 0
  RE_ZDROJ_ID.lastIndex = 0
  const re = kody ? reKodov(kody) : null
  const v = RE_KOD.test(text) || RE_UUID.test(text) || RE_ZDROJ_ID.test(text) || (re?.test(text) ?? false)
  RE_KOD.lastIndex = 0
  RE_UUID.lastIndex = 0
  RE_ZDROJ_ID.lastIndex = 0
  return v
}

/** Peňažná suma v texte („9 000 €“, „20,5 tis. €“, „150 EUR“) – evaluácie kontrolujú, že ju model nepísal. */
export function obsahujeSumu(text: string): boolean {
  return /\d[\d  .,]*\s?(?:tis\.?\s?)?(?:€|eur(?:a|o|ách)?\b)/iu.test(text)
}

/**
 * Očistenie streamu: text sa posiela po celých vetách (poistka potrebuje celú vetu, aby ju mohla vynechať).
 * `pridaj` vráti, čo sa smie poslať hneď; `dokonci` zvyšok na konci odpovede.
 */
export function ocistovacPrudu(kody?: ReadonlyMap<string, string>): { pridaj: (delta: string) => string; dokonci: () => string } {
  let zasobnik = ''
  return {
    pridaj(delta) {
      zasobnik += delta
      let koniec = -1
      for (const m of zasobnik.matchAll(/[.!?…][ \t]+|\n+/gu)) koniec = (m.index ?? 0) + m[0].length
      // dlhý text bez hranice vety: odošle sa po posledné slovo (názov nástroja medzeru nemá)
      if (koniec < 0 && zasobnik.length > 400) koniec = zasobnik.lastIndexOf(' ') + 1
      if (koniec <= 0) return ''
      const hotove = zasobnik.slice(0, koniec)
      zasobnik = zasobnik.slice(koniec)
      return ocistiCast(hotove, kody)
    },
    dokonci() {
      const zvysok = zasobnik
      zasobnik = ''
      return ocistiCast(zvysok, kody)
    },
  }
}
