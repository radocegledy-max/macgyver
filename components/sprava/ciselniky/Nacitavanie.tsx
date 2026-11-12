import { NADPIS_STRANKY } from '@/components/nastavenia/spolocne'

/**
 * Načítavanie obrazovky Správy (`loading.tsx` trasy): nadpis obrazovky a tichá karta s pruhmi namiesto riadkov,
 * kým server pripraví údaje. Bez animácie (žiadne blikanie pri obmedzenom pohybe).
 */
export function NacitavanieSpravy({ nazov, riadkov = 6 }: { nazov: string; riadkov?: number }) {
  return (
    <div aria-busy="true">
      <p className="text-sm font-medium text-ink-2">Správa</p>
      <h1 className={NADPIS_STRANKY}>{nazov}</h1>
      <p role="status" className="mt-2 text-sm text-ink-2">
        Načítava sa…
      </p>
      <div aria-hidden="true" className="mt-8 rounded-3xl bg-card p-3 elev-card md:p-5">
        {Array.from({ length: riadkov }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-line px-2 py-3 last:border-b-0">
            <span className="h-4 w-1/3 rounded-md bg-card-2" />
            <span className="ml-auto h-4 w-16 rounded-md bg-card-2" />
          </div>
        ))}
      </div>
    </div>
  )
}
