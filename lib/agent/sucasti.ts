/**
 * Súčasť dlaždice v príkaze „zmeň …“ (kolo k24, a-B7): „zmeň penetráciu na hĺbkovú“ – penetrácia nie je dlaždica, je
 * súčasťou dlaždíc materiálu (Materiál na stierkovanie, Materiál na nivelizáciu). Agent nič nehádá ani nemení – povie, kde
 * súčasť je, a ponúkne „Otvoriť“ na krok prvej (zapnutej) takej dlaždice. Čisté funkcie nad definíciou.
 */
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import type { DlazdicaPrikazu, Rozpoznanie, SucastiDlazdicePrikazu } from './prikaz'
import { zoznam } from './texty'

/**
 * Súčasti dlaždíc, ktoré príkaz pozná (`KontextPrikazu.sucasti`): iba dlaždice, ktoré pravidlo príkazu vidí (`dlazdice` –
 * `dlazdicePrikazu`), v poradí konfigurátora, bez súčasti, ktorá nesie dlaždicu bez hlavného riadku (`hlavna` – jej názov
 * je názov dlaždice). Dlaždica bez ďalších súčastí sa vynechá.
 */
export function sucastiDlazdic(definicia: DefiniciaKonfiguratora, dlazdice: readonly Pick<DlazdicaPrikazu, 'id' | 'zapnuta'>[]): SucastiDlazdicePrikazu[] {
  const vidno = new Map(dlazdice.map((d) => [d.id, d.zapnuta]))
  const out: SucastiDlazdicePrikazu[] = []
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const zapnuta = vidno.get(dl.id)
      if (zapnuta === undefined) continue
      const sucasti = [...new Set(dl.sucasti.filter((s) => !s.hlavna && s.nazov.trim() !== '').map((s) => s.nazov.trim()))]
      if (sucasti.length > 0) out.push({ id: dl.id, nazov: dl.nazov, krok: krok.id, zapnuta, sucasti })
    }
  }
  return out
}

/** Najviac menovaných dlaždíc vo vete súčasti (ďalšie počtom). */
const NAJVIAC_DLAZDIC = 3

/**
 * „Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju tam.“, viac dlaždíc „… je v dlaždiciach Materiál na
 * stierkovanie a Materiál na nivelizáciu – zmeníte ju tam.“, od štyroch „… A, B, C a 3 ďalších – …“ (ako „… je v dlaždici …
 * – pridajte ju tam“ v Zvyčajne aj).
 */
export function vetaSucasti(s: NonNullable<Extract<Rozpoznanie, { druh: 'zmenit' }>['sucast']>): string {
  const nazvy = [...new Set(s.dlazdice.map((d) => d.nazov))]
  const zvysok = nazvy.length - NAJVIAC_DLAZDIC
  const ktore = zvysok > 0 ? `${nazvy.slice(0, NAJVIAC_DLAZDIC).join(', ')} a ${zvysok === 1 ? '1 ďalšej' : `${zvysok} ďalších`}` : zoznam(nazvy)
  return `${s.nazov} je v ${nazvy.length === 1 ? 'dlaždici' : 'dlaždiciach'} ${ktore} – zmeníte ju tam.`
}
