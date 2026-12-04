import type { Metadata } from 'next'
import { ObrazovkaDiktatora } from '@/components/diktator/ObrazovkaDiktatora'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajStavDiktatoraDb } from '@/lib/data/diktator'
import { pripravProjektZoZakazky } from '@/lib/diktator/akcie'
import { vidiSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Diktátor · Termínovanie projektov' }

export default async function DiktatorStranka({
  searchParams,
}: {
  searchParams: Promise<{ zakazka?: string | string[] }>
}) {
  const pouzivatel = await vyzadujPouzivatela()
  const [upravy, stav, params] = await Promise.all([
    smieUpravovat(pouzivatel),
    nacitajStavDiktatoraDb(),
    searchParams,
  ])

  const zakazkaParam = Array.isArray(params.zakazka) ? params.zakazka[0] : params.zakazka
  let pociatocnyNavrh = null
  let pociatocnePoradie: number | null = null

  if (zakazkaParam && zakazkaParam.trim()) {
    const imp = await pripravProjektZoZakazky(zakazkaParam.trim())
    if (imp.ok) {
      pociatocnyNavrh = imp.navrh
      pociatocnePoradie = imp.poradiePouzite
    }
  }

  return (
    <Stranka>
      <ObrazovkaDiktatora
        pociatocneNastavenia={stav.nastavenia}
        pociatocneProjekty={stav.projekty}
        firmy={stav.firmy}
        osoby={stav.osoby}
        zakazky={stav.zakazky}
        pociatocnyNavrh={pociatocnyNavrh}
        pociatocnePoradie={pociatocnePoradie}
        aktualnyPouzivatel={{ id: pouzivatel.id, meno: pouzivatel.meno }}
        upravy={upravy}
        vidiSpravu={vidiSpravu(pouzivatel.rola)}
      />
    </Stranka>
  )
}
