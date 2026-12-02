import { count, eq } from 'drizzle-orm'
import type { Metadata } from 'next'
import Link from 'next/link'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { IKONA_SPRAVY } from '@/components/ram/ikonySpravy'
import { Stranka } from '@/components/ram/Stranka'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { dodavatel, firma, katalogPolozka } from '@/lib/db/schema'
import { plural } from '@/lib/kalkulacia/format'
import { MODULY } from '@/lib/moduly'
import { skupinySpravy, trasaSpravy, type KlucSpravy } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Správa' }

/**
 * Správa – Apple Settings rozcestník (Jozef HIG): na jednom čistom plátne tri logické skupiny
 * (Cenník · Konfigurátory · Firma) ako biele zoskupené karty s vlasovými čiarami, Apple squircle
 * ikonami, živými počtami a šípkou `›`. Funguje rovnako intuitívne na iPhone (1 ťuk zo spodného doku)
 * aj na desktope.
 */
export default async function SpravaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const skupiny = skupinySpravy(pouzivatel.rola)
  if (skupiny.length === 0) return <BezOpravnenia nazov="Správa" />

  const [[polozky], [dodavatelia], [firmy]] = await Promise.all([
    db().select({ pocet: count() }).from(katalogPolozka).where(eq(katalogPolozka.aktivna, true)),
    db().select({ pocet: count() }).from(dodavatel).where(eq(dodavatel.aktivny, true)),
    db().select({ pocet: count() }).from(firma),
  ])

  const pocty: Partial<Record<KlucSpravy, string>> = {
    cennik: plural(polozky?.pocet ?? 0, 'položka', 'položky', 'položiek'),
    dodavatelia: plural(dodavatelia?.pocet ?? 0, 'dodávateľ', 'dodávatelia', 'dodávateľov'),
    konfiguratory: `${MODULY.length} modulov`,
    firma: plural(firmy?.pocet ?? 0, 'firma', 'firmy', 'firiem'),
  }

  return (
    <Stranka>
      <HlavickaObrazovky
        nadpis="Správa"
        popis="Cenník, konfigurátory, číselník firiem (dodávateľov ponuky) a nastavenia aplikácie."
      />

      <div className="mt-6 grid max-w-[780px] gap-6" data-rz="sprava-prehlad">
        {skupiny.map((s) => (
          <section key={s.kluc} aria-labelledby={`sprava-skupina-${s.kluc}`}>
            <h2 id={`sprava-skupina-${s.kluc}`} className="stitok-stlpca mb-2 px-1 text-ink-2">
              {s.nazov}
            </h2>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {s.obrazovky.map((o) => {
                  const kluc = o.kluc as KlucSpravy
                  const hodnota = pocty[kluc]
                  const jeFirma = kluc === 'firma'
                  return (
                    <li key={o.kluc}>
                      <Link
                        href={trasaSpravy(kluc)}
                        className="flex min-h-[60px] items-center gap-3.5 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-5"
                      >
                        <span
                          aria-hidden="true"
                          className={
                            jeFirma
                              ? 'grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink'
                              : 'grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2'
                          }
                        >
                          <Icon name={IKONA_SPRAVY[o.kluc] ?? 'nastroj'} size={18} strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-bold leading-snug text-ink">{o.nazov}</span>
                          <span className="mt-0.5 block text-[13px] font-medium leading-snug text-ink-2">{o.popis}</span>
                        </span>
                        {hodnota && <span className="hidden shrink-0 text-[13px] font-semibold text-ink-2 num sm:inline">{hodnota}</span>}
                        <Icon name="chevron" size={16} className="shrink-0 text-ink-3" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        ))}
      </div>
    </Stranka>
  )
}
