import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TABULKA } from '@/components/ui/Tabulka'

/**
 * Načítavanie obrazovky Správy (`loading.tsx` trasy): nadpis obrazovky a box tabuľky s hlavičkou a tichými pruhmi
 * namiesto riadkov, kým server pripraví údaje – rovnaký tvar ako hotová obrazovka (nič neposkočí). Bez animácie
 * (žiadne blikanie pri obmedzenom pohybe).
 */
export function NacitavanieSpravy({ nazov, riadkov = 6 }: { nazov: string; riadkov?: number }) {
  return (
    <div aria-busy="true">
      <HlavickaObrazovky nadpis={nazov} />
      <p role="status" className="mt-1.5 text-[13px] font-medium text-ink-2">
        Načítava sa…
      </p>
      <div aria-hidden="true" className={`mt-6 ${TABULKA.box}`}>
        <div className={`h-9 ${TABULKA.hlavicka}`} />
        {Array.from({ length: riadkov }, (_, i) => (
          <div key={i} className={`flex items-center gap-4 px-5 py-4 ${TABULKA.riadok}`}>
            <span className="h-3.5 w-1/3 rounded-md bg-card-2" />
            <span className="h-3.5 w-1/6 rounded-md bg-card-2" />
            <span className="ml-auto h-3.5 w-16 rounded-md bg-card-2" />
          </div>
        ))}
      </div>
    </div>
  )
}
