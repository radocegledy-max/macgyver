/**
 * Hlášky obchodu (stav ukladania, súbežná úprava, Späť / Znova). Vykresľuje ich UI ako tiché riadky `role="status"`
 * (ANALYZA R28, R42).
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import type { KlucEntity } from '@/lib/operacie'
import { rozlozKluc } from '@/lib/operacie'

export const TEXTY = {
  ulozene: 'Všetky zmeny sú uložené.',
  uklada: 'Ukladá sa…',
  chyba: 'Zmeny sa nepodarilo uložiť. Skontrolujte pripojenie a skúste to znova.',
  /** prihlásenie skončilo – zmeny čakajú v prehliadači (kolo k24 a-A3); pri lište bez bodky a s „Prihlásiť sa“ */
  neprihlaseny: 'Prihlásenie skončilo – zmeny sa neuložili',
  prihlasitSa: 'Prihlásiť sa',
  zamknute: 'Táto verzia rozpočtu je odoslaná a je iba na čítanie. Zmeny urobte v novej verzii.',
  /** odoslaná verzia, keď už novšia existuje – nie „v novej verzii“, pás má odkaz na najnovšiu (kolo k22 A2) */
  zamknuteNovsia: 'Táto verzia rozpočtu je odoslaná a je iba na čítanie. Zmeny sa robia v najnovšej verzii.',
  /** odoslaná verzia u používateľa s prístupom iba na čítanie – novú verziu vytvoriť nemôže (kolo k21 C5) */
  zamknuteCitanie: 'Táto verzia je odoslaná. Máte prístup iba na čítanie.',
  stara: 'Prezeráte staršiu verziu rozpočtu – je iba na čítanie. Zmeny robte v poslednej verzii.',
  /** staršia verzia u používateľa s prístupom iba na čítanie – zmeny robiť nemôže (kolo k22 A2, ako k21 C5) */
  staraCitanie: 'Prezeráte staršiu verziu rozpočtu. Máte prístup iba na čítanie.',
  ibaCitanie: 'Máte prístup iba na čítanie – zmeny nie je možné uložiť.',
  nicNaVratenie: 'Nie je čo vrátiť.',
  nicNaZopakovanie: 'Nie je čo zopakovať.',
  krokNeplatny: 'Tento krok sa už nedá vrátiť, lebo sa medzitým zmenili súvisiace údaje.',
  navrhNeexistuje: 'Návrh už nie je k dispozícii.',
  skusitZnova: 'Skúsiť znova',
  /** krátko pri spodnej lište po uložení zmien, ktoré čakali (bez pripojenia, pomalá sieť – kolo k23 a-A2) */
  ulozeneKratko: 'Uložené',
} as const

const CAS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Bratislava',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** ISO čas → „11. 11. 2026 o 22:05“ v časovom pásme Europe/Bratislava; neplatný čas → „“. */
export function formatujCas(iso: string): string {
  const datum = new Date(iso)
  if (Number.isNaN(datum.getTime())) return ''
  const casti = Object.fromEntries(CAS.formatToParts(datum).map((c) => [c.type, c.value]))
  return `${Number(casti.day)}. ${Number(casti.month)}. ${casti.year} o ${casti.hour}:${casti.minute}`
}

/**
 * Entita v akuzatíve pre hlášku: „položku „Stierkovanie stien““, „výmeru „Plocha stien““, „miestnosť „WC““,
 * „konfigurátor „Okná““, „nastavenia zákazky“.
 */
export function nazovEntity(kluc: KlucEntity, ...rozpocty: Rozpocet[]): string {
  const { typ, id } = rozlozKluc(kluc)
  for (const r of rozpocty) {
    if (typ === 'polozka') {
      const p = r.moduly.flatMap((m) => m.polozky).find((x) => x.id === id)
      if (p) return `položku „${p.predmet || 'bez názvu'}“`
    } else if (typ === 'sekcia') {
      const s = r.moduly.flatMap((m) => m.sekcie).find((x) => x.id === id)
      if (s) return `sekciu „${s.nazov}“`
    } else if (typ === 'vymera') {
      const v = r.vymery.find((x) => x.kod === id)
      if (v) return `výmeru „${v.nazov}“`
    } else if (typ === 'miestnost') {
      // miestnosť zo Výmer (kolo k23 a-A3 – dvaja naraz v jednom byte)
      const m = r.miestnosti.find((x) => x.kod === id)
      if (m) return `miestnosť „${m.nazov}“`
    } else if (typ === 'modul') {
      // v rozhraní je modul „konfigurátor“ (kolo k23 a-A3 – oznam konfliktu pri lište)
      const m = r.moduly.find((x) => x.kod === id)
      if (m) return `konfigurátor „${m.nazov}“`
    }
  }
  return typ === 'rozpocet' ? 'nastavenia zákazky' : 'údaje'
}

const velkym = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Čo urobiť po konflikte (fáza C k23): zmenu spraviť znova nad aktuálnym stavom. */
const ZNOVA = 'Ak ju ešte chcete, spravte ju znova.'

/**
 * „Položku „Stierkovanie stien“ medzitým zmenil používateľ Eva Nováková 11. 11. 2026 o 22:05. …“. Keď sa neuložilo
 * Vrátiť (Znova), veta to povie – nie ticho (kolo k23 a-A3): „Vrátiť sa nedalo: položku … medzitým zmenil …“.
 */
