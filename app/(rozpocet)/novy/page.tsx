import type { Metadata } from 'next'
import Link from 'next/link'
import { Sprievodca } from '@/components/sprievodca/Sprievodca'
import { Card } from '@/components/ui/Card'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'

export const metadata: Metadata = { title: 'Sprievodca s AI plánom' }

/**
 * Sprievodca nového rozpočtu s AI plánom (Main:287–360). Rola Len na čítanie rozpočet zakladať nesmie – namiesto
 * formulára dostane vysvetlenie (server to overuje aj v POST /api/ai/sprievodca a v `pouziPlan`).
 */
export default async function NovyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (await smieUpravovat(pouzivatel)) return <Sprievodca />
  return (
    <main data-g="interier" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <p className="text-sm font-medium text-ink-2">Nový rozpočet</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Sprievodca s AI plánom</h1>
      <Card as="section" className="mt-8 max-w-2xl p-5 md:p-6" aria-labelledby="rz-w-citatel">
        <h2 id="rz-w-citatel" className="font-display text-lg font-bold tracking-tight">
          Máte prístup len na čítanie
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Nový rozpočet môže založiť Admin alebo Rozpočtár. Existujúce zákazky si môžete pozrieť v{' '}
          <Link href="/zakazky" className="font-semibold text-(--g-ink) underline underline-offset-2">
            Prehľade zákaziek
          </Link>
          .
        </p>
      </Card>
    </main>
  )
}
