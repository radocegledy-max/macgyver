'use client'

import type { MouseEvent } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { ZalozkyOdkazy } from '@/components/ui/Zalozky'
import { adresaSkladania, zZo } from '@/lib/konfigurator/skladanie'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDynamicky } from './KontextDynamicky'
import { PonukaDynamicka } from './PonukaDynamicka'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'

/**
 * Názov záložky kroku (predloha `.kr`): kruh s číslom (✓ pri kroku s výberom; iba v širokom okne – v stĺpci vedľa
 * rozpočtu naživo a na mobile bez čísel), názov a pod ním akcentom „3 · 1 338 €“ (počet výskytov · suma kroku).
 */
function NazovKroku({ cislo, kluc, nazov, text, aktualny }: { cislo: number; kluc: string; nazov: string; text: string; aktualny: boolean }) {
  const ref = useZvyraznenie<HTMLSpanElement>(`kr:${kluc}`, text)
  const ma = text !== ''
  return (
    <>
      <span
        aria-hidden="true"
        className={cx(
          'hidden size-5 shrink-0 self-start place-items-center rounded-full text-[11px] font-extrabold 2xl:grid',
          aktualny ? 'bg-accent text-na-akcente' : ma ? 'bg-accent-soft text-accent-ink' : 'bg-pas text-ink-2 ramik',
        )}
      >
        {ma && !aktualny ? <Icon name="fajka" size={12} /> : cislo}
      </span>
      <span className="flex flex-col items-start leading-tight">
        <span>{nazov}</span>
        <span ref={ref} className="-mx-1 min-h-4 rounded px-1 text-xs font-bold text-accent-ink num" data-rz="suhrn-kroku">
          {ma && (
            <>
              <span className="sr-only">: </span>
              {text}
            </>
          )}
        </span>
      </span>
    </>
  )
}

/**
 * Pás krokov konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.2 `KrokyKonfiguratora`): záložky-odkazy `?krok=<n>`
 * (`ZalozkyOdkazy` ako záložky sekcií – bežný klik prepne krok bez načítania stránky, focus ostane na záložke a čítačka
 * dostane „Krok Podlahy, 4 zo 7.“), pri kroku s výberom ✓ a štítok „počet výskytov · suma“ (materiál 02: počet riadkov),
 * vpravo ponuka ⋯. Kreslia sa iba viditeľné kroky (02 skryje kroky bez prác) – číslo je poradie medzi nimi.
 */
export function KrokyKonfiguratora() {
  const { kod, kroky, index, prejdi, korenRef } = useKonfigurator()
  const { definicia, suhrny, viditelne } = useDynamicky()
  const naKlik = (e: MouseEvent<HTMLDivElement>) => {
    const odkaz = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-zalozka]')
    if (!odkaz || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const i = kroky.findIndex((k) => k.id === odkaz.dataset.zalozka)
    if (i < 0) return
    e.preventDefault()
    if (i === index) return
    prejdi({ index: i }, { bezFokusu: true })
    const k = kroky[i]
    const poradie = viditelne.indexOf(i)
    if (k) oznamCitacke(korenRef.current, `Krok ${k.nazov}, ${poradie + 1} ${zZo(viditelne.length)} ${viditelne.length}.`)
  }
  const zalozky = viditelne.flatMap((i, poradie) => {
    const k = definicia.kroky[i]
    if (!k) return []
    return [
      {
        kluc: `d:${k.id}`,
        nazov: <NazovKroku cislo={poradie + 1} kluc={k.id} nazov={k.nazov} text={suhrny.kroky[k.id]?.text ?? ''} aktualny={i === index} />,
        href: adresaSkladania(kod, { krok: i }),
      },
    ]
  })
  return (
    <div onClickCapture={naKlik}>
      <ZalozkyOdkazy nazov="Kroky konfigurátora" aktualny="step" aktivna={`d:${definicia.kroky[index]?.id ?? ''}`} zalozky={zalozky} bezPosunu husto rz="kroky-konfiguratora" koniec={<PonukaDynamicka />} />
    </div>
  )
}
