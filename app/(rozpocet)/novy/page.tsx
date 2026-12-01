import type { Metadata } from 'next'
import { Stranka } from '@/components/ram/Stranka'
import { KontextSprievodcu } from '@/components/sprievodca/KontextSprievodcu'
import { Sprievodca } from '@/components/sprievodca/Sprievodca'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'AI sprievodca' }

/**
 * AI sprievodca novej zákazky (Vzhľad B §4.8); `?popis=` predvyplní poznámku zadania (príkaz agenta). Rola Len na čítanie zákazku zakladať nesmie – namiesto formulára
 * dostane tichý box s vetou prečo a cestou na Zákazky (server to overuje aj v POST /api/ai/sprievodca a v `pouziPlan`).
 */
export default async function NovyStranka({ searchParams }: PageProps<'/novy'>) {
  const pouzivatel = await vyzadujPouzivatela()
  // agent: „nová zákazka <dlhý popis>“ otvorí sprievodcu s predvyplneným popisom (poznámka zadania)
  const { popis } = await searchParams
  if (await smieUpravovat(pouzivatel)) return <Sprievodca popis={typeof popis === 'string' ? popis.slice(0, 2000) : ''} />
  return (
    <Stranka>
      <HlavickaObrazovky nadtitul={<KontextSprievodcu />} nadpis="Máte prístup len na čítanie" />
      <TichyBlok ikona="pouzivatel" className="mt-6 max-w-[760px]">
        <p className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
          Novú zákazku môže založiť správca alebo rozpočtár. Existujúce zákazky si môžete pozrieť v Zákazkách.
        </p>
        <ButtonLink href={TRASY.zakazky} variant="secondary">
          Na zákazky
        </ButtonLink>
      </TichyBlok>
    </Stranka>
  )
}
