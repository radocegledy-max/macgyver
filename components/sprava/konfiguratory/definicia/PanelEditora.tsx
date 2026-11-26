'use client'

import { useId, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { PanelSpravy } from '@/components/sprava/dodavatelia/PanelSpravy'
import { Button } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { PoskytovatelNeplatnych, useNeplatnePolia } from './kontext'

export type PanelEditoraProps = {
  nadpis: ReactNode
  podnadpis?: ReactNode
  /** text tlačidla uloženia („Uložiť dlaždicu“) */
  tlacidlo: string
  /** sú neuložené zmeny */
  zmenene: boolean
  /** chyby overenia (ľudsky) – kým sú, neuloží sa */
  chyby: readonly string[]
  /** upozornenia overenia (mriežka bez veci …) – uloženiu nebránia, ukážu sa pri ňom */
  upozornenia?: readonly string[]
  hlasenie: Hlasenie | null
  /** uloženie; `zavriet` = z otázky pri zatvorení */
  onUloz: (zavriet: boolean) => void
  onZavri: () => void
  /** vedľajšie činy v pätke vľavo od Uložiť (Odstrániť) */
  dalsie?: ReactNode
  children: ReactNode
  rz: string
}

/**
 * Panel editora definície (krok, dlaždica, rýchly štart): panel Správy sprava s pätkou ako `PataFormulara` – vľavo
 * „Neuložené zmeny“, vpravo vedľajšie činy a Uložiť (hlavné iba pri zmenách), pod tým chyby overenia a riadok stavu.
 * Zatvorenie s neuloženými zmenami sa opýta priamo v paneli (Uložiť a zavrieť / Zahodiť zmeny / Pokračovať) – ako
 * panel zostavy. Čísla, ktoré sa nedajú prečítať, uloženie zastavia.
 */
export function PanelEditora({ nadpis, podnadpis, tlacidlo, zmenene, chyby, upozornenia = [], hlasenie, onUloz, onZavri, dalsie, children, rz }: PanelEditoraProps) {
  const id = useId()
  const [zatvorit, setZatvorit] = useState(false)
  const { pocet, nastav } = useNeplatnePolia()
  const pracuje = hlasenie?.druh === 'pracuje'
  const vsetkyChyby = pocet > 0 ? ['Opravte označené čísla.', ...chyby] : chyby
  const pokusZavriet = () => {
    if (!zmenene) return onZavri()
    flushSync(() => setZatvorit(true))
    document.getElementById(`${id}-zatvorit`)?.focus()
  }
  const uloz = (zavriet: boolean) => {
    if (pracuje) return
    setZatvorit(false)
    if (vsetkyChyby.length > 0) return
    onUloz(zavriet)
  }
  return (
    <PanelSpravy
      nadpis={nadpis}
      podnadpis={podnadpis}
      onZavri={pokusZavriet}
      rz={rz}
      paticka={
        <div className="w-full">
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {zmenene && (
              <span className="mr-auto inline-flex items-center gap-2 text-[13px] font-bold text-warn-ink" data-rz="neulozene">
                <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
                Neuložené zmeny
              </span>
            )}
            {dalsie}
            <Button
              variant={zmenene ? 'primary' : 'secondary'}
              size="md"
              data-rz="ulozit-panel"
              onClick={() => uloz(false)}
              aria-disabled={pracuje || vsetkyChyby.length > 0 || undefined}
              aria-describedby={vsetkyChyby.length > 0 ? `${id}-chyby` : undefined}
              className="aria-disabled:opacity-50"
            >
              {tlacidlo}
            </Button>
          </div>
          {vsetkyChyby.length > 0 && (
            <ul id={`${id}-chyby`} className="mt-2 grid gap-1 rounded-xl bg-error-soft px-3 py-2 text-sm font-semibold text-error" data-rz="chyby-definicie">
              {vsetkyChyby.slice(0, 4).map((c) => (
                <li key={c}>{c}</li>
              ))}
              {vsetkyChyby.length > 4 && <li>… a ďalšie ({vsetkyChyby.length - 4}).</li>}
            </ul>
          )}
          {vsetkyChyby.length === 0 && upozornenia.length > 0 && (
            <div className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn-ink" data-rz="upozornenia-definicie">
              <p>Upozornenie – uloží sa aj tak:</p>
              <ul className="mt-0.5 grid gap-1 font-medium">
                {upozornenia.slice(0, 3).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      }
    >
      {zatvorit && (
        <Potvrdenie otazka="Zmeny nie sú uložené." popis="Uložte ich, alebo ich zahoďte – panel sa potom zavrie." onZrus={() => setZatvorit(false)} className="mb-4">
          <Button id={`${id}-zatvorit`} size="md" autoFocus onClick={() => uloz(true)}>
            Uložiť a zavrieť
          </Button>
          <Button variant="quiet" size="md" onClick={onZavri}>
            Zahodiť zmeny
          </Button>
          <Button variant="quiet" size="md" onClick={() => setZatvorit(false)}>
            Pokračovať v úprave
          </Button>
        </Potvrdenie>
      )}
      <PoskytovatelNeplatnych nastav={nastav}>{children}</PoskytovatelNeplatnych>
    </PanelSpravy>
  )
}
