'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { BoxTabulky, TABULKA } from '@/components/sprava/prvky'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { RIADOK_CIN } from '@/components/ui/Tabulka'
import type { CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { chybajuceUdajeFirmy, nazovFirmy, type Firma } from '@/lib/firmy/vstupy'
import { obrazovkaSpravy, trasaFirmy } from '@/lib/pohlady/sprava'
import { NovaFirma } from './NovaFirma'
import { TON_STAVU } from './StavFirmy'
import { STITOK_STAVU, stavFirmy, textFiriem, textZakaziek } from './texty'

/** Stĺpce, ktoré sú až od 768 px (na mobile je stav štítok pod názvom). */
const OD_MD = 'hidden md:table-cell'

/**
 * Správa · Firmy a ponuka (Číselník dodávateľov ponuky – Jozef Apple HIG):
 * vždy zobrazí číselník všetkých firiem, ktoré môžu vystavovať ponuky, s jasným hlavným tlačidlom „Pridať firmu“.
 * Riadok ukazuje logo, názov, IČO / DPH / predponu číslovania, chýbajúce údaje, počet zákaziek, stav a šípku `›`.
 * Celý riadok otvára detail a úpravu firmy (`/sprava/firma/<id>`).
 */
export function ZoznamFiriem({
  firmy: zoServera,
  odstranena = null,
  cislovanie,
}: {
  firmy: Firma[]
  odstranena?: string | null
  /** rok, počítadlá čísel a predpony firiem – Nová firma (návrh predpony, ukážka čísla) */
  cislovanie: CislovanieFiriem
}) {
  const [firmy] = useStavZoServera(zoServera)
  const [nova, setNova] = useState(false)
  const [hlasenie] = useState<Hlasenie | null>(() => (odstranena ? { druh: 'ok', text: `Firma „${odstranena}“ je odstránená.` } : null))
  const aktivnych = firmy.filter((f) => f.aktivna).length

  // hláška po odstránení sa ukáže raz – adresa bez `?odstranena=`
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  return (
    <>
      <HlavickaSpravy
        obrazovka={{
          nazov: obrazovkaSpravy('firma').nazov,
          popis: 'Číselník firiem (dodávateľov), ktoré môžu vystavovať cenové ponuky. Dodávateľa si vyberáš pri každej zákazke aj ponuke.',
        }}
        akcie={
          <Button onClick={() => setNova(true)} aria-haspopup="dialog" data-rz="pridat-firmu">
            <Icon name="plus" />
            Pridať firmu
          </Button>
        }
      />

      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mt-3 [&>p:not(.rounded-xl)]:px-0" />

      <div className="mt-6">
        <p className="stitok-stlpca mb-2 px-1 text-ink-2">Číselník dodávateľov ponuky</p>
        <BoxTabulky
          nazov="Tabuľka firiem"
          data-rz="tabulka-firiem"
          pata={
            <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2">
              <span className="num">{textFiriem(firmy.length)}</span>
              {aktivnych !== firmy.length && <> · {aktivnych} aktívnych</>}
              {' · '}
              {firmy.length <= 1
                ? 'Pridaj ďalšie firmy tlačidlom Pridať firmu, aby si ich mohol vyberať pri vystavovaní ponúk.'
                : 'Predvolenú dostane každá nová zákazka, pri vystavení ponuky ju vieš kedykoľvek prepnúť.'}
            </p>
          }
        >
          <table className={TABULKA.tabulka} aria-label="Firmy">
            <thead>
              <tr>
                <th scope="col" className={TABULKA.hlavicka}>
                  Dodávateľ ponuky
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-28 text-right md:w-36')}>
                  Zákazky
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, OD_MD, 'w-36')}>
                  Stav
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-10')}>
                  <span className="sr-only">Detail</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {firmy.map((f) => (
                <RiadokFirmy key={f.id} f={f} />
              ))}
            </tbody>
          </table>
        </BoxTabulky>
      </div>

      <NovaFirma otvoreny={nova} onZavri={() => setNova(false)} cislovanie={cislovanie} />
    </>
  )
}

/**
 * Riadok číselníka firiem: celý riadok otvára úpravu (`/sprava/firma/<id>`). Ukazuje logo / Apple squircle, názov,
 * kľúčové identifikačné údaje (IČO, DPH, predpona číselného radu), prípadný stav nedoplnených údajov do PDF,
 * počet zákaziek, stavový štítok a šípku `›`.
 */
function RiadokFirmy({ f }: { f: Firma }) {
  const stav = stavFirmy(f)
  const nazov = nazovFirmy(f)
  const chybajuce = chybajuceUdajeFirmy(f).length
  const meta = [
    f.udaje.ico ? `IČO ${f.udaje.ico}` : null,
    f.platitelDph ? (f.udaje.icDph ? f.udaje.icDph : 'Platiteľ DPH') : 'Neplatiteľ DPH',
    f.predponaCisla ? `Rad ${f.predponaCisla}-` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <tr data-firma={nazov} data-stav={stav} className={cx(TABULKA.riadok, TABULKA.aktivny)}>
      <td className={TABULKA.bunkaOvladaca}>
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="hidden h-11 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-card-2 ramik sm:grid" aria-hidden="true">
            {f.logo ? (
              // logo firmy ako data: URI (ako v úprave firmy a v PDF); názov firmy je hneď vedľa
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:${f.logo.typ};base64,${f.logo.base64}`} alt="" className="max-h-9 w-auto max-w-[56px] object-contain" data-rz="logo-v-zozname" />
            ) : (
              <Icon name="domov" size={18} className="text-accent-ink" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <Link href={trasaFirmy(f.id)} className={cx(RIADOK_CIN, 'flex min-h-11 w-full min-w-0 flex-col justify-center')}>
              <span className={cx('block text-[15px] font-bold leading-snug wrap-break-word', stav === 'neaktivna' ? 'text-ink-2' : 'text-ink')}>{nazov}</span>
              {meta && <span className="mt-0.5 block text-[13px] font-medium text-ink-2 num">{meta}</span>}
            </Link>
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              <Chip tone={TON_STAVU[stav]} className={cx('md:hidden', stav === 'aktivna' && 'hidden')}>
                {STITOK_STAVU[stav]}
              </Chip>
              {chybajuce > 0 && <Chip tone="upozornenie">doplniť údaje do PDF</Chip>}
            </span>
          </span>
        </span>
      </td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo, f.pocetZakaziek === 0 ? 'text-ink-2' : 'font-bold')}>{textZakaziek(f.pocetZakaziek)}</td>
      <td className={cx(TABULKA.bunka, OD_MD)}>
        <Chip tone={TON_STAVU[stav]}>{STITOK_STAVU[stav]}</Chip>
      </td>
      <td className={cx(TABULKA.bunka, 'w-10 pl-0 text-right')}>
        <Icon name="chevron" size={16} className="ml-auto text-ink-3" />
      </td>
    </tr>
  )
}
