import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { TRASY } from '@/lib/moduly'

/**
 * Obrazovka Správy pre rolu bez oprávnenia (napr. Rozpočtár na Používateľoch, Len na čítanie kdekoľvek v Správe) vo
 * Vzhľade B: nadpis obrazovky a tichý box s ikonou – „Nemáte oprávnenie“, veta, na koho sa obrátiť, a cesta späť na
 * Zákazky (vedľajšie tlačidlo) alebo Môj účet. Namiesto chyby servera.
 */
export function BezOpravnenia({ nazov }: { nazov: string }) {
  return (
    <div data-rz="bez-opravnenia">
      <HlavickaObrazovky nadpis={nazov} />
      <TichyBlok as="section" ikona="pouzivatel" role="status" className="mt-6 max-w-[760px] items-start!">
        <div className="min-w-0 flex-[1_1_320px] py-0.5">
          <p className="font-extrabold text-ink">Nemáte oprávnenie</p>
          <p className="mt-0.5 text-sm font-medium text-ink-2">
            Túto časť Správy spravuje administrátor. Ak treba niečo zmeniť, napríklad údaje firmy v ponuke alebo prístup kolegu, obráťte sa na neho.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href={TRASY.zakazky} variant="secondary" size="md">
              Na zákazky
            </ButtonLink>
            <ButtonLink href={TRASY.ucet} variant="quiet" size="md">
              Môj účet
            </ButtonLink>
          </div>
        </div>
      </TichyBlok>
    </div>
  )
}
