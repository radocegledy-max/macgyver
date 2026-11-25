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
import { nazovFirmy, type Firma } from '@/lib/firmy/vstupy'
import { obrazovkaSpravy, trasaFirmy } from '@/lib/pohlady/sprava'
import { NovaFirma } from './NovaFirma'
import { TON_STAVU } from './StavFirmy'
import { STITOK_STAVU, stavFirmy, textFiriem, textZakaziek } from './texty'

/** Stĺpce, ktoré sú až od 768 px (na mobile je stav štítok pod názvom). */
const OD_MD = 'hidden md:table-cell'

/**
 * Správa · Firmy a ponuka s viacerými firmami (Vzhľad B §4.7): nadpis s vetou a jediným hlavným činom „Pridať firmu“
 * (dialóg s názvom – úprava novej firmy sa hneď otvorí) a **tabuľka v boxe** – Firma (logo od 640 px, názov, pod ním IČO),
 * Zákazky (počet aj archivovaných), Stav (štítok predvolená / aktívna / neaktívna; neaktívna má tichý názov). Celý
 * riadok otvára úpravu firmy (`/sprava/firma/<id>`) – klávesnica: odkaz s názvom firmy.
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

  // hláška po odstránení sa ukáže raz – adresa bez `?odstranena=`
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  return (
    <>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('firma')}
        akcie={
          <Button onClick={() => setNova(true)} aria-haspopup="dialog" data-rz="pridat-firmu">
            <Icon name="plus" />
            Pridať firmu
          </Button>
        }
      />

      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mt-3 [&>p:not(.rounded-xl)]:px-0" />

      <BoxTabulky
        nazov="Tabuľka firiem"
        className="mt-6"
        data-rz="tabulka-firiem"
        pata={
          <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2">
            <span className="num">{textFiriem(firmy.length)}</span> · predvolenú dostane každá nová zákazka
          </p>
        }
      >
        <table className={TABULKA.tabulka} aria-label="Firmy">
          <thead>
            <tr>
              <th scope="col" className={TABULKA.hlavicka}>
                Firma
              </th>
              <th scope="col" className={cx(TABULKA.hlavicka, 'w-28 text-right md:w-36')}>
                Zákazky
              </th>
              <th scope="col" className={cx(TABULKA.hlavicka, OD_MD, 'w-36')}>
                Stav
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

      <NovaFirma otvoreny={nova} onZavri={() => setNova(false)} cislovanie={cislovanie} />
    </>
  )
}

/**
 * Riadok tabuľky firiem: celý riadok otvára úpravu (odkaz s názvom v prvej bunke s neviditeľnou plochou cez riadok –
 * `RIADOK_CIN`). Logo ako malý náhľad (bez loga tichá plocha); neaktívna firma má tichý názov a štítok.
 */
function RiadokFirmy({ f }: { f: Firma }) {
  const stav = stavFirmy(f)
  const nazov = nazovFirmy(f)
  return (
    <tr data-firma={nazov} data-stav={stav} className={cx(TABULKA.riadok, TABULKA.aktivny)}>
      <td className={TABULKA.bunkaOvladaca}>
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="hidden h-11 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-hlavicka ramik sm:grid" aria-hidden="true">
            {f.logo ? (
              // logo firmy ako data: URI (ako v úprave firmy a v PDF); názov firmy je hneď vedľa
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:${f.logo.typ};base64,${f.logo.base64}`} alt="" className="max-h-9 w-auto max-w-[72px] object-contain" data-rz="logo-v-zozname" />
            ) : (
              <Icon name="obrazok" size={16} className="text-ink-2" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <Link href={trasaFirmy(f.id)} className={cx(RIADOK_CIN, 'flex min-h-11 w-full min-w-0 flex-col justify-center')}>
              <span className={cx('block text-[15px] font-bold leading-snug wrap-break-word', stav === 'neaktivna' ? 'text-ink-2' : 'text-ink')}>{nazov}</span>
              {f.udaje.ico && <span className="block text-[13px] font-medium text-ink-2 num">IČO {f.udaje.ico}</span>}
            </Link>
            <Chip tone={TON_STAVU[stav]} className={cx('mt-1 md:hidden', stav === 'aktivna' && 'hidden')}>
              {STITOK_STAVU[stav]}
            </Chip>
          </span>
        </span>
      </td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo, f.pocetZakaziek === 0 ? 'text-ink-2' : 'font-bold')}>{textZakaziek(f.pocetZakaziek)}</td>
      <td className={cx(TABULKA.bunka, OD_MD)}>
        <Chip tone={TON_STAVU[stav]}>{STITOK_STAVU[stav]}</Chip>
      </td>
    </tr>
  )
}
