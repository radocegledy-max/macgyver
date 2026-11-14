import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'

/** Obrazovka Správy, ktorej údaje sa nepodarilo načítať: nadpis a chybová veta z dátovej vrstvy. */
export function ChybaNacitania({ nazov, sprava }: { nazov: string; sprava: string }) {
  return (
    <>
      <HlavickaObrazovky nadpis={nazov} />
      <p role="status" className="mt-8 max-w-2xl rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
        {sprava}
      </p>
    </>
  )
}
