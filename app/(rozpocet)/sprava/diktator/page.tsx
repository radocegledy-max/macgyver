import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { Stranka } from '@/components/ram/Stranka'
import { SpravaDiktatora } from '@/components/sprava/diktator/SpravaDiktatora'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajStavDiktatoraDb } from '@/lib/data/diktator'
import { smieVidietSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Diktátor · Správa' }

export default async function SpravaDiktatoraStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('diktator', pouzivatel.rola)) {
    return <BezOpravnenia nazov="Diktátor" />
  }

  const stav = await nacitajStavDiktatoraDb()
  const interni = stav.osoby.filter((o) => !o.externe)

  return (
    <Stranka>
      <SpravaDiktatora
        pociatocneNastavenia={stav.nastavenia}
        firmy={stav.firmy}
        interniPouzivatelia={interni}
        admin={pouzivatel.rola === 'admin'}
      />
    </Stranka>
  )
}
