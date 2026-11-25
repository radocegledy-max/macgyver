'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BoxTabulky, TABULKA } from '@/components/sprava/prvky'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { RIADOK_CIN, TABULKA_NAD_RIADKOM } from '@/components/ui/Tabulka'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { upravSkript } from '@/lib/agent/akcie'
import type { Skript } from '@/lib/data/agent/skripty'
import { plural } from '@/lib/kalkulacia/format'
import { trasaSkriptu } from '@/lib/pohlady/sprava'
import { STITOK_POVODU, textPoctuSkriptov, textPouzitia } from './texty'

/** Stĺpce, ktoré sú až od 768 px (na mobile je použitie pod názvom). */
const OD_MD = 'hidden md:table-cell'

/**
 * Správa → Agent → Skripty (iba Admin): tabuľka v boxe ako Firmy a ponuka – Skript (názov, popis, tichý štítok odkiaľ
 * vznikol, počet krokov), Použitý (koľkokrát, naposledy – dátum v Europe/Bratislava), Aktívny (prepínač – platí hneď,
 * namiesto potvrdenia „Vrátiť“). Celý riadok otvára detail skriptu (`/sprava/agent/<id>`). Bez skriptov pokojná veta,
 * ako skript vzniká.
 */
export function ZoznamSkriptov({ skripty: zoServera, hlaska = null }: { skripty: Skript[]; hlaska?: string | null }) {
  const [skripty, setSkripty] = useStavZoServera(zoServera)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() => (hlaska ? { druh: 'ok', text: hlaska } : null))
  const [pracuje, setPracuje] = useState<string | null>(null)

  const nastavAktivny = async (s: Skript, aktivny: boolean, vratenie = false) => {
    if (pracuje) return
    setPracuje(s.id)
    // hneď prepnúť (zápis beží na pozadí); pri chybe sa vráti
    setSkripty((x) => x.map((y) => (y.id === s.id ? { ...y, aktivny } : y)))
    const v = await upravSkript(s.id, { aktivny })
    setPracuje(null)
    if (!v.ok) {
      setSkripty((x) => x.map((y) => (y.id === s.id ? { ...y, aktivny: !aktivny } : y)))
      return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    setSkripty((x) => x.map((y) => (y.id === s.id ? v.skript : y)))
    if (vratenie) return setHlasenie({ druh: 'ok', text: `Skript „${s.nazov}“ je ${aktivny ? 'znova zapnutý' : 'znova vypnutý'}.` })
    setHlasenie({
      druh: 'ok',
      text: aktivny ? `Skript „${s.nazov}“ je zapnutý – agent ho znova ponúka.` : `Skript „${s.nazov}“ je vypnutý – agent ho neponúkne, kým ho nezapnete.`,
      akcia: { text: 'Vrátiť', onClick: () => void nastavAktivny(v.skript, !aktivny, true) },
    })
  }

  if (skripty.length === 0) {
    return (
      <>
        <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mb-3 [&>p:not(.rounded-xl)]:px-0" />
        <TichyBlok as="section" ikona="asistent" role="status" data-rz="ziadne-skripty" className="max-w-[760px] items-start!">
          <div className="min-w-0 flex-[1_1_320px] py-0.5">
            <p className="font-extrabold text-ink">Firma zatiaľ nemá žiadny skript</p>
            <p className="mt-0.5 text-sm font-medium text-ink-2">
              Skript je váš postup, ktorý agent spraví jedným klikom a bez AI – napríklad zapne konfigurátory a pridá položky, ktoré dávate do každej kúpeľne.
            </p>
            <p className="mt-2 text-sm font-medium text-ink-2">
              Vznikne v otvorenej zákazke (Agent → „Uložiť zákazku ako skript“), z návrhu v Zvyklostiach, alebo tu tlačidlom „Nový skript“.
            </p>
          </div>
        </TichyBlok>
      </>
    )
  }

  return (
    <>
      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mb-3 [&>p:not(.rounded-xl)]:px-0" />
      <BoxTabulky
        nazov="Tabuľka skriptov"
        data-rz="tabulka-skriptov"
        pata={
          <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2">
            <span className="num">{textPoctuSkriptov(skripty)}</span> · vypnutý skript agent neponúka
          </p>
        }
      >
        <table className={TABULKA.tabulka} aria-label="Skripty">
          <thead>
            <tr>
              <th scope="col" className={TABULKA.hlavicka}>
                Skript
              </th>
              <th scope="col" className={cx(TABULKA.hlavicka, OD_MD, 'w-56')}>
                Použitý
              </th>
              <th scope="col" className={cx(TABULKA.hlavicka, 'w-24 text-right md:w-28')}>
                Aktívny
              </th>
            </tr>
          </thead>
          <tbody>
            {skripty.map((s) => (
              <RiadokSkriptu key={s.id} s={s} pracuje={pracuje === s.id} onAktivny={(a) => void nastavAktivny(s, a)} />
            ))}
          </tbody>
        </table>
      </BoxTabulky>
    </>
  )
}

function RiadokSkriptu({ s, pracuje, onAktivny }: { s: Skript; pracuje: boolean; onAktivny: (aktivny: boolean) => void }) {
  const povod = STITOK_POVODU[s.povod]
  const pouzitie = textPouzitia(s.pouzity, s.naposledy)
  const kroky = s.kroky === null ? null : plural(s.kroky.length, 'krok', 'kroky', 'krokov')
  return (
    <tr data-skript={s.nazov} data-aktivny={s.aktivny} className={cx(TABULKA.riadok, TABULKA.aktivny)}>
      <td className={TABULKA.bunkaOvladaca}>
        <Link href={trasaSkriptu(s.id)} className={cx(RIADOK_CIN, 'flex min-h-11 w-full min-w-0 flex-col justify-center py-1')}>
          <span className={cx('block text-[15px] font-bold leading-snug wrap-break-word', s.aktivny ? 'text-ink' : 'text-ink-2')}>{s.nazov}</span>
          {s.popis && <span className="line-clamp-2 block text-sm font-medium text-ink-2 wrap-break-word">{s.popis}</span>}
        </Link>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-ink-2">
          {kroky && <span className="num">{kroky}</span>}
          {povod && <Chip>{povod}</Chip>}
          {s.kroky === null && <Chip tone="upozornenie">treba opraviť</Chip>}
          {!s.aktivny && <Chip>vypnutý</Chip>}
          <span className="md:hidden">{pouzitie}</span>
        </span>
      </td>
      <td className={cx(TABULKA.bunka, OD_MD, 'text-sm font-medium', s.pouzity === 0 ? 'text-ink-2' : 'text-ink')}>{pouzitie}</td>
      <td className={cx(TABULKA.bunka, 'text-right')}>
        <span className={cx(TABULKA_NAD_RIADKOM, 'inline-flex')}>
          <Prepinac zapnuty={s.aktivny} onPrepni={onAktivny} nazov={`Aktívny – ${s.nazov}`} disabled={pracuje} rz="aktivny-skript" />
        </span>
      </td>
    </tr>
  )
}
