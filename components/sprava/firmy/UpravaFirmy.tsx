'use client'

import { useEffect, useState } from 'react'
import { BoxCasti, STLPCE_NASTAVENI, TeloBoxu, Upozornenie } from '@/components/nastavenia/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { Button, buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { detailFirmy } from '@/lib/data/firmy'
import type { CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { chybajuceUdajeFirmy, nazovFirmy, type Firma } from '@/lib/firmy/vstupy'
import { obrazovkaSpravy, trasaSpravy } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { NovaFirma } from './NovaFirma'
import { StavFirmy } from './StavFirmy'
import { CastTextovPonuky } from './TextyPonuky'
import { HLASKA_NOVEJ, popisFirmy, textChybajucichUdajov, type Obnovenie } from './texty'
import { CastLoga, CastUdajovFirmy } from './UdajeFirmy'

export type UpravaFirmyProps = {
  firma: Firma
  /** počet všetkých firiem – 1 = obrazovka ako do kola k9 („Firmy a ponuka“ rovno s úpravou jedinej firmy) */
  pocetFiriem: number
  /** je zákazka, ktorej PDF poslúži ako ukážka (posledná otvorená, inak vzor) */
  ukazkovePdf: boolean
  /** firma práve pridaná / skopírovaná (`?nova=`) – tichá hláška hore */
  nova?: 'pridana' | 'kopia' | null
  /** názov práve odstránenej firmy (`?odstranena=`, po odstránení predposlednej) */
  odstranena?: string | null
  /** rok, počítadlá čísel a predpony firiem – pole predpony a Nová firma (kolo k10) */
  cislovanie: CislovanieFiriem
}

/**
 * Úprava firmy (Správa → Firmy a ponuka, Vzhľad B §4.7): časti v boxoch – vľavo formuláre Údaje firmy (s overením IČ
 * DPH vo VIES) a Texty ponuky, vpravo úzky stĺpec (od 1 280 px, inak pod nimi) Logo (nahranie hneď po výbere súboru),
 * Ukážka ponuky (PDF aktívnej zákazky s touto firmou) a Stav. Chýbajúce údaje (v PDF by ostal zástupný text) ohlási
 * tiché upozornenie nad boxmi. Firma je jeden riadok so spoločnou verziou: po každom uložení dostanú všetky časti
 * čerstvú firmu; pri konflikte ponúknu „Načítať znova“.
 *
 * S **jedinou firmou** je to obrazovka „Firmy a ponuka“ ako do kola k9 – nadpis obrazovky, nenápadne „Pridať ďalšiu
 * firmu“ v hlavičke a v bloku Stav „Vytvoriť kópiu“. S viacerými firmami je nad nadpisom (názov firmy) tichý odkaz
 * „‹ Firmy a ponuka“ späť na zoznam.
 */
export function UpravaFirmy({ firma: zoServera, pocetFiriem, ukazkovePdf, nova = null, odstranena = null, cislovanie }: UpravaFirmyProps) {
  const [firma, setFirma] = useStavZoServera(zoServera)
  const [novaFirma, setNovaFirma] = useState(false)
  const [hlasenie] = useState<Hlasenie | null>(() =>
    nova ? { druh: 'ok', text: HLASKA_NOVEJ[nova] } : odstranena ? { druh: 'ok', text: `Firma „${odstranena}“ je odstránená.` } : null,
  )
  const jedina = pocetFiriem <= 1
  const zmenene = [formatujCas(firma.zmenene.kedy), firma.zmenene.kto].filter(Boolean).join(' · ')
  const chybaju = textChybajucichUdajov(chybajuceUdajeFirmy(firma))

  // hláška po pridaní / odstránení sa ukáže raz – adresa bez `?nova=` / `?odstranena=` (obnovenie ju neukáže znova)
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const obnov = async (): Promise<Obnovenie> => {
    const v = await detailFirmy(firma.id)
    if (!v.ok) return { ok: false, sprava: v.sprava }
    setFirma(v.firma)
    return { ok: true, firma: v.firma }
  }

  const pod = zmenene ? <p className="mt-1.5 text-[13px] font-medium text-ink-2">Naposledy zmenené {zmenene}</p> : null

  return (
    <>
      {jedina ? (
        <HlavickaSpravy
          obrazovka={obrazovkaSpravy('firma')}
          pod={pod}
          akcie={
            <Button variant="quiet" onClick={() => setNovaFirma(true)} aria-haspopup="dialog" data-rz="pridat-dalsiu-firmu">
              <Icon name="plus" />
              Pridať ďalšiu firmu
            </Button>
          }
        />
      ) : (
        <HlavickaSpravy
          nadtitul={<OdkazSpat href={trasaSpravy('firma')} text="Firmy a ponuka" rz="spat-na-firmy" />}
          nazov={<span className="wrap-break-word">{nazovFirmy(firma)}</span>}
          popis={popisFirmy(firma)}
          pod={pod}
        />
      )}

      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mt-3 [&>p:not(.rounded-xl)]:px-0" />

      <div role="status" data-rz="chybajuce-udaje">
        {chybaju && (
          <Upozornenie className="mt-6">
            <p>
              <span className="font-extrabold">V ponuke zatiaľ chýba:</span> {chybaju}.
            </p>
            <p className="mt-0.5 text-sm">Kým to nedoplníte, PDF aj náhľad pre klienta ukážu namiesto toho zástupný text.</p>
          </Upozornenie>
        )}
      </div>

      <div className={`mt-6 ${STLPCE_NASTAVENI}`}>
        <div className="grid min-w-0 gap-8">
          <CastUdajovFirmy firma={firma} onUlozene={setFirma} onObnov={obnov} cislovanie={cislovanie} />
          <CastTextovPonuky firma={firma} onUlozene={setFirma} onObnov={obnov} />
        </div>
        <div className="grid min-w-0 gap-8">
          <CastLoga firma={firma} onUlozene={setFirma} onObnov={obnov} />
          <BoxCasti
            id="ukazka"
            nadpis="Ukážka ponuky"
            popis={
              ukazkovePdf
                ? 'PDF ponuky naposledy otvorenej zákazky s údajmi, logom a textami tejto firmy.'
                : 'Ukážkové PDF bude k dispozícii, keď bude v aplikácii aspoň jedna zákazka.'
            }
          >
            {ukazkovePdf ? (
              <TeloBoxu>
                <a
                  href={`/api/export/pdf?firma=${encodeURIComponent(firma.id)}`}
                  className={buttonClass({ variant: 'secondary', size: 'md', className: 'xl:w-full' })}
                  data-rz="ukazkove-pdf"
                >
                  <Icon name="sipkaDole" size={18} />
                  Stiahnuť ukážkové PDF
                </a>
              </TeloBoxu>
            ) : undefined}
          </BoxCasti>
          <StavFirmy firma={firma} pocetFiriem={pocetFiriem} onUlozene={setFirma} onObnov={obnov} />
        </div>
      </div>

      {jedina && <NovaFirma otvoreny={novaFirma} onZavri={() => setNovaFirma(false)} cislovanie={cislovanie} />}
    </>
  )
}
