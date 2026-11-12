import { pct } from '@/lib/kalkulacia/format'

/**
 * Pruh podielu modulu (Main:715): sivá dráha `h-2` s výplňou farby skupiny (`data-zbar` – nábeh scaleX 0 → 1)
 * a podiel na zákazke vpravo. Šírku výplne počíta pohľad (predaj / najväčší predaj).
 */
export function ShareBar({ sirka, podiel }: { sirka: string; podiel: string | null }) {
  return (
    <span className="flex items-center gap-2">
      <span className="block h-2 min-w-0 flex-1 rounded-full bg-card-2">
        <span data-zbar className="block h-full origin-left rounded-full bg-(--g)" style={{ width: sirka }} />
      </span>
      <span className="w-12 shrink-0 text-right text-xs text-ink-2 num">{pct(podiel)}</span>
    </span>
  )
}
