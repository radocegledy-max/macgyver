/**
 * Slová príkazu agenta – normalizácia a porovnanie bez diakritiky a veľkosti písmen (čisté funkcie, bez závislostí na
 * serveri). Slovenčina skloňuje („kúpeľňa“ / „kúpeľňu“, „podlaha“ / „podlahy“), preto slová sedia aj vtedy, keď sa
 * líši iba koncovka, a slovo príkazu môže byť začiatkom slova názvu („elektro“ → „Elektroinštalácia“).
 */
import { norm } from '@/lib/kalkulacia/format'

/** Bez diakritiky, malými písmenami, interpunkcia → medzera, jedna medzera medzi slovami. */
export function normalizujText(text: string): string {
  return norm(text)
    .replace(/[„“"'’‚‘«»()[\]{}!?¿¡:;…]/g, ' ')
    .replace(/[–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Slová textu (normalizované). */
export function slova(text: string): string[] {
  const t = normalizujText(text).replace(/[.,]+(?=\s|$)/g, ' ')
  return t.split(' ').filter(Boolean)
}

/** Krátke spojky a predložky, ktoré sa pri porovnaní fráz nerátajú. */
const VYPLN = new Set(['a', 'aj', 'i', 'z', 'zo', 'na', 'do', 's', 'so', 'v', 'vo', 'k', 'ku', 'o', 'pre', 'pri', 'po', 'od', 'za', 'the'])

/** Slová bez výplne (spojky, predložky). */
export function vyznamneSlova(text: string): string[] {
  return slova(text).filter((s) => !VYPLN.has(s))
}

function spolocnyZaciatok(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/**
 * Zhoda slova príkazu so slovom názvu: rovnaké slovo; slovo príkazu (aspoň 3 znaky) je začiatkom slova názvu
 * („elektro“ – „elektroinstalacia“); alebo rovnaký základ s inou koncovkou (spoločný začiatok aspoň 4 znaky a najviac
 * o 2 kratší ako kratšie slovo: „kupelnu“ – „kupelna“, „podlahy“ – „podlaha“).
 */
export function zhodaSlova(prikaz: string, nazov: string): boolean {
  if (prikaz === nazov) return true
  if (prikaz.length >= 3 && nazov.startsWith(prikaz)) return true
  const spolocne = spolocnyZaciatok(prikaz, nazov)
  return spolocne >= Math.max(4, Math.min(prikaz.length, nazov.length) - 2)
}

/**
 * To isté slovo v inom tvare (kolo k19 – názov štartu, pôvodné položky): rovnaké slovo alebo iná koncovka (`zhodaSlova`,
 * pri krátkych slovách iná posledná hláska ako pri miestnostiach – „izby“ / „izba“), nikdy iba začiatok slova: dĺžka sa
 * smie líšiť najviac o 2 znaky (slová do 4 znakov o 1). „spálňu“ = „spálňa“, „pás“ = „pásy“, „klimatizáciu“ =
 * „klimatizácia“; „obýv“ ≠ „obývačka“, „pás“ ≠ „pásky“.
 */
export function rovnakyTvar(a: string, b: string): boolean {
  if (a === b) return true
  const n = Math.min(a.length, b.length)
  if (Math.abs(a.length - b.length) > (n <= 4 ? 1 : 2)) return false
  if (zhodaSlova(a, b) || zhodaSlova(b, a)) return true
  return n >= 3 && a.slice(0, n - 1) === b.slice(0, n - 1)
}

/** Každé slovo `hladane` sedí s niektorým slovom `v` (poradie nerozhoduje). */
export function vsetkySlova(hladane: readonly string[], v: readonly string[]): boolean {
  return hladane.length > 0 && hladane.every((h) => v.some((s) => zhodaSlova(h, s)))
}

/**
 * Kľúč príkazu pre opakované príkazy a zápis úlohy: normalizovaný text bez interpunkcie (čísla ostávajú – „predaj na
 * 9000“ a „predaj na 9 000“ sú ten istý príkaz).
 */
export function klucPrikazu(text: string): string {
  return slova(text)
    .join(' ')
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1')
    .slice(0, 300)
}

/**
 * Pôvodný text bez prvých `pocet` slov (slová = úseky oddelené medzerou) – názov zákazky či skriptu sa tak vezme
 * s diakritikou a veľkými písmenami, ako ho používateľ napísal.
 */
export function zvysokTextu(text: string, pocet: number): string {
  const casti = text.trim().split(/\s+/)
  return casti
    .slice(pocet)
    .join(' ')
    .replace(/^[\s:–—-]+/, '')
    .replace(/^[„“"']+|[„“"'.]+$/g, '')
    .trim()
}

/** Prvé písmeno veľké („obývačka“ → „Obývačka“). */
export function velkymZaciatok(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('sk') + text.slice(1) : text
}

/**
 * Zákazky podľa čísla alebo časti názvu („otvor …“). Poradie zhôd: celé číslo presne, potom koniec čísla („otvor 012“),
 * napokon všetky slová názvu alebo časť čísla. Presné číslo má prednosť, lebo firmy číslujú každá zvlášť – „2026-001“
 * firmy bez predpony je zároveň koncom čísla „DD-2026-001“ firmy s predponou a agent by sa zbytočne pýtal, ktorú.
 */
export function zhodyZakaziek<T extends { cislo: string; nazov: string }>(riadky: readonly T[], text: string): T[] {
  const t = normalizujText(text)
  if (!t) return []
  const cislo = t.replace(/\s+/g, '')
  const rovnake = riadky.filter((r) => normalizujText(r.cislo) === cislo)
  if (rovnake.length > 0) return rovnake
  const koncovka = riadky.filter((r) => normalizujText(r.cislo).endsWith(cislo))
  if (koncovka.length > 0) return koncovka
  const slova = vyznamneSlova(t)
  return riadky.filter((r) => slova.length > 0 && (vsetkySlova(slova, vyznamneSlova(r.nazov)) || normalizujText(r.cislo).includes(t)))
}
