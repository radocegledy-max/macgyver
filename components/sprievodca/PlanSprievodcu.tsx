'use client'

import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Pole } from '@/components/ui/Pole'
import type { PohladModuluPlanu, PohladPlanu } from '@/lib/sprievodca/plan'
import { Hlaska } from './Hlaska'
import { Rozbalenie } from '@/components/ui/Rozbalenie'

export type PlanSprievodcuProps = {
  pohlad: PohladPlanu
  /** konfigurátory, ktoré plán navrhol (pôvodná voľba AI) – ostatné sú pod „Ďalšie konfigurátory“ */
  navrhnute: ReadonlySet<string>
  /** zapnúť / vypnúť konfigurátor pred použitím plánu */
  onPrepni: (kod: string) => void
  nazov: string
  chybaNazvu: string | null
  onNazov: (text: string) => void
  zaklada: boolean
  chybaZalozenia: string | null
  onZalozit: () => void
}

/** Časť plánu: nadpis 18 px / 700, voliteľne jedna tichá veta a obsah. */
function Cast({ id, nadpis, popis, children }: { id: string; nadpis: string; popis?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="text-lg font-bold text-ink">
        {nadpis}
      </h2>
      {popis && <p className="mt-1 text-[15px] text-ink-2">{popis}</p>}
      {children}
    </section>
  )
}

/** Riadok konfigurátora: zaškrtávacie políčko, číslo, názov a pod ním dôvod (popis políčka pre čítačky). */
function RiadokKonfiguratora({ m, zaklada, onPrepni }: { m: PohladModuluPlanu; zaklada: boolean; onPrepni: (kod: string) => void }) {
  const idDovodu = `rz-w-dovod-${m.kod}`
  return (
    <li className="border-t border-line">
      <label className="flex min-h-14 cursor-pointer items-start gap-3 py-3">
        <input
          type="checkbox"
          checked={m.zapnuty}
          onChange={() => onPrepni(m.kod)}
          disabled={zaklada}
          aria-describedby={m.dovod ? idDovodu : undefined}
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <span className="w-6 shrink-0 text-ink-2 num">{String(m.cislo).padStart(2, '0')}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{m.nazov}</span>
          {m.dovod && (
            <span id={idDovodu} aria-hidden="true" className="block text-sm text-ink-2">
              {m.dovod}
            </span>
          )}
        </span>
      </label>
    </li>
  )
}

/**
 * Plán sprievodcu ako druhý krok (Koncept 3 §4.8) – hlavný obsah obrazovky s jediným hlavným činom „Založiť zákazku“:
 *
 * 1. upozornenia plánu (tichá plocha upozornenia);
 * 2. **Odhad sumy** jedným číslom (stred bez DPH ± rozptyl z enginu), pod ním s DPH a metóda, rozpočet klienta
 *    s porovnaním (ak ho zadal);
 * 3. **Konfigurátory** – zoznam riadkov so zaškrtávacím políčkom a dôvodom; navrhnuté sú hneď, ostatné pod tichým
 *    „Ďalšie konfigurátory (N)“ (dajú sa pridať);
 * 4. **Výmery** – zadané výmery z plánu ako dvojice názov – hodnota s dôvodom (odhad; upraviť sa dajú až v kroku
 *    Výmery – plán ich nemení);
 * 5. otázky na obhliadku a poradie krokov pod tichými riadkami;
 * 6. názov zákazky a **Založiť zákazku** (Enter v poli založí), riadok stavu založenia.
 *
 * Žiadne farby skupín, dlaždice ani karty v kartách. Keyovaný podľa id plánu – nový plán sa nanovo pripojí.
 */
