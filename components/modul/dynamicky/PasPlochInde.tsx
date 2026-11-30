'use client'

import { useMemo } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { bezPlochInde, vetaBezPloch } from '@/lib/konfigurator/dynamicky/plochy-inde'
import { otvorit } from '@/lib/konfigurator/dynamicky/poznamky'
import { adresaKroku } from '@/lib/konfigurator/ciel'
import { useRozpocet } from '@/lib/store/react'
import { useDynamicky } from './KontextDynamicky'

const PAS = 'flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink'

/**
 * Pás „V konfigurátore Batérie / … sú bez plôch: Dlažba a Obklad.“ s „Otvoriť konfigurátor …“ (kolo k23 a-B10, vzhľad
 * `PasNovejMiestnosti`): karty iného konfigurátora z plôch práce tohto stratili plochy (výskyt zanikol – „Začať
 * odznova“, odobratá práca) a nový v tých istých miestnostiach ich nenaviazal. Kým to platí, pás ostáva – odkaz vedie
 * tam, kde sa plochy kartám vyberú.
 */
export function PasPlochInde() {
  const { kod, definicie } = useDynamicky()
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const inde = useMemo(() => bezPlochInde({ moduly }, definicie, kod), [moduly, definicie, kod])
  const veta = inde.map(vetaBezPloch).join(' ')
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-ploch-inde', veta)
  if (inde.length === 0) return null
  const definiciaModuluInde = (k: string) => {
    const konfig = moduly.find((m) => m.kod === k)?.konfig
    return konfig ? (definicie[konfig.definiciaId] ?? null) : null
  }
  return (
    <div className={PAS} data-rz="pas-ploch-inde">
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1" data-rz="veta-ploch-inde">
        {veta}
      </span>
      {inde.map((p) => (
        // skok na krok prvej karty bez plôch – ako ostatné odkazy do iného konfigurátora (fáza C k23)
        <ButtonLink key={p.kod} href={adresaKroku(p.kod, definiciaModuluInde(p.kod), p.krok)} variant="secondary" size="sm" data-rz="otvorit-plochy-inde">
          {otvorit(p.nazov)}
          <Icon name="sipkaVpravo" size={16} />
        </ButtonLink>
      ))}
    </div>
  )
}
