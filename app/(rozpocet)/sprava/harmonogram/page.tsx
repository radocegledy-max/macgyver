import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { Stranka } from '@/components/ram/Stranka'
import { SpravaHarmonogramu } from '@/components/sprava/harmonogram/SpravaHarmonogramu'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajSablonuHarmonogramuDb } from '@/lib/data/harmonogram'
import { smieVidietSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Harmonogram a profesie' }

/** Správa → Harmonogram a profesie (`/sprava/harmonogram`): Admin upravuje, Rozpočtár číta. */
export default async function SpravaHarmonogramStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('harmonogram', pouzivatel.rola)) {
    return <BezOpravnenia nazov="Harmonogram a profesie" />
  }
  const { sablona, vlastna } = await nacitajSablonuHarmonogramuDb()
  return (
    <Stranka>
      <SpravaHarmonogramu pociatocna={sablona} vlastna={vlastna} admin={pouzivatel.rola === 'admin'} />
    </Stranka>
  )
}
