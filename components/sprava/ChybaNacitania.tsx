import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'

/**
 * Obrazovka Správy, ktorej údaje sa nepodarilo načítať: nadpis a chybová veta z dátovej vrstvy v boxe chyby
 * (plocha `error-soft`, polomer 12 px, ako box predlohy).
 */
export function ChybaNacitania({ nazov, sprava }: { nazov: string; sprava: string }) {
  return (
    <>
      <HlavickaObrazovky nadpis={nazov} />
      <p role="status" className="mt-6 max-w-3xl rounded-card bg-error-soft px-[18px] py-4 font-bold text-error">
        {sprava}
      </p>
    </>
  )
}
