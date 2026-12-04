import { count, eq } from 'drizzle-orm'
import type { Metadata } from 'next'
import { DashboardPrehlad } from '@/components/dashboard/DashboardPrehlad'
import { Stranka } from '@/components/ram/Stranka'
import { stavAgenta } from '@/lib/agent/akcie'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { pocetAktivnychProjektovDiktatoraDb } from '@/lib/data/diktator'
import { firmyNaVyber } from '@/lib/data/firmy'
import { zoznamRozsiahlychProjektovDb } from '@/lib/data/projekty'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { zoznamZakaziek } from '@/lib/data/zakazky'
import { db } from '@/lib/db/klient'
import { dodavatel, katalogPolozka } from '@/lib/db/schema'
import { modulPodlaKodu } from '@/lib/moduly'
import { vidiSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Dashboard' }

/**
 * Hlavný Dashboard (`/`): predvolená obrazovka po prihlásení, pri ťuknutí na logo MacGyver aj pri otvorení PWA.
 * Funguje aj na prázdnej databáze bez aktívnej zákazky.
 */
export default async function DashboardStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const [zakazky, rozsiahleProjekty, aktivny, upravy, firmy, agent, cennikPocty, dodavateliaPocty, diktatorPocty] = await Promise.all([
    zoznamZakaziek(),
    zoznamRozsiahlychProjektovDb(),
    nacitajAktivnyRozpocetAkJe(),
    smieUpravovat(pouzivatel),
    firmyNaVyber(),
    stavAgenta(),
    db().select({ pocet: count() }).from(katalogPolozka).where(eq(katalogPolozka.aktivna, true)),
    db().select({ pocet: count() }).from(dodavatel).where(eq(dodavatel.aktivny, true)),
    pocetAktivnychProjektovDiktatoraDb(),
  ])
  const skripty = agent.ok ? agent.stav.skripty.map(({ id, nazov, popis }) => ({ id, nazov, popis })) : []
  const aktivneKonfiguratory = (aktivny?.rozpocet.moduly ?? []).flatMap((m) => {
    if (!m.zapnuty) return []
    const cislo = modulPodlaKodu(m.kod)?.cislo
    if (cislo === undefined) return []
    return [{ kod: m.kod, cislo, nazov: m.nazov, pocetPoloziek: m.polozky.length }]
  })

  return (
    <Stranka>
      <DashboardPrehlad
        pouzivatelMeno={pouzivatel.meno}
        zakazky={zakazky}
        rozsiahleProjekty={rozsiahleProjekty}
        pocetPoloziekCennika={cennikPocty[0]?.pocet ?? 0}
        pocetDodavatelov={dodavateliaPocty[0]?.pocet ?? 0}
        pocetProjektovDiktatora={diktatorPocty.aktivne}
        aktivnaId={aktivny?.zakazka.id ?? null}
        aktivneKonfiguratory={aktivneKonfiguratory}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
        vidiSpravu={vidiSpravu(pouzivatel.rola)}
        firmy={firmy.ok ? firmy.firmy : []}
        skripty={skripty}
      />
    </Stranka>
  )
}
