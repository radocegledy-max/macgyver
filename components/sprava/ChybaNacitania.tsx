/** Obrazovka Správy, ktorej údaje sa nepodarilo načítať: nadpis a tichá chybová veta z dátovej vrstvy. */
export function ChybaNacitania({ nazov, sprava }: { nazov: string; sprava: string }) {
  return (
    <>
      <p className="text-sm font-medium text-ink-2">Správa</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">{nazov}</h1>
      <p role="status" className="mt-8 max-w-2xl rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
        {sprava}
      </p>
    </>
  )
}