export function textKonfliktu(nazov: string, kto: string, kedy: string, cin: 'spat' | 'znova' | null = null): string {
  const cas = formatujCas(kedy)
  const kto2 = `používateľ ${kto}${cas ? ` ${cas}` : ''}`
  if (cin) return `${cin === 'spat' ? 'Vrátiť' : 'Zopakovať'} sa nedalo: ${nazov} medzitým zmenil ${kto2}. Zobrazuje sa aktuálny stav.`
  // „Zopakovať moju zmenu“ nie je (voľby konfigurátora sa ukladajú celé – kolo k23 a-A3) – veta povie, čo urobiť (fáza C)
  return `${velkym(nazov)} medzitým zmenil ${kto2}. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. ${ZNOVA}`
}

/**
 * Čerstvý stav zo servera zahodil kroky Vrátiť, lebo ich entitu medzitým zmenil niekto iný (kolo k23 a-A3): „Konfigurátor
 * „Elektroinštalácia“ medzitým zmenil používateľ Kópia Admin. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam
 * už Vrátiť nevráti.“ Bez mena „iný používateľ“.
 */
export function textObnovy(nazov: string, kto: string | null): string {
  return `${velkym(nazov)} medzitým zmenil ${kto ? `používateľ ${kto}` : 'iný používateľ'}. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.`
}

/** „Neuložené (3) – bez pripojenia“ pri spodnej lište (kolo k23 a-A2); `zmeny` = počet neuložených zmien. */
export function textNeulozenych(zmeny: number, bezPripojenia: boolean): string {
  return `Neuložené (${zmeny}) – ${bezPripojenia ? 'bez pripojenia' : 'nepodarilo sa uložiť'}`
}

/** Kto na zákazke pred chvíľou robil (z histórie zmien – `lib/data/jadro/pritomnost.ts`): meno a kde (konfigurátor, Výmery). */
export type OsobaNaZakazke = { meno: string; kde: string | null }

const zoznamSA = (casti: readonly string[]) => (casti.length < 2 ? casti.join('') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * Tichý riadok v hlavičke zákazky (kolo k23 a-A3): „Zákazku pred chvíľou upravoval aj používateľ Kópia Admin
 * (Elektroinštalácia)“; viac ľudí „… upravovali aj používatelia A (Výmery) a B“. Nikto iný → null. „používateľ“ ako
 * v hláške konfliktu – sloveso nezávisí od rodu mena.
 */
export function vetaUpravovali(osoby: readonly OsobaNaZakazke[]): string | null {
  if (osoby.length === 0) return null
  const zoznam = zoznamSA(osoby.map((o) => (o.kde ? `${o.meno} (${o.kde})` : o.meno)))
  return osoby.length === 1 ? `Zákazku pred chvíľou upravoval aj používateľ ${zoznam}` : `Zákazku pred chvíľou upravovali aj používatelia ${zoznam}`
}

/** Verziu, v ktorej rozpočtár pracoval, medzitým niekto odoslal (a možno vytvoril novšiu) – odpoveď servera „uzamknutá“. */
export type ZamknutieVerzie = {
  /** číslo verzie, v ktorej rozpočtár pracoval */
  cislo: number
  /** kto ju odoslal (null = nevedno) */
  odoslal: string | null
  /** novšia verzia, ak už je (kolo k23 a-B6) */
  novsia: { cislo: number; vytvoril: string | null } | null
}

const ktoSlovom = (meno: string | null) => (meno ? `používateľ ${meno}` : 'iný používateľ')

/**
 * Veta oznamu pri lište po odpovedi „uzamknutá“ (kolo k23 a-B6): „Verziu 4 medzitým vytvoril používateľ Kópia Admin –
 * vaša posledná zmena sa neuložila.“ (čin „Otvoriť verziu 4“ pridá obrazovka), bez novšej „Verziu 3 medzitým odoslal
 * klientovi používateľ … – vaša posledná zmena sa neuložila.“
 */
export function vetaZamknutia(z: ZamknutieVerzie): string {
  if (z.novsia) return `Verziu ${z.novsia.cislo} medzitým vytvoril ${ktoSlovom(z.novsia.vytvoril)} – vaša posledná zmena sa neuložila.`
  return `Verziu ${z.cislo} medzitým odoslal klientovi ${ktoSlovom(z.odoslal)} – vaša posledná zmena sa neuložila.`
}

/**
 * Riadok stavu ukladania pri spodnej lište (kolo k23 a-A2): text a či ponúknuť „Skúsiť znova“; `prihlasit` = „Prihlásiť
 * sa“ (prihlásenie skončilo – kolo k24 a-A3).
 */
export type StavPriListe = { text: string; skusitZnova: boolean; prihlasit?: true }

/**
 * Stav ukladania pri spodnej lište – tichý text, žiadny poplach (kolo k23 a-A2): chyba → „Neuložené (3) – bez
 * pripojenia“ so „Skúsiť znova“; ukladanie, ktoré trvá (`dlho` – po chvíli alebo po chybe) → „Ukladá sa…“; krátko po
 * uložení toho, čo bolo vidno (`prave`) → „Uložené“; bežné rýchle uloženie nič (obrazovka nebliká). Prihlásenie skončilo
 * (kolo k24 a-A3) → „Prihlásenie skončilo – zmeny sa neuložili“ s „Prihlásiť sa“, kým sa zmeny neuložia.
 */
export function stavPriListe(
  u: { stav: string; zmeny: number },
  { bezPripojenia, dlho, prave }: { bezPripojenia: boolean; dlho: boolean; prave: boolean },
): StavPriListe | null {
  if (u.stav === 'neprihlaseny') return { text: TEXTY.neprihlaseny, skusitZnova: false, prihlasit: true }
  if (u.stav === 'chyba') return { text: textNeulozenych(u.zmeny, bezPripojenia), skusitZnova: true }
  if (u.stav === 'uklada' && dlho) return { text: TEXTY.uklada, skusitZnova: false }
  if (u.stav === 'ulozene' && prave) return { text: TEXTY.ulozeneKratko, skusitZnova: false }
  return null
}
