import { count, eq } from 'drizzle-orm'
import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { Stranka } from '@/components/ram/Stranka'
import { PrehladSpravy } from '@/components/sprava/PrehladSpravy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { dodavatel, firma, katalogPolozka } from '@/lib/db/schema'
import { pocetAktivnychProjektovDiktatoraDb } from '@/lib/data/diktator'
import { nacitajSablonuHarmonogramuDb } from '@/lib/data/harmonogram'
import { plural } from '@/lib/kalkulacia/format'
import { MODULY } from '@/lib/moduly'
import { skupinySpravy, type KlucSpravy } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Číselníky a nastavenia' }

/**
 * Správa – Geppetto „Číselníky a nastavenia“ (`lookups.js`):
 * živé vyhľadávanie, číslované zoskupené karty s živými počtami z databázy a systémové pravidlá.
 */
export default async function SpravaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const skupiny = skupinySpravy(pouzivatel.rola)
  if (skupiny.length === 0) return <BezOpravnenia nazov="Správa" />

  const [[polozky], [dodavatelia], [firmy], harmonogramSablona, diktatorPocty] = await Promise.all([
    db().select({ pocet: count() }).from(katalogPolozka).where(eq(katalogPolozka.aktivna, true)),
    db().select({ pocet: count() }).from(dodavatel).where(eq(dodavatel.aktivny, true)),
    db().select({ pocet: count() }).from(firma),
    nacitajSablonuHarmonogramuDb(),
    pocetAktivnychProjektovDiktatoraDb(),
  ])

  const pocty: Partial<Record<KlucSpravy, string>> = {
    cennik: plural(polozky?.pocet ?? 0, 'položka', 'položky', 'položiek'),
    dodavatelia: plural(dodavatelia?.pocet ?? 0, 'dodávateľ', 'dodávatelia', 'dodávateľov'),
    konfiguratory: `${MODULY.length} modulov`,
    harmonogram: `${harmonogramSablona.sablona.profesie.length} profesií`,
    diktator: plural(diktatorPocty.aktivne, 'projekt', 'projekty', 'projektov'),
    firma: plural(firmy?.pocet ?? 0, 'firma', 'firmy', 'firiem'),
  }

  const dataSkupin = skupiny.map((s) => ({
    kluc: s.kluc,
    nazov: s.nazov,
    obrazovky: s.obrazovky.map((o) => {
      const kluc = o.kluc as KlucSpravy
      return {
        kluc,
        nazov: o.nazov,
        popis: o.popis,
        hodnota: pocty[kluc],
      }
    }),
  }))

  return (
    <Stranka>
      <PrehladSpravy skupiny={dataSkupin} admin={pouzivatel.rola === 'admin'} />
    </Stranka>
  )
}
