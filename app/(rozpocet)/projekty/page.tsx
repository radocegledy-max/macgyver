import type { Metadata } from 'next'
import { ArchivProjektov } from '@/components/projekty/ArchivProjektov'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { firmyNaVyber } from '@/lib/data/firmy'
import { zoznamRozsiahlychProjektovDb } from '@/lib/data/projekty'

export const metadata: Metadata = { title: 'Rozsiahle projekty' }

export default async function RozsiahleProjektyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const [projekty, firmy, upravy] = await Promise.all([
    zoznamRozsiahlychProjektovDb(),
    firmyNaVyber(),
    smieUpravovat(pouzivatel),
  ])

  return (
    <Stranka>
      <ArchivProjektov projekty={projekty} firmy={firmy.ok ? firmy.firmy : []} upravy={upravy} />
    </Stranka>
  )
}
