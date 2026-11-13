import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TRASY } from '@/lib/moduly'

/**
 * Obrazovka Správy pre rolu bez oprávnenia (napr. Rozpočtár na Používateľoch, Len na čítanie kdekoľvek v Správe):
 * zrozumiteľná veta namiesto chyby servera a cesta späť na Zákazky.
 */
export function BezOpravnenia({ nazov }: { nazov: string }) {
  return (
    <div data-rz="bez-opravnenia">
      <HlavickaObrazovky nadpis={nazov} />
      <div role="status" className="mt-8 max-w-2xl rounded-card bg-card-2 px-[18px] py-4">
        <p className="font-semibold text-ink">Nemáte oprávnenie</p>
        <p className="mt-1 text-sm text-ink-2">
          Túto časť Správy spravuje administrátor. Ak treba niečo zmeniť, napríklad údaje firmy v ponuke alebo prístup kolegu, obráťte sa na neho.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href={TRASY.zakazky} variant="secondary" size="md">
            Na zákazky
          </ButtonLink>
          <ButtonLink href={TRASY.ucet} variant="quiet" size="md">
            Môj účet
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}
