import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import { eur } from '@/lib/kalkulacia/format'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import { adresaPdfVerzie } from '@/lib/pohlady/ponuka'

/**
 * Vydané ponuky zákazky (obrazovka Ponuka a údaje zákazky) = odoslané (uzamknuté) verzie v tabuľke v boxe (Vzhľad B):
 * Ponuka (číslo ponuky, pod ním verzia), Odoslaná (kedy, pod tým kto), Suma bez DPH a PDF presne tej verzie. Prázdny
 * zoznam obrazovka nekreslí.
 */
export function VydanePonuky({ ponuky, className }: { ponuky: readonly VydanaPonuka[]; className?: string }) {
  return (
    <Tabulka nazov="Vydané ponuky" className={className}>
      <TabulkaHlavicka>
        <TabulkaStlpec>Ponuka</TabulkaStlpec>
        <TabulkaStlpec className="hidden md:table-cell">Odoslaná</TabulkaStlpec>
        <TabulkaStlpec cislo>
          Suma <span className="max-md:sr-only">bez DPH</span>
        </TabulkaStlpec>
        <TabulkaStlpec>
          <span className="sr-only">PDF</span>
        </TabulkaStlpec>
      </TabulkaHlavicka>
      <tbody>
        {ponuky.map((p) => (
          <TabulkaRiadok key={p.verziaId} data-vydana={p.cislo}>
            <TabulkaBunka>
              <span className="block text-[15px] font-bold num">
                {p.cisloPonuky ? (
                  <>
                    Ponuka <span className="whitespace-nowrap">{p.cisloPonuky}</span>
                  </>
                ) : (
                  p.nazov
                )}
              </span>
              <span className="block text-[13px] font-medium text-ink-2">
                {p.nazov}
                <span className="md:hidden">
                  {' · '}odoslaná {p.odoslana}
                </span>
              </span>
            </TabulkaBunka>
            <TabulkaBunka className="hidden text-sm font-medium md:table-cell">
              <span className="block whitespace-nowrap num">{p.odoslana}</span>
              {p.kto && <span className="block text-[13px] text-ink-2">{p.kto}</span>}
            </TabulkaBunka>
            <TabulkaBunka cislo className="text-[15px] font-extrabold">
              {eur(p.bezDph)}
            </TabulkaBunka>
            <TabulkaBunka className="w-px pl-1">
              <a href={adresaPdfVerzie(p.verziaId)} aria-label={`PDF ponuky – ${p.nazov}`} className={buttonClass({ variant: 'quiet', size: 'tight', className: 'px-2.5' })}>
                <Icon name="sipkaDole" size={16} strokeWidth={2.2} />
                PDF
              </a>
            </TabulkaBunka>
          </TabulkaRiadok>
        ))}
      </tbody>
    </Tabulka>
  )
}
