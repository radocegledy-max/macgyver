import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'

/** Načítavanie Cenníka pri príchode na obrazovku (zmeny filtrov ukazuje obrazovka sama – zoznam stíchne). */
export default function NacitavanieCennika() {
  return (
    <>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('cennik')} />
      <div role="status" aria-live="polite" className="mt-8 rounded-3xl bg-card p-5 text-sm text-ink-2 elev-card md:p-6">
        Načítava sa cenník…
      </div>
    </>
  )
}
