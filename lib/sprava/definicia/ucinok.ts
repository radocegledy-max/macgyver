/**
 * Parameter bez účinku (kolo k23 b-B3, rozhodnutie R8): po úprave dlaždice parameter, ktorý predtým menil množstvo,
 * cenu alebo súčasti, už nemení nič z toho – iba názov riadku (alebo vôbec nič). Napríklad „Počíta sa: Vždy“ pri
 * veličine Strop: prepínač „Stropy“ v zákazke potom mení iba „stien a stropov“ ↔ „stien“. Editor to povie vetou
 * a uloží aj tak (neblokuje).
 *
 * Všeobecne podľa tvaru definície: účinok = odkaz na parameter kdekoľvek v dlaždici okrem názvov riadkov (dlaždice
 * aj súčastí) a viet v bloku (`parameter`, `zParametra`, `variant` – podmienky veličín, súčastí a parametrov, cena
 * podľa parametra, karty volieb, prepojenie, spotreba), alebo parameter, ktorý mení cenu sám (voľby s položkou cenníka,
 * príplatok, rezerva). Hlási sa iba parameter, ktorý účinok mal a stratil – informačný parameter, ktorý nikdy nič
 * nerátal, nie. Čisté funkcie.
 */
import type { Dlazdica, Id, Parameter } from '@/lib/kalkulacia/konfigurator/typy'

/** Kľúče, pod ktorými je odkaz na parameter tejto dlaždice. */
const ODKAZY = new Set(['parameter', 'zParametra', 'variant'])
/** Časti, ktoré menia iba text (názov riadku, vety v bloku) – účinok nie sú. */
const IBA_TEXT = new Set(['nazovRiadku', 'poznamky'])

/** Počet odkazov na parameter v hodnote (bez častí, ktoré menia iba text). */
function odkazy(x: unknown, id: Id): number {
  if (Array.isArray(x)) return x.reduce((s: number, y) => s + odkazy(y, id), 0)
  if (x === null || typeof x !== 'object') return 0
  let n = 0
  for (const [k, v] of Object.entries(x)) {
    if (IBA_TEXT.has(k)) continue
    if (ODKAZY.has(k) && v === id) n += 1
    else n += odkazy(v, id)
  }
  return n
}

/** Parameter mení cenu sám (voľby s položkou cenníka, príplatok, rezerva). */
function meniSam(p: Parameter): boolean {
  if (p.typ === 'priplatok' || p.typ === 'rezerva') return true
  return p.typ === 'cena' && p.volby.some((v) => v.katalog !== null)
}

/** Má parameter účinok na množstvo, cenu alebo súčasti? */
function maUcinok(dl: Dlazdica, p: Parameter): boolean {
  if (meniSam(p)) return true
  const ostatne = { ...dl, parametre: dl.parametre.filter((x) => x.id !== p.id) }
  // podmienka iného parametra (kedy sa ukáže) sa ráta – ten môže meniť cenu
  return odkazy(ostatne, p.id) > 0
}

/** Texty názvu riadku (dlaždice aj súčastí), ktoré parameter mení – „stien a stropov“, „stien“; voľba v názve „názov voľby“. */
function vNazve(dl: Dlazdica, id: Id): string[] {
  const out: string[] = []
  const casti = [...dl.nazovRiadku, ...dl.sucasti.flatMap((s) => s.nazovRiadku)]
  for (const c of casti) {
    if (typeof c !== 'object') continue
    if ('parameter' in c && c.parameter === id) out.push('názov voľby')
    else if ('text' in c && 'ak' in c && odkazy(c.ak, id) > 0) out.push(`„${c.text.trim()}“`)
  }
  return [...new Set(out)]
}

export type ParameterBezUcinku = { id: Id; nazov: string; vNazve: string[] }

/**
 * Parametre dlaždice `nova`, ktoré v `povodna` (uložená podoba) menili množstvo, cenu alebo súčasti a teraz už nie.
 * Nová dlaždica (`povodna` null) = nič.
 */
export function parametreBezUcinku(povodna: Dlazdica | null, nova: Dlazdica): ParameterBezUcinku[] {
  if (!povodna) return []
  const out: ParameterBezUcinku[] = []
  for (const p of nova.parametre) {
    const predtym = povodna.parametre.find((x) => x.id === p.id)
    if (!predtym || !maUcinok(povodna, predtym) || maUcinok(nova, p)) continue
    out.push({ id: p.id, nazov: p.nazov, vNazve: vNazve(nova, p.id) })
  }
  return out
}

/**
 * Veta o parametri bez účinku: „Parameter Stropy už nemení množstvo ani cenu – mení iba názov („stien a stropov“,
 * „stien“ v záložke Názov riadku).“; bez názvu „… už nemení množstvo, cenu ani názov – v zákazke nič nerobí.“
 */
export function vetaParametraBezUcinku(p: ParameterBezUcinku): string {
  if (p.vNazve.length === 0) return `Parameter ${p.nazov} už nemení množstvo, cenu ani názov – v zákazke nič nerobí.`
  return `Parameter ${p.nazov} už nemení množstvo ani cenu – mení iba názov (${p.vNazve.join(', ')} v záložke Názov riadku).`
}
