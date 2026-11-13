import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'

/**
 * Načítavanie obrazovky Správy (`loading.tsx` trasy): nadpis obrazovky a tiché pruhy namiesto riadkov, kým server
 * pripraví údaje. Bez animácie (žiadne blikanie pri obmedzenom pohybe).
 */
export function NacitavanieSpravy({ nazov, riadkov = 6 }: { nazov: string; riadkov?: number }) {
  return (
    <div aria-busy="true">
      <HlavickaObrazovky nadpis={nazov} />
      <p role="status" className="mt-2 text-sm text-ink-2">
        Načítava sa…
      </p>
      <div aria-hidden="true" className="mt-8 border-b border-line">
        {Array.from({ length: riadkov }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-t border-line px-1 py-4">
            <span className="h-4 w-1/3 rounded-md bg-card-2" />
            <span className="ml-auto h-4 w-16 rounded-md bg-card-2" />
          </div>
        ))}
      </div>
    </div>
  )
}
