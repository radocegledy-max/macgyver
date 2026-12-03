'use client'

import type { FormEvent } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { Pole } from '@/components/ui/Pole'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import type { PohladModuluPlanu, PohladPlanu } from '@/lib/sprievodca/plan'
import { Hlaska } from './Hlaska'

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

/**
 * Riadok konfigurátora ako riadok tabuľky položiek v skladaní (predloha): zaškrtnutie 22 px v cieli 44 px, číslo,
 * názov (15 px / 700) a pod ním dôvod (popis zaškrtnutia pre čítačky); vybraný riadok má plochu `vybrany`. Celý
 * riadok je štítok – klik kamkoľvek prepne.
 */
function RiadokKonfiguratora({ m, zaklada, onPrepni }: { m: PohladModuluPlanu; zaklada: boolean; onPrepni: (kod: string) => void }) {
  const idDovodu = `rz-w-dovod-${m.kod}`
  return (
    <li className={cx('border-t border-line-2 transition-colors duration-150 first:border-t-0', m.zapnuty && 'bg-vybrany')}>
      <label className="grid min-h-16 cursor-pointer grid-cols-[44px_32px_28px_minmax(0,1fr)] items-center gap-x-2.5 py-2.5 pl-3 pr-5 has-[:disabled]:cursor-default">
        <span className="grid size-11 place-items-center">
          <input
            type="checkbox"
            checked={m.zapnuty}
            onChange={() => onPrepni(m.kod)}
            disabled={zaklada}
            aria-describedby={m.dovod ? idDovodu : undefined}
            className="shrink-0"
          />
        </span>
        <IkonaKonfiguratora cislo={m.cislo} velkost="sm" vybrana={m.zapnuty} ticha={!m.zapnuty} />
        <span className="text-[13px] font-extrabold text-ink-2 num">{String(m.cislo).padStart(2, '0')}</span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold text-ink">{m.nazov}</span>
          {m.dovod && (
            <span id={idDovodu} aria-hidden="true" className="block text-[13px] font-medium text-ink-2">
              {m.dovod}
            </span>
          )}
        </span>
      </label>
    </li>
  )
}

