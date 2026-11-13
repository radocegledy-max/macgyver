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
    <main className="mx-auto w-full max-w-obsah px-4 pb-16 pt-8 md:px-6 md:pt-10">
      <p className="text-sm font-medium text-ink-2">Nová zákazka</p>
      <h1 className="mt-2 text-[30px] font-bold leading-[1.2] tracking-[-0.01em]">Sprievodca s AI plánom</h1>
      <Card as="section" className="mt-8 max-w-2xl p-5 md:p-6" aria-labelledby="rz-w-citatel">
        <h2 id="rz-w-citatel" className="font-display text-lg font-bold tracking-tight">
          Máte prístup len na čítanie
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Novú zákazku môže založiť Admin alebo Rozpočtár. Existujúce zákazky si môžete pozrieť v{' '}
          <Link href="/zakazky" className="font-semibold text-accent underline underline-offset-2">
            Zákazkách
          </Link>
          .
        </p>
      </Card>
    </main>
  )
}
