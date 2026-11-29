/**
 * Konfigurátory, ktoré menuje tichá veta definície (kolo k22 B6, docs/KOLO-K22.md R6): „… sa ráta v Elektroinštalácii.“,
 * „… zarátajte v Elektroinštalácii (…) alebo v Stavbe – práca (…).“, „… pridáte v konfigurátore Drez, batéria a vybavenie
 * kuchyne.“. Rozhoduje text vety (tvar definície), nie kód modulu: názov konfigurátora z katalógu (`lib/moduly`) s veľkým
 * začiatočným písmenom, za predložkou „v / vo“ (aj „v konfigurátore …“), v akomkoľvek páde – každé slovo názvu sa smie líšiť
 * koncovkou („Stavbe – práca“, „Elektroinštalácii“, „Kamenárstve“). Malým písmenom („do podhľadu“, „k podlahe“) to názov
 * konfigurátora nie je.
 *
 * Veta s menom konfigurátora dostane „Otvoriť <konfigurátor>“ (`vetyVyskytu` v pohlad.ts) a kontrolu súvislosti, ak potrebu
 * vety spozná slovník `POTREBY_POZNAMOK` (`suvislostiPoznamok` v suvislosti.ts).
 */
import { MODULY, type ModulKatalog } from '@/lib/moduly'

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '')
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Vzor názvu konfigurátora vo vete (bez diakritiky): kmeň každého slova a koncovka, prvé písmeno názvu veľké. */
function vzorNazvu(nazov: string): RegExp {
  const slova = bezDiakritiky(nazov).split(/[^\p{L}]+/u).filter(Boolean)
  const casti = slova.map((w, i) => {
    // kmeň: dlhé slovo bez posledných dvoch písmen, stredné bez posledného („Stavba“ → „Stav“, „práca“ → „prac“)
    const kmen = w.length >= 6 ? w.slice(0, -2) : w.length >= 4 ? w.slice(0, -1) : w
    const koncovka = w.length >= 6 ? 4 : 3
    const prve = kmen.charAt(0)
    const zaciatok = i === 0 ? escape(prve.toLocaleUpperCase('sk')) : `[${escape(prve.toLocaleLowerCase('sk'))}${escape(prve.toLocaleUpperCase('sk'))}]`
    return `${zaciatok}${escape(kmen.slice(1).toLocaleLowerCase('sk'))}\\p{L}{0,${koncovka}}`
  })
  return new RegExp(`(?<!\\p{L})[vV]o?\\s+(?:konfigur\\p{L}*\\s+)?${casti.join('[^\\p{L}]+')}(?!\\p{L})`, 'u')
}

const VZORY = new Map<string, RegExp>()
const vzor = (m: ModulKatalog) => {
  const v = VZORY.get(m.kod) ?? vzorNazvu(m.nazov)
  VZORY.set(m.kod, v)
  return v
}

/**
 * Konfigurátory, ktoré veta menuje (v poradí, ako idú vo vete), bez `okrem` (otvorený konfigurátor). Ak by jeden názov
 * sedel aj na začiatok iného na tom istom mieste, berie sa dlhší (presnejší).
 */
export function konfiguratoryVTexte(text: string, okrem?: string): ModulKatalog[] {
  const t = bezDiakritiky(text)
  const najdene: { m: ModulKatalog; od: number; dlzka: number }[] = []
  for (const m of MODULY) {
    if (m.kod === okrem) continue
    const x = vzor(m).exec(t)
    if (x) najdene.push({ m, od: x.index, dlzka: x[0].length })
  }
  return najdene
    .filter((a) => !najdene.some((b) => b !== a && b.od === a.od && b.dlzka > a.dlzka))
    .sort((a, b) => a.od - b.od)
    .map((x) => x.m)
}

/** Miesto v konfigurátore: „v Stavbe – práca“, iný názov „v konfigurátore Okná“ (ako vety skriptu). */
export const vKonfiguratore = (nazov: string) => (/^Stavba(\s|$)/.test(nazov) ? `v ${nazov.replace(/^Stavba/, 'Stavbe')}` : `v konfigurátore ${nazov}`)

/** Čin odkazu: „Otvoriť Stavbu – práca“, iný názov „Otvoriť konfigurátor Okná“. */
export const otvorit = (nazov: string) => (/^Stavba(\s|$)/.test(nazov) ? `Otvoriť ${nazov.replace(/^Stavba/, 'Stavbu')}` : `Otvoriť konfigurátor ${nazov}`)
