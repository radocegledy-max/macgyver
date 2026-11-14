'use client'

import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { CastSpravy } from '@/components/sprava/prvky'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { chybajuceUdajeFirmy, type NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import { textyPonuky } from '@/lib/sprava/akcie'
import type { TextyPonuky } from '@/lib/sprava/typy'
import { formatujCas } from '@/lib/store/texty'
import { Upozornenie } from './spolocne'
import { textChybajucichUdajov, type Obnovenie } from './texty'
import { CastTextovPonuky } from './TextyPonuky'
import { CastLoga, CastUdajovFirmy } from './UdajeFirmy'

export type FirmaAPonukaProps = {
  nastavenia: Nastavenia
  /** texty ponuky (úvod, záver, platnosť) – `textyPonuky()` */
  texty: TextyPonuky
  /** je zákazka, ktorej PDF poslúži ako ukážka (posledná otvorená, inak vzor) */
  ukazkovePdf: boolean
}

/**
 * Správa · Firma a ponuka (Koncept 3 §4.7): jedna stránka v častiach pod nadpismi – Údaje firmy (formulár), Logo
 * (nahranie hneď po výbere súboru, odstránenie), Texty ponuky (úvod, záver, platnosť) a ukážkové PDF. Chýbajúce údaje
 * firmy (v PDF by ostal zástupný text) ohlási tiché upozornenie hore. Nastavenia sú jeden riadok so spoločnou verziou:
 * po každom uložení dostanú všetky časti čerstvú verziu; pri konflikte ponúknu „Načítať znova“.
 */
export function FirmaAPonuka({ nastavenia: zoServera, texty: textyZoServera, ukazkovePdf }: FirmaAPonukaProps) {
  const [nastavenia, setNastavenia] = useStavZoServera(zoServera)
  const [texty, setTexty] = useStavZoServera(textyZoServera)
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')
  const chybaju = textChybajucichUdajov(chybajuceUdajeFirmy(nastavenia))

  const obnov = async (): Promise<Obnovenie> => {
    const [n, t] = await Promise.all([udajeNastaveni(), textyPonuky()])
    if (!n.ok) return { ok: false, sprava: n.sprava }
    if (!t.ok) return { ok: false, sprava: t.sprava }
    setNastavenia(n.nastavenia)
    setTexty(t.texty)
    return { ok: true, nastavenia: n.nastavenia, texty: t.texty }
  }

  return (
    <>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('firma')} pod={zmenene ? <p className="mt-3 text-sm text-ink-2">Naposledy zmenené {zmenene}</p> : null} />

      <div role="status" data-rz="chybajuce-udaje">
        {chybaju && (
          <Upozornenie className="mt-6 max-w-2xl">
            <p>
              <span className="font-semibold">V ponuke zatiaľ chýba:</span> {chybaju}.
            </p>
            <p className="mt-0.5 text-sm">Kým to nedoplníte, PDF aj náhľad pre klienta ukážu namiesto toho zástupný text.</p>
          </Upozornenie>
        )}
      </div>

      <div className="mt-10">
        <CastUdajovFirmy nastavenia={nastavenia} onUlozene={setNastavenia} onObnov={obnov} />
        <CastLoga nastavenia={nastavenia} onUlozene={setNastavenia} onObnov={obnov} />
        <CastTextovPonuky
          texty={texty}
          verziaRiadku={nastavenia.verziaRiadku}
          onObnov={obnov}
          onUlozene={async (t) => {
            setTexty(t)
            // texty zmenili verziu riadku nastavení – ostatné časti ju potrebujú hneď, „Naposledy zmenené“ po načítaní
            setNastavenia((n) => ({ ...n, verziaRiadku: t.verziaRiadku }))
            const v = await udajeNastaveni()
            // medzitým mohla uložiť iná časť (novšia verzia) – staršie načítanie ju neprepíše
            if (v.ok) setNastavenia((n) => (v.nastavenia.verziaRiadku >= n.verziaRiadku ? v.nastavenia : n))
          }}
        />
        <CastSpravy
          id="ukazka"
          nadpis="Ukážka ponuky"
          popis={
            ukazkovePdf
              ? 'PDF ponuky naposledy otvorenej zákazky s údajmi firmy, logom a textami z tejto stránky.'
              : 'Ukážkové PDF bude k dispozícii, keď bude v aplikácii aspoň jedna zákazka.'
          }
        >
          {ukazkovePdf ? (
            <a href="/api/export/pdf" className={buttonClass({ variant: 'secondary', size: 'md' })} data-rz="ukazkove-pdf">
              <Icon name="sipkaDole" size={18} />
              Stiahnuť ukážkové PDF
            </a>
          ) : undefined}
        </CastSpravy>
      </div>
    </>
  )
}
