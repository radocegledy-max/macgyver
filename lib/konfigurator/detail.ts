/**
 * Detail riadku nad rámec dizajnu – čisté mapovanie stavu na texty výberov (R53, R58): voľby „Väzba na výmeru“,
 * upozornenie na nesúlad MJ položky a výmery a cieľové sekcie „Presunúť do sekcie“. Hodnoty výmer počíta engine,
 * tu sa iba formátujú; zmeny robia operácie z `lib/operacie/polozky.ts`.
 */
import { rovnakaJednotkaVymery } from '@/lib/cennik/polozka'
import type { Polozka, Sekcia, VyhodnoteneVymery, Vymera } from '@/lib/kalkulacia'
import { fcislo, mjL, NB } from '@/lib/kalkulacia'

/** MJ výmery, keď ju výmera nemá (stránka Výmery, čipy výmer). */
const MJ_VYMERY = 'm2'

const mjVymery = (v: Pick<Vymera, 'mj'>) => v.mj.trim() || MJ_VYMERY

export type MoznostVazby = { kod: string; text: string }

/**
 * Voľby výberu „Väzba na výmeru“ (okrem „Bez väzby“): všetky výmery zákazky – zadané aj odvodené – v poradí stránky
 * Výmery, „Názov · hodnota jednotka“ ako čip v páse „Výmery bytu“ („Plocha stien · 72,80 m²“; bez hodnoty alebo pri
 * chybe výrazu „—“ ako karta výmery). Väzba na výmeru, ktorá v zákazke už nie je, ostane ako voľba s kódom, aby
 * výber ukázal skutočný stav.
 */
export function moznostiVazby(vymery: readonly Vymera[], vyhodnotene: VyhodnoteneVymery, vazba: string | null): MoznostVazby[] {
  const out = [...vymery]
    .sort((a, b) => a.poradie - b.poradie)
    .map((v): MoznostVazby => {
      const h = vyhodnotene.vymery[v.kod]?.hodnota ?? null
      return { kod: v.kod, text: `${v.nazov} · ${h === null ? '—' : fcislo(h, 2, 2)}${NB}${mjL(mjVymery(v))}` }
    })
  if (vazba !== null && !vymery.some((v) => v.kod === vazba)) out.push({ kod: vazba, text: `${vazba} · —` })
  return out
}

/**
 * Upozornenie pod výberom väzby: aktívna väzba a MJ položky iná než jednotka výmery (porovnanie ako pri návrhoch cien,
 * „m²“ = „m2“; dĺžka m = bm ako vo výbere „z výmery“) – „MJ nesedí: položka „ks“, výmera „m²“.“. Položka bez MJ ju
 * pri naviazaní dostane z výmery, preto prázdna MJ upozornenie nemá. Bez nesúladu → null.
 */
export function upozornenieMj(p: Pick<Polozka, 'mj' | 'vazba' | 'vazbaPrerusena'>, vymery: readonly Vymera[]): string | null {
  if (p.vazba === null || p.vazbaPrerusena || p.mj.trim() === '') return null
  const v = vymery.find((x) => x.kod === p.vazba)
  if (!v || rovnakaJednotkaVymery(p.mj, mjVymery(v))) return null
  return `MJ nesedí: položka „${mjL(p.mj.trim())}“, výmera „${mjL(mjVymery(v))}“.`
}

export type CielPresunu = { id: string; text: string }

/**
 * Cieľové sekcie „Presunúť do sekcie“: ostatné sekcie modulu v poradí, s poradovým číslom ako v hlavičke sekcie
 * („03 Interiérové dvere“ – rovnaké názvy sekcií sa tak dajú rozlíšiť). Modul s jedinou sekciou → [] (výber nie je).
 */
export function sekcieNaPresun(sekcie: readonly Sekcia[], aktualna: string): CielPresunu[] {
  return [...sekcie]
    .sort((a, b) => a.poradie - b.poradie)
    .map((s, i) => ({ id: s.id, text: `${String(i + 1).padStart(2, '0')} ${s.nazov}` }))
    .filter((s) => s.id !== aktualna)
}
