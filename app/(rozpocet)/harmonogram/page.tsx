import type { Metadata } from 'next'
import { ObrazovkaHarmonogramu } from '@/components/harmonogram/ObrazovkaHarmonogramu'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajHarmonogramZakazkyDb } from '@/lib/data/harmonogram'
import { vidiSpravu } from '@/lib/pohlady/sprava'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Harmonogram prác' }

/**
 * Krok 5 zákazky – Harmonogram prác a dodávok v nadväznostiach (`/harmonogram`).
 * Bez aktívnej zákazky presmeruje `nacitajVypocitanuZakazku` na `/zakazky`.
 */
export default async function HarmonogramStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const { aktivny } = await nacitajVypocitanuZakazku()
  const rozpocetVstup = {
    moduly: aktivny.rozpocet.moduly.map((m) => ({
      kod: m.kod,
      zapnuty: m.zapnuty,
      polozky: m.polozky.map((p) => ({ predmet: p.predmet, mnozstvo: p.mnozstvo })),
    })),
  }
  const [data, upravy] = await Promise.all([
    nacitajHarmonogramZakazkyDb(aktivny.zakazka.id, rozpocetVstup),
    smieUpravovat(pouzivatel),
  ])

  return (
    <Stranka>
      <ObrazovkaHarmonogramu
        zakazkaId={aktivny.zakazka.id}
        cisloZakazky={aktivny.zakazka.cislo}
        nazovZakazky={aktivny.zakazka.nazov}
        klient={aktivny.zakazka.klient}
        adresa={aktivny.zakazka.adresa}
        pociatocny={data.harmonogram}
        ulozeny={data.ulozeny}
        sablona={data.sablona}
        rozpocet={rozpocetVstup}
        upravy={upravy}
        vidiSpravu={vidiSpravu(pouzivatel.rola)}
      />
    </Stranka>
  )
}
