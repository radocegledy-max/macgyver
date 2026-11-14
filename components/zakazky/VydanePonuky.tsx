import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { eur } from '@/lib/kalkulacia/format'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import { adresaPdfVerzie } from '@/lib/pohlady/ponuka'

/**
 * Vydané ponuky zákazky (obrazovka Ponuka) = odoslané (uzamknuté) verzie v zozname riadkov (predloha Zákaziek): verzia
 * a číslo ponuky, pod tým kedy a kto ju odoslal, vpravo jedna suma (bez DPH) a PDF presne tej verzie. Prázdny zoznam
 * obrazovka nekreslí.
 */
export function VydanePonuky({ ponuky }: { ponuky: readonly VydanaPonuka[] }) {
  return (
    <ul className="mt-3 border-b border-line" aria-label="Vydané ponuky">
      {ponuky.map((p) => (
        <li key={p.verziaId} data-vydana={p.cislo} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
          <span className="min-w-0 flex-[1_1_240px]">
            <span className="block font-semibold">
              {p.nazov}
              {p.cisloPonuky && <span className="font-normal text-ink-2"> · ponuka {p.cisloPonuky}</span>}
            </span>
            <span className="block text-sm text-ink-2">
              odoslaná {p.odoslana}
              {p.kto ? ` · ${p.kto}` : ''}
            </span>
          </span>
          <span className="ml-auto flex items-center gap-1">
            <span className="font-semibold num">
              {eur(p.bezDph)}
              <span className="sr-only"> bez DPH</span>
            </span>
            <a href={adresaPdfVerzie(p.verziaId)} aria-label={`PDF ponuky – ${p.nazov}`} className={buttonClass({ variant: 'quiet', size: 'tight', className: 'px-2' })}>
              <Icon name="sipkaDole" size={16} strokeWidth={2.2} />
              PDF
            </a>
          </span>
        </li>
      ))}
    </ul>
  )
}
