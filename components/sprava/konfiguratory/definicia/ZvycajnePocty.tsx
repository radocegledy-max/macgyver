'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import type { Cislo } from '@/lib/kalkulacia'
import type { Dlazdica, Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { bunkaZvycajnych, nastavBunkuZvycajnych, odoberTypZvycajnych, posunTypZvycajnych, pridajTypZvycajnych, typyZvycajnych, veciMriezky } from '@/lib/sprava/definicia/formular'
import { nahladZvycajnych } from '@/lib/sprava/definicia/nahlad'
import { miestnostiSoZnackou } from '@/lib/sprava/definicia/texty'
import { useEditor, useHlasenieNeplatneho, useMenoZnacky } from './kontext'
import { Blok, znackaZVstupu } from './prvky'
import { zname } from './ZakladDlazdice'

/** Typ miestnosti ako nadpis riadku: ľudské meno značky s veľkým začiatočným písmenom („kúpeľňa“ → „Kúpeľňa“). */
const nazovTypu = (meno: string) => meno.charAt(0).toLocaleUpperCase('sk') + meno.slice(1)

/** Text bunky z hodnoty (prázdna bunka = „“). */
const naText = (x: Cislo | null) => x ?? ''

/**
 * Bunka matice: celé číslo 0 – 99; prázdna = pravidlo nie je (pri type platí ďalší typ), pri „Iná miestnosť“ veci
 * s pravidlami povinná. Neplatný text bunku označí a panel neuloží („Opravte označené čísla.“).
 */
function BunkaPoctu({ hodnota, onZmen, popis, povinna, rz }: { hodnota: Cislo | null; onZmen: (x: Cislo | null) => void; popis: string; povinna: boolean; rz?: string }) {
  const id = useId()
  const [text, setText] = useState(naText(hodnota))
  const [posledna, setPosledna] = useState(hodnota)
  const hlas = useHlasenieNeplatneho()
  // nová hodnota zvonka (posun typu, Vrátiť) prepíše text
  if (posledna !== hodnota) {
    setPosledna(hodnota)
    if (text.trim() !== naText(hodnota)) setText(naText(hodnota))
  }
  const t = text.trim()
  const chyba = t === '' ? (povinna ? 'Doplňte číslo.' : null) : /^\d{1,2}$/.test(t) ? null : 'Celé číslo od 0 do 99.'
  useEffect(() => {
    hlas(id, chyba !== null)
    return () => hlas(id, false)
  }, [hlas, id, chyba])
  return (
    <>
      <input
        aria-label={popis}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={chyba ? `${id}-chyba` : undefined}
        inputMode="numeric"
        autoComplete="off"
        placeholder="–"
        value={text}
        maxLength={3}
        data-rz={rz}
        onChange={(e) => {
          const x = e.currentTarget.value
          setText(x)
          const y = x.trim()
          if (y === '') {
            if (!povinna) {
              setPosledna(null)
              onZmen(null)
            }
            return
          }
          if (/^\d{1,2}$/.test(y)) {
            const k = String(Number(y))
            setPosledna(k)
            onZmen(k)
          }
        }}
        className={cx(TRIEDA_POLA, 'w-12 px-1 text-center num placeholder:text-ink-2 sm:w-14')}
      />
      {chyba && (
        <span id={`${id}-chyba`} className="sr-only">
          {chyba}
        </span>
      )}
    </>
  )
}

/** Hlavička stĺpca: názov veci, pri veci bez zvyčajných počtov tichá poznámka. */
function HlavickaVeci({ dl }: { dl: Dlazdica }) {
  return (
    <>
      <span className="block">{dl.nazov}</span>
      {!dl.zvycajne && <span className="block text-xs font-medium normal-case tracking-normal text-ink-2">nevypĺňa sa</span>}
    </>
  )
}

const STITOK = 'border-b border-line bg-hlavicka px-1.5 py-2 text-center align-bottom stitok-stlpca font-extrabold text-ink-2'

/**
 * Krok s mriežkou → **Zvyčajné počty** (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 2): matica typ miestnosti × veci
 * kroku. Riadky sú typy miestností (značky) v poradí pravidiel – posun platí pre všetky veci naraz; pri type sú
 * miestnosti šablóny, ktoré ho majú; posledný riadok „Iná miestnosť“. „+ Typ miestnosti“ pridá riadok s počtami „Iná
 * miestnosť“. Pod tabuľkou náhľad nad šablónou miestností – „V novej zákazke so 7 miestnosťami: 25 zásuviek …“.
 */
export function ZvycajnePocty({ krok, onZmen }: { krok: Krok; onZmen: (k: Krok) => void }) {
  const id = useId()
  const { data, definicia } = useEditor()
  // poradie riadkov (aj typ, ktorý ešte nemá číslo v žiadnej veci – ostane, kým ho Admin neodoberie)
  const [poradie, setPoradie] = useState<string[]>(() => typyZvycajnych(krok))
  const [novy, setNovy] = useState('')
  const typy = typyZvycajnych(krok, poradie)
  const veci = veciMriezky(krok)
  const nahlad = useMemo(() => nahladZvycajnych(krok, data.sablonaMiestnosti, definicia), [krok, data.sablonaMiestnosti, definicia])
  const meno = useMenoZnacky()
  const vsetkyZname = zname(definicia, data.sablonaMiestnosti)
  const navrhy = vsetkyZname.filter((z) => !typy.includes(z))
  // k22 C8: typ ľudsky (napísané „kúpeľňa“ = známa značka kupelna), kód sa neukazuje
  const pridaj = () => {
    const z = znackaZVstupu(novy, vsetkyZname, meno)
    setNovy('')
    if (!z || typy.includes(z)) return
    setPoradie([...typy, z])
    onZmen(pridajTypZvycajnych(krok, z))
  }
  const posun = (typ: string, smer: -1 | 1) => {
    const x = posunTypZvycajnych(krok, typ, smer, typy)
    if (!x) return
    setPoradie(x.poradie)
    onZmen(x.krok)
  }
  const odober = (typ: string) => {
    setPoradie(typy.filter((z) => z !== typ))
    onZmen(odoberTypZvycajnych(krok, typ))
  }

  if (veci.length === 0) {
    return (
      <Blok nadpis="Zvyčajné počty" rz="zvycajne-pocty">
        <p className="text-sm font-medium text-ink-2">Krok zatiaľ nemá vec po miestnostiach – pridajte dlaždicu so zdrojom „Kusy po miestnostiach“.</p>
      </Blok>
    )
  }
  return (
    <Blok
      nadpis="Zvyčajné počty"
      popis="Koľko vecí býva v miestnosti daného typu. Rozpočtár ich v zákazke vyplní jedným klikom „Vyplniť zvyčajné počty“ a potom upraví."
      rz="zvycajne-pocty"
    >
      <div className="overflow-x-auto rounded-card border border-line bg-card" data-rz="matica-zvycajnych">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Zvyčajné počty – riadky typy miestností, stĺpce veci kroku {krok.nazov}</caption>
          <thead>
            <tr>
              <th scope="col" className={cx(STITOK, 'pl-3 text-left')}>
                Typ miestnosti
              </th>
              {veci.map((dl) => (
                <th key={dl.id} scope="col" className={STITOK} data-vec={dl.nazov}>
                  <HlavickaVeci dl={dl} />
                </th>
              ))}
              <th scope="col" className={cx(STITOK, 'w-12')}>
                <span className="sr-only">Poradie a odobratie</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {typy.map((typ, i) => {
              const mena = miestnostiSoZnackou(typ, data.sablonaMiestnosti)
              const nazov = nazovTypu(meno(typ))
              return (
                <tr key={typ} className="border-t border-line-2 first:border-t-0" data-typ={typ}>
                  <th scope="row" className="py-1.5 pl-3 pr-1.5 text-left align-middle">
                    <span className="block font-bold text-ink [overflow-wrap:anywhere]">{nazov}</span>
                    {/* miestnosti šablóny s typom – iba keď nie sú to isté slovo ako typ (Kúpeľňa / Kúpeľňa) */}
                    {mena.toLocaleLowerCase('sk') !== nazov.toLocaleLowerCase('sk') && (
                      <span className="block text-xs font-medium text-ink-2 [overflow-wrap:anywhere]">{mena || 'v šablóne žiadna miestnosť'}</span>
                    )}
                  </th>
                  {veci.map((dl) => (
                    <td key={dl.id} className="px-1 py-1.5 text-center">
                      <BunkaPoctu
                        hodnota={bunkaZvycajnych(dl, typ)}
                        onZmen={(x) => onZmen(nastavBunkuZvycajnych(krok, dl.id, typ, x, typy))}
                        popis={`${dl.nazov} – ${meno(typ)}`}
                        povinna={false}
                      />
                    </td>
                  ))}
                  <td className="px-1 py-1.5 text-center">
                    <PonukaAkcii
                      nazov={`Typ miestnosti ${meno(typ)} – poradie a odobratie`}
                      zarovnanie="vpravo"
                      polozky={[
                        { text: 'Posunúť vyššie', disabled: i === 0, onClick: () => posun(typ, -1) },
                        { text: 'Posunúť nižšie', disabled: i === typy.length - 1, onClick: () => posun(typ, 1) },
                        { druh: 'oddelovac' },
                        { text: 'Odobrať typ', nebezpecna: true, onClick: () => odober(typ), rz: 'odobrat-typ' },
                      ]}
                    />
                  </td>
                </tr>
              )
            })}
            <tr className="border-t border-dashed border-line" data-typ="ina">
              <th scope="row" className="py-1.5 pl-3 pr-1.5 text-left align-middle">
                <span className="block font-bold text-ink">Iná miestnosť</span>
                <span className="block text-xs font-medium text-ink-2">bez typu zo zoznamu</span>
              </th>
              {veci.map((dl) => (
                <td key={dl.id} className="px-1 py-1.5 text-center">
                  <BunkaPoctu
                    hodnota={bunkaZvycajnych(dl, null)}
                    onZmen={(x) => onZmen(nastavBunkuZvycajnych(krok, dl.id, null, x, typy))}
                    popis={`${dl.nazov} – iná miestnosť`}
                    povinna={(dl.zvycajne?.pravidla.length ?? 0) > 0}
                  />
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px] font-medium text-ink-2">
        Pre miestnosť platí prvý typ, ktorý má. Prázdne políčko – pri tom type sa vec riadi ďalším typom; prázdny stĺpec – vec sa zvyčajnými počtami nevypĺňa.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 basis-40 gap-1.5">
          <span className="text-sm font-bold text-ink">Nový typ miestnosti</span>
          <input
            list={`${id}-typy`}
            value={novy}
            autoComplete="off"
            placeholder={`napr. ${navrhy[0] ? meno(navrhy[0]) : 'pracovňa'}`}
            onChange={(e) => setNovy(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                pridaj()
              }
            }}
            className={TRIEDA_POLA}
            data-rz="novy-typ"
          />
        </label>
        <datalist id={`${id}-typy`}>
          {navrhy.map((n) => (
            <option key={n} value={meno(n)} />
          ))}
        </datalist>
        <Button variant="pridat" size="md" onClick={pridaj} data-rz="pridat-typ">
          + Typ miestnosti
        </Button>
      </div>
      <p className="mt-1 text-[13px] font-medium text-ink-2">
        Typ je značka miestnosti zo šablóny (Správa › Jednotky a miestnosti) – napríklad {['kuchyna', 'kupelna', 'izba'].map((z) => `„${meno(z)}“`).join(', ')}.
      </p>
      <p className="mt-3 rounded-xl bg-card-2 px-3 py-2.5 text-sm font-medium text-ink" aria-live="polite" data-rz="nahlad-zvycajnych">
        {nahlad.text}
      </p>
    </Blok>
  )
}
