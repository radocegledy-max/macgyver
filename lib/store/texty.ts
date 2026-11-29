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

/** Entita v akuzatíve pre hlášku: „položku „Stierkovanie stien““, „výmeru „Plocha stien““, „nastavenia zákazky“. */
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
    } else if (typ === 'modul') {
      const m = r.moduly.find((x) => x.kod === id)
      if (m) return `modul „${m.nazov}“`
    }
  }
  return typ === 'rozpocet' ? 'nastavenia zákazky' : 'údaje'
}

/** „Položku „Stierkovanie stien“ medzitým zmenil používateľ Eva Nováková 11. 11. 2026 o 22:05. …“ */
export function textKonfliktu(nazov: string, kto: string, kedy: string): string {
  const cas = formatujCas(kedy)
  const objekt = nazov.charAt(0).toUpperCase() + nazov.slice(1)
  return `${objekt} medzitým zmenil používateľ ${kto}${cas ? ` ${cas}` : ''}. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.`
}