/**
 * Plán sprievodcu ako druhý krok (Vzhľad B §4.8) – boxy s jediným hlavným činom „Založiť zákazku“:
 *
 * 1. upozornenia plánu (tichá plocha upozornenia);
 * 2. **Odhad sumy** jedným číslom 28 px / 800 (stred bez DPH ± rozptyl z enginu), pod ním s DPH a metóda, rozpočet
 *    klienta s porovnaním (ak ho zadal) – od 1 280 px v úzkom stĺpci vpravo, pod ním lepkavý box **Založenie** (názov
 *    zákazky a Založiť zákazku; Enter v poli založí, riadok stavu založenia);
 * 3. **Konfigurátory** – riadky so zaškrtnutím a dôvodom (vybraný riadok ako v skladaní); navrhnuté sú hneď, ostatné
 *    pod tichým „Ďalšie konfigurátory (N)“ (dajú sa pridať);
 * 4. **Výmery** – tabuľka zadaných výmer z plánu (názov, odhad vpravo, dôvod); upraviť sa dajú až v kroku Výmery;
 * 5. otázky na obhliadku a poradie krokov pod tichými riadkami.
 *
 * Na úzkej obrazovke idú boxy pod sebou v poradí odhad – konfigurátory – výmery – otázky – založenie. Keyovaný podľa
 * id plánu – nový plán sa nanovo pripojí.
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

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr]">
        <BoxCasti id="rz-w-odhad" nadpis="Odhad sumy" popis="Stred odhadu bez DPH a rozptyl." className="xl:col-start-2 xl:row-start-1">
          <TeloBoxu>
            <p data-rz="odhad-sumy" className="text-[28px] font-extrabold leading-tight text-ink num">
              {pohlad.odhad.suma} <span className="text-base font-bold text-ink-2">± {pohlad.odhad.rozptyl}&nbsp;%</span>
            </p>
            {pohlad.odhad.popis && <p className="mt-1.5 text-sm font-medium text-ink-2">{pohlad.odhad.popis}</p>}
            {pohlad.rozpocetKlienta !== '—' && (
              <p className="mt-3 border-t border-line-2 pt-3 text-sm font-medium text-ink-2">
                Rozpočet klienta: <span className="font-extrabold text-ink num">{pohlad.rozpocetKlienta}</span>
                {pohlad.porovnanie && (
                  <>
                    {' – '}
                    <span className={cx('font-bold', pohlad.porovnanie.ton === 'warn' ? 'text-warn-ink' : 'text-profit')}>{pohlad.porovnanie.text}</span>
                  </>
                )}
              </p>
            )}
          </TeloBoxu>
        </BoxCasti>

        <div className="grid min-w-0 gap-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <BoxCasti id="rz-w-konfiguratory" nadpis="Konfigurátory" popis={pohlad.dovodVyberu}>
            <ul aria-label="Konfigurátory" data-rz="navrhnute-konfiguratory">
              {hlavne.map((m) => (
                <RiadokKonfiguratora key={m.kod} m={m} zaklada={zaklada} onPrepni={onPrepni} />
              ))}
            </ul>
            {ostatne.length > 0 && (
              <Rozbalenie
                nazov={`Ďalšie konfigurátory (${ostatne.length})`}
                popis={pridane > 0 ? `pridané: ${pridane}` : undefined}
                rz="dalsie-konfiguratory"
                className="border-t border-line-2 px-3 py-1.5"
                triedaTlacidla="text-[14px] text-ink hover:text-ink"
                triedaObsahu="-mx-3 -mb-1.5 mt-1.5 border-t border-line-2"
              >
                <ul aria-label="Ďalšie konfigurátory">
                  {ostatne.map((m) => (
                    <RiadokKonfiguratora key={m.kod} m={m} zaklada={zaklada} onPrepni={onPrepni} />
                  ))}
                </ul>
              </Rozbalenie>
            )}
          </BoxCasti>

          <BoxCasti id="rz-w-vymery" nadpis="Výmery" popis="Odhad podľa zadania – overte ho zameraním. Upraviť ich môžete v kroku Výmery.">
            <div className="overflow-x-auto">
              <table aria-label="Výmery podľa plánu" className="w-full border-collapse text-left">
                <TabulkaHlavicka>
                  <TabulkaStlpec>Výmera</TabulkaStlpec>
                  <TabulkaStlpec cislo>Odhad</TabulkaStlpec>
                  <TabulkaStlpec className="hidden md:table-cell">Prečo</TabulkaStlpec>
                </TabulkaHlavicka>
                <tbody>
                  {pohlad.vymery.map((v) => (
                    <TabulkaRiadok key={v.kod} data-vymera={v.kod}>
                      <TabulkaBunka>
                        <span className="block text-[15px] font-bold text-ink">{v.nazov}</span>
                        {v.dovod && <span className="block text-[13px] font-medium text-ink-2 md:hidden">{v.dovod}</span>}
                      </TabulkaBunka>
                      <TabulkaBunka cislo className="text-[15px] font-extrabold">
                        {v.hodnota}
                      </TabulkaBunka>
                      <TabulkaBunka className="hidden text-[13px] font-medium text-ink-2 md:table-cell">{v.dovod || '—'}</TabulkaBunka>
                    </TabulkaRiadok>
                  ))}
                </tbody>
              </table>
            </div>
          </BoxCasti>

          <div className="rounded-card border border-line bg-card px-3 py-1.5">
            <Rozbalenie nazov={`Otázky na obhliadku (${pohlad.otazky.length})`} rz="otazky" triedaTlacidla="text-[14px] text-ink hover:text-ink" triedaObsahu="px-2 pb-3">
              <ol className="mt-1 flex list-decimal flex-col gap-1.5 pl-6 text-[14px] font-medium" aria-label="Otázky na obhliadku">
                {pohlad.otazky.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ol>
            </Rozbalenie>
            {pohlad.kroky.length > 0 && (
              <Rozbalenie
                nazov={`Poradie krokov (${pohlad.kroky.length})`}
                rz="kroky"
                className="-mx-3 border-t border-line-2 px-3 pt-1.5"
                triedaTlacidla="text-[14px] text-ink hover:text-ink"
                triedaObsahu="px-2 pb-3"
              >
                <ol className="mt-1 flex list-decimal flex-col gap-1.5 pl-6 text-[14px] font-medium" aria-label="Poradie krokov">
                  {pohlad.kroky.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ol>
              </Rozbalenie>
            )}
          </div>
        </div>

        <BoxCasti nadpis="Založenie zákazky" className="xl:sticky xl:top-6 xl:col-start-2 xl:row-start-2">
          <form onSubmit={zaloz} noValidate aria-busy={zaklada}>
            <TeloBoxu>
              <Pole id="rz-w-nazov" popis="Názov zákazky" value={nazov} onChange={(e) => onNazov(e.target.value)} disabled={zaklada} aria-required chyba={chybaNazvu} />
            </TeloBoxu>
            <div className="border-t border-line-2 px-5 py-3">
              <Button type="submit" size="lg" disabled={zaklada} className="w-full">
                Založiť zákazku
              </Button>
              <div role="status" data-rz="stav-zalozenia">
                {zaklada && <Hlaska ton="pracuje">Zakladám zákazku…</Hlaska>}
                {chybaZalozenia && <Hlaska ton="error">{chybaZalozenia}</Hlaska>}
              </div>
            </div>
          </form>
        </BoxCasti>
      </div>
    </div>
  )
}
