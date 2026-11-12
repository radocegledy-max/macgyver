import { ButtonLink } from '@/components/ui/Button'
import { TRASY } from '@/lib/moduly'

/**
 * Obrazovka Správy pre rolu bez oprávnenia (napr. Rozpočtár na Používateľoch, Len na čítanie kdekoľvek v Správe):
 * zrozumiteľná veta namiesto chyby servera. Nadpis a karta v štýle ostatných obrazoviek (R20).
 */
export function BezOpravnenia({ nazov }: { nazov: string }) {
  return (
    <>
      <p className="text-sm font-medium text-ink-2">Správa</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">{nazov}</h1>
      <section role="status" aria-labelledby="bez-opravnenia" className="mt-8 max-w-2xl rounded-3xl bg-card p-5 elev-card md:p-6">
        <h2 id="bez-opravnenia" className="font-display text-lg font-bold tracking-tight">
          Nemáte oprávnenie
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Túto časť Správy spravuje administrátor. Ak treba niečo zmeniť, napríklad údaje firmy v ponuke alebo prístup kolegu,
          obráťte sa na neho.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink href={TRASY.rozcestnik} variant="primary" size="md">
            Späť na rozcestník
          </ButtonLink>
          <ButtonLink href={TRASY.ucet} variant="secondary" size="md">
            Môj účet
          </ButtonLink>
        </div>
      </section>
    </>
  )
}