export function PlanSprievodcu({ pohlad, navrhnute, onPrepni, nazov, chybaNazvu, onNazov, zaklada, chybaZalozenia, onZalozit }: PlanSprievodcuProps) {
  const hlavne = pohlad.moduly.filter((m) => navrhnute.has(m.kod))
  const ostatne = pohlad.moduly.filter((m) => !navrhnute.has(m.kod))
  const pridane = ostatne.filter((m) => m.zapnuty).length

  const zaloz = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onZalozit()
  }

  return (
    <div>
      {pohlad.upozornenia.map((u) => (
        <Hlaska key={u} ton="warn">
          {u}
        </Hlaska>
      ))}

      <Cast id="rz-w-odhad" nadpis="Odhad sumy">
        <p data-rz="odhad-sumy" className="mt-2 text-[26px] font-bold leading-tight num">
          {pohlad.odhad.suma} <span className="text-base font-semibold text-ink-2">± {pohlad.odhad.rozptyl}&nbsp;%</span>
        </p>
        {pohlad.odhad.popis && <p className="mt-2 text-[15px] text-ink-2">{pohlad.odhad.popis}</p>}
        {pohlad.rozpocetKlienta !== '—' && (
          <p className="mt-2 text-[15px] text-ink-2">
            Rozpočet klienta: <span className="font-semibold text-ink num">{pohlad.rozpocetKlienta}</span>
            {pohlad.porovnanie && (
              <>
                {' – '}
                <span className={cx('font-semibold', pohlad.porovnanie.ton === 'warn' ? 'text-warn-ink' : 'text-profit')}>{pohlad.porovnanie.text}</span>
              </>
            )}
          </p>
        )}
      </Cast>

      <Cast id="rz-w-konfiguratory" nadpis="Konfigurátory" popis={pohlad.dovodVyberu}>
        <ul className="mt-3 border-b border-line" aria-labelledby="rz-w-konfiguratory" data-rz="navrhnute-konfiguratory">
          {hlavne.map((m) => (
            <RiadokKonfiguratora key={m.kod} m={m} zaklada={zaklada} onPrepni={onPrepni} />
          ))}
        </ul>
        {ostatne.length > 0 && (
          <Rozbalenie
            nazov={`Ďalšie konfigurátory (${ostatne.length})`}
            popis={pridane > 0 ? `pridané: ${pridane}` : undefined}
            rz="dalsie-konfiguratory"
            className="mt-3"
          >
            <ul className="mt-1 border-b border-line" aria-label="Ďalšie konfigurátory">
              {ostatne.map((m) => (
                <RiadokKonfiguratora key={m.kod} m={m} zaklada={zaklada} onPrepni={onPrepni} />
              ))}
            </ul>
          </Rozbalenie>
        )}
      </Cast>

      <Cast id="rz-w-vymery" nadpis="Výmery" popis="Odhad podľa zadania – overte ho zameraním. Upraviť ich môžete v kroku Výmery.">
        <dl className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-6 gap-y-5">
          {pohlad.vymery.map((v) => (
            <div key={v.kod} data-vymera={v.kod} className="min-w-0">
              <dt className="text-sm font-semibold text-ink">{v.nazov}</dt>
              <dd className="mt-0.5 text-lg font-semibold num">{v.hodnota}</dd>
              {v.dovod && <dd className="mt-0.5 text-sm text-ink-2">{v.dovod}</dd>}
            </div>
          ))}
        </dl>
      </Cast>

      <div className="mt-10 flex flex-col gap-1">
        <Rozbalenie nazov={`Otázky na obhliadku (${pohlad.otazky.length})`} rz="otazky" triedaObsahu="pb-2">
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-6" aria-label="Otázky na obhliadku">
            {pohlad.otazky.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ol>
        </Rozbalenie>
        {pohlad.kroky.length > 0 && (
          <Rozbalenie nazov={`Poradie krokov (${pohlad.kroky.length})`} rz="kroky" triedaObsahu="pb-2">
            <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-6" aria-label="Poradie krokov">
              {pohlad.kroky.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ol>
          </Rozbalenie>
        )}
      </div>

      <form onSubmit={zaloz} noValidate aria-busy={zaklada} className="mt-10 border-t border-line pt-8">
        <Pole
          id="rz-w-nazov"
          popis="Názov zákazky"
          value={nazov}
          onChange={(e) => onNazov(e.target.value)}
          disabled={zaklada}
          aria-required
          chyba={chybaNazvu}
        />
        <Button type="submit" disabled={zaklada} className="mt-5">
          Založiť zákazku
        </Button>
        <div role="status" data-rz="stav-zalozenia">
          {zaklada && <Hlaska ton="pracuje">Zakladám zákazku…</Hlaska>}
          {chybaZalozenia && <Hlaska ton="error">{chybaZalozenia}</Hlaska>}
        </div>
      </form>
    </div>
  )
}
