import type { Metadata } from 'next'
import { Stranka } from '@/components/ram/Stranka'
import { Sprievodca } from '@/components/sprievodca/Sprievodca'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'AI sprievodca' }

/**
 * AI sprievodca novej zákazky (Koncept 3 §4.8). Rola Len na čítanie zákazku zakladať nesmie – namiesto formulára
 * dostane jednu vetu prečo (server to overuje aj v POST /api/ai/sprievodca a v `pouziPlan`).
 */
export default async function NovyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (await smieUpravovat(pouzivatel)) return <Sprievodca />
  return (
    <Stranka>
      <div className="max-w-[640px]">
        <ButtonLink href={TRASY.zakazky} variant="quiet" size="tight" data-rz="spat-na-zakazky" className="mb-4 -ml-2">
          <Icon name="spat" />
          Späť na zákazky
        </ButtonLink>
        <HlavickaObrazovky
          nadtitul="Nová zákazka s AI sprievodcom"
          nadpis="Máte prístup len na čítanie"
          popis="Novú zákazku môže založiť Admin alebo Rozpočtár. Existujúce zákazky si môžete pozrieť v Zákazkách."
        />
      </div>
    </Stranka>
  )
}
