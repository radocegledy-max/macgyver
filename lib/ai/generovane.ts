/**
 * Generované riadky dynamického konfigurátora v AI vrstve (docs/KONFIGURATOR-DYNAMICKY.md §5.4): riadok s `konfigKluc`
 * vzniká z volieb konfigurátora a mení sa iba voľbou. AI jeho názov, množstvo, cenu ani umiestnenie nenavrhne –
 * nástroj odmietne úpravu, odstránenie aj presun generovaného riadku zrozumiteľnou vetou pre model aj rozpočtára.
 * Strážca na serveri by takú dávku aj tak odmietol (`CHYBA_GENEROVANEHO`, lib/konfigurator/dynamicky/overenie.ts).
 */
import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { cisloNaDveMiesta } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'

/** „Riadok vzniká z voľby konfigurátora 01 – navrhnite zmenu voľby v konfigurátore.“ */
export function hlaskaGenerovaneho(cisloModulu: number): string {
  return `Riadok vzniká z voľby konfigurátora ${cisloNaDveMiesta(cisloModulu)} – navrhnite zmenu voľby v konfigurátore.`
}

/** Generovaný riadok, ktorý by operácie menili (úprava, odstránenie, presun); null = žiadny. */
export function menenyGenerovany(r: Pick<Rozpocet, 'moduly'>, operacie: readonly Operacia[]): { modul: Modul; polozka: Polozka } | null {
  for (const o of operacie) {
    if (o.typ !== 'polozka.uprav' && o.typ !== 'polozka.odstran' && o.typ !== 'polozka.presun') continue
    const modul = r.moduly.find((m) => m.kod === o.modul)
    const polozka = modul?.polozky.find((p) => p.id === o.id)
    if (modul && polozka && polozka.konfigKluc !== null) return { modul, polozka }
  }
  return null
}

/** Hláška pre model, ak by operácie menili generovaný riadok; null = operácie generované riadky nemenia. */
export function kontrolaGenerovanych(r: Pick<Rozpocet, 'moduly'>, operacie: readonly Operacia[]): string | null {
  const g = menenyGenerovany(r, operacie)
  return g ? hlaskaGenerovaneho(g.modul.poradie) : null
}
