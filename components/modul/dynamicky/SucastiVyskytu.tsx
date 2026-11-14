'use client'

import { useId } from 'react'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Prepinac } from '@/components/ui/Prepinac'
import { parseNum } from '@/lib/kalkulacia'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavMnozstvoSucasti, nastavPrepisCeny, prepniSucast } from '@/lib/konfigurator/dynamicky/akcie'
import { doPolaCeny, doPolaMnozstva, type SucastPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useDynamicky } from './KontextDynamicky'
import { cenaZPola, ODKAZ_POLA } from './PoleCeny'
import { PoleCisla } from './PoleCisla'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'

/**
 * Súčasti výskytu (predloha `.riadky` / `.r`): prepínač (`role="switch"`, názov z textu), názov, suma vpravo a pod
 * nimi „množstvo × cena“. Vypnutá súčasť je tichá s „+ 139,20 €“ (koľko by pridala). Upraviteľné množstvo (soklové
 * lišty) je pole s „prepočítať“, súčasť bez ceny v cenníku má pole ceny („doplňte“). Čitateľ vidí iba text.
 */
export function SucastiVyskytu({ dl, vyskyt, sucasti }: { dl: Dlazdica; vyskyt: Vyskyt; sucasti: SucastPohladu[] }) {
  if (sucasti.length === 0) return null
  return (
    <div className="-mx-1.5 flex flex-col gap-0.5" data-rz="sucasti">
      {sucasti.map((s) => (
        <RiadokSucasti key={s.id} dl={dl} vyskyt={vyskyt} s={s} />
      ))}
    </div>
  )
}

function RiadokSucasti({ dl, vyskyt, s }: { dl: Dlazdica; vyskyt: Vyskyt; s: SucastPohladu }) {
  const { konfig, zmen, upravy, modul } = useDynamicky()
  const id = useId()
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`${vyskyt.id}:${s.id}`, `${s.suma}|${s.zapnuta}`)
  const meta = !s.zapnuta ? (
    <>
      <span>{s.mnozstvoText}</span>
      <span aria-hidden="true">×</span>
      <span>{s.cena ?? 'bez ceny'}</span>
    </>
  ) : (
    <>
      {s.upravitelna && upravy ? (
        <>
          <PoleCisla
            hodnota={doPolaMnozstva(s.mnozstvo)}
            onPotvrd={(t) => {
              const q = parseNum(t)
              if (q !== null && vRozsahu(q, 'mnozstvo')) zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, s.id, q))
            }}
            jednotka={s.mj}
            nazov={`Množstvo – ${s.nazov}`}
            sirka="w-[56px]"
            rz="mnozstvo-sucasti"
          />
          {s.rucne && (
            <button type="button" className={ODKAZ_POLA} onClick={() => zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, s.id, null))} data-rz="prepocitat">
              prepočítať<span className="sr-only"> – {s.nazov}</span>
            </button>
          )}
        </>
      ) : (
        <span>{s.mnozstvoText}</span>
      )}
      <span aria-hidden="true">×</span>
      {s.poleCeny && upravy ? (
        <PoleCisla
          hodnota={doPolaCeny(s.predajPola)}
          onPotvrd={(t) => {
            const c = cenaZPola(t)
            if (c.ok) zmen(nastavPrepisCeny(konfig, s.klucCeny, c.cena, { snimka: s.snimka, prirazka: modul.prirazka }))
          }}
          jednotka={`€ / ${s.mj}`}
          nazov={`Cena – ${s.nazov}`}
          upozornenie={s.bezCeny}
          placeholder="doplňte"
          kluc={`cena:${vyskyt.id}:${s.id}`}
          rz="cena-sucasti"
        />
      ) : (
        <span>{s.cena ?? 'bez ceny'}</span>
      )}
    </>
  )
  return (
    <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-1 rounded-lg px-1.5 py-0.5" data-rz="sucast" data-sucast={s.id} data-zapnuta={s.zapnuta || undefined}>
      <span className="row-span-2 self-start">
        <Prepinac zapnuty={s.zapnuta} oznacenie={`${id}-n`} disabled={!upravy} onPrepni={(z) => zmen(prepniSucast(konfig, dl.id, vyskyt.id, s.id, z))} rz="prepinac-sucasti" />
      </span>
      <span id={`${id}-n`} className={cx('min-w-0 pt-1.5 text-[13.5px] leading-snug', s.zapnuta ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>
        {s.nazov}
        {s.bezCeny && s.zapnuta && (
          <>
            {' '}
            <Chip tone="upozornenie">bez ceny</Chip>
          </>
        )}
      </span>
      <span ref={sumaRef} className={cx('whitespace-nowrap rounded-md px-1 pt-1.5 text-right num', s.zapnuta ? 'font-bold text-ink' : 'font-semibold text-ink-2')} data-rz="suma-sucasti">
        {s.suma}
      </span>
      <span className="col-span-2 col-start-2 flex min-h-6 flex-wrap items-center gap-x-1.5 gap-y-1 pb-1 text-[12.5px] text-ink-2 num">{meta}</span>
    </div>
  )
}
