'use client'

import { Fragment, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { nahladModuluPreKlienta } from '@/lib/klient/akcie'
import type { ModulPreKlienta, UdajPreKlienta } from '@/lib/klient/typy'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import {
  DOLOZKA_PRENESENIA,
  ODDELOVAC_UDAJOV,
  popisUdaja,
  rozdelUdaje,
  textCenyMj,
  textDph,
  textMnozstva,
  textPercent,
  textSumy,
  UPOZORNENIE_NAHLADU,
  ZASTUPNE,
} from '@/lib/klient/zobrazenie'

const STLPCE = '@tab:grid-cols-[minmax(0,1fr)_96px_104px_112px]'

/**
 * Plocha dokumentu ponuky (náhľad pre klienta v Ponuke): biela s rámikom 1 px a polomerom karty, bez tieňa
 * (Koncept 3 §2); vnútri ako PDF.
 */
export const DOKUMENT = 'mx-auto max-w-[940px] rounded-card bg-card p-5 ramik @tab:p-10'

/** Tichý text pod názvom položky (ako poznámka pre klienta); dlhý kód bez medzier sa zalomí, nepretečie. */
const POD_NAZVOM = 'block text-[13px] text-ink-2 wrap-anywhere'

/**
 * Ďalšie údaje položky pod názvom (R54, poradie ako v PDF – `rozdelUdaje`): riadok krátkych údajov „popis hodnota“
 * oddelených „ · “ a pod ním materiál / popis celý so zachovanými riadkami. Popis poľa je tichší než hodnota.
 */
function UdajePolozky({ udaje }: { udaje: readonly UdajPreKlienta[] }) {
  const { kratke, popis } = rozdelUdaje(udaje)
  return (
    <>
      {kratke.length > 0 ? (
        <span className={POD_NAZVOM}>
          {kratke.map((u, i) => (
            <Fragment key={u.pole}>
              {i > 0 ? ODDELOVAC_UDAJOV : null}
              <span className="text-ink-3">{popisUdaja(u)}</span>
              {u.hodnota}
            </Fragment>
          ))}
        </span>
      ) : null}
      {popis ? (
        <span className={`${POD_NAZVOM} whitespace-pre-line`}>
          <span className="text-ink-3">{popisUdaja(popis)}</span>
          {popis.hodnota}
        </span>
      ) : null}
    </>
  )
}

export type ClientPreviewProps = {
  /** objekt zo servera (`nahladModuluPreKlienta`) – nemá nákup, prirážku ani zisk */
  modul: ModulPreKlienta
  /** náhľad sa práve obnovuje (ukazuje sa posledný načítaný) */
  nacitava?: boolean
}

/**
 * Náhľad pre klienta jedného konfigurátora (Main:625–660, od Konceptu 3 iba v náhľade celej ponuky na obrazovke
 * Ponuka – `NahladPonuky`): ponuka modulu tak, ako ju dostane klient – bez nákupných cien, prirážok a zisku (R40).
 * Vykresľuje iba objekt, ktorý zostavil server; nič nepočíta. Rozloženie 1 stĺpec → od `@tab` tabuľka so stĺpcami
 * Položka / Množstvo / Cena / MJ / Spolu (šírka kontajnera náhľadu).
 */
export function ClientPreview({ modul, nacitava = false }: ClientPreviewProps) {
  const h = modul.hlavicka
  return (
    <article data-rz="nahlad-pre-klienta" aria-busy={nacitava || undefined} className={`${DOKUMENT} mt-6`}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        {h.firma.logo ? (
          // logo z Nastavení ako data: URI (bez sieťovej požiadavky); next/image tu nemá čo optimalizovať
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`data:${h.firma.logo.typ};base64,${h.firma.logo.base64}`}
            alt={h.firma.nazov}
            className="h-14 w-auto max-w-44 object-contain"
          />
        ) : (
          <span className="grid h-14 w-44 place-items-center rounded-xl border-2 border-dashed border-line text-sm font-semibold text-ink-2">
            {ZASTUPNE.logo}
          </span>
        )}
        <div className="text-right">
          <p className="text-[13px] text-ink-2">Cenová ponuka</p>
          <p className="text-lg font-bold">{h.cisloPonuky}</p>
        </div>
      </header>
      <h2 className="mt-8 text-2xl font-bold">{modul.nazov}</h2>
      <p className="text-sm text-ink-2">
        {h.zakazka} · verzia {h.verzia}
      </p>
      {modul.upozornenia.length > 0 ? (
        <p role="status" className="mt-4 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink">
          {UPOZORNENIE_NAHLADU}
          {modul.upozornenia.join(', ')}.
        </p>
      ) : null}
      <div
        className={`mt-6 hidden gap-3 text-[11px] font-semibold uppercase tracking-wide text-ink-3 @tab:grid ${STLPCE}`}
        aria-hidden="true"
      >
        <span>Položka</span>
        <span className="text-right">Množstvo</span>
        <span className="text-right">Cena / MJ</span>
        <span className="text-right">Spolu</span>
      </div>
      {modul.sekcie.map((s, i) => (
        <section key={`${i}-${s.nazov}`} className="mt-5">
          <h3 className="flex items-baseline justify-between gap-3 border-b border-ink pb-1.5 text-base font-bold">
            <span>{s.nazov}</span>
            <span className="num">{textSumy(s.spolu)}</span>
          </h3>
          {s.polozky.map((r) => (
            <div key={r.cislo} className={`grid grid-cols-2 gap-x-3 gap-y-0.5 border-b border-line py-2 text-sm ${STLPCE}`}>
              <span className="col-span-2 @tab:col-span-1">
                {r.predmet}
                {r.udaje.length > 0 ? <UdajePolozky udaje={r.udaje} /> : null}
                {r.poznamka ? <span className="block text-[13px] text-ink-2">{r.poznamka}</span> : null}
              </span>
              <span className="text-ink-2 num @tab:text-right">{textMnozstva(r)}</span>
              <span className="hidden text-right num @tab:block">{textCenyMj(r.cenaMj)}</span>
              <span className="text-right font-medium num">{textSumy(r.spolu)}</span>
            </div>
          ))}
        </section>
      ))}
      <dl className="ml-auto mt-8 grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-ink-2">Spolu bez DPH</dt>
        <dd className="text-right font-semibold num">{textSumy(modul.sumy.zaklad)}</dd>
        <dt className="text-ink-2">{textDph(modul.sumy.sadzbaDph)}</dt>
        <dd className="text-right font-semibold num">{textSumy(modul.sumy.dph)}</dd>
        <dt className="text-lg font-bold">Spolu s DPH</dt>
        <dd className="text-right text-lg font-bold num">{textSumy(modul.sumy.sDph)}</dd>
      </dl>
      {modul.prenesenieDanovejPovinnosti ? (
        <p className="ml-auto mt-3 max-w-sm text-[13px] text-ink-2">{DOLOZKA_PRENESENIA}</p>
      ) : null}
      <div className="mt-8 grid gap-6 @tab:grid-cols-3">
        <section>
          <h3 className="text-[13px] font-semibold">Poznámky</h3>
          <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-sm text-ink-2">
            {modul.poznamky.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="text-[13px] font-semibold">Termín</h3>
          <p className="mt-1.5 text-sm text-ink-2">{modul.termin}</p>
        </section>
        <section>
          <h3 className="text-[13px] font-semibold">Platobné podmienky</h3>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm text-ink-2">
            {modul.splatky.map((s, i) => (
              <li key={i}>
                <span className="font-semibold text-ink num">{textPercent(s.podiel)}</span> {s.udalost} –{' '}
                <span className="num">{textSumy(s.suma)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  )
}

export type NahladPreKlientaProps = {
  /** kód modulu (`stavba-praca`, `dvere` …) */
  kod: string
  /**
   * Počká, kým sa uložia rozpracované zmeny (obchod: `obchod.cakajNaUlozenie()`). Server zostaví náhľad z uloženého
   * stavu, takže bez čakania by náhľad nemusel obsahovať poslednú úpravu. Identita funkcie nemusí byť stála.
   */
  cakajNaUlozenie?: () => Promise<void>
  /**
   * Hodnota, ktorá sa zmení pri každej zmene modulu – napr. výsledok modulu z obchodu
   * (`useVysledok((v) => v.moduly[kod])`). Pri zmene sa po uložení náhľad načíta znova; dovtedy ostáva posledný
   * s `aria-busy`. Porovnáva sa identitou (`Object.is`).
   */
  zmena?: unknown
}

type Stav = { kod: string | null; zmena: unknown; modul: ModulPreKlienta | null; chyba: string | null }

/**
 * Náhľad pre klienta s načítaním zo servera (server action `nahladModuluPreKlienta`): klient pošle iba kód modulu,
 * interný rozpočet do prehliadača nejde. Pri rýchlych zmenách sa uplatní iba odpoveď na poslednú z nich.
 *
 * DOČASNE: pohľad „Pre klienta“ v module sa v Koncepte 3 ruší (náhľad je iba v Ponuke). Kým ho skladanie vkladá,
 * ostáva; potom tento komponent, `NahladPreKlientaVObchode` a server action `nahladModuluPreKlienta` zmazať.
 */
export function NahladPreKlienta({ kod, cakajNaUlozenie, zmena }: NahladPreKlientaProps) {
  const [stav, setStav] = useState<Stav>({ kod: null, zmena: undefined, modul: null, chyba: null })
  const pockaj = useEffectEvent(async () => {
    try {
      await cakajNaUlozenie?.()
    } catch {
      // uloženie zlyhalo – náhľad ukáže posledný uložený stav (chybu ukladania ukazuje stav ukladania)
    }
  })

  useEffect(() => {
    let platne = true
    void (async () => {
      await pockaj()
      try {
        const odpoved = await nahladModuluPreKlienta(kod)
        if (!platne) return
        setStav((s) =>
          odpoved.ok ? { kod, zmena, modul: odpoved.modul, chyba: null } : { kod, zmena, modul: s.modul, chyba: odpoved.sprava },
        )
      } catch {
        if (platne) setStav((s) => ({ kod, zmena, modul: s.modul, chyba: 'Náhľad pre klienta sa nepodarilo načítať. Skúste to znova.' }))
      }
    })()
    return () => {
      platne = false
    }
  }, [kod, zmena])

  const nacitava = stav.kod !== kod || !Object.is(stav.zmena, zmena)
  return (
    <>
      {stav.chyba ? (
        <p role="alert" className="mx-auto mt-6 max-w-[940px] rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {stav.chyba}
        </p>
      ) : null}
      {stav.modul ? (
        <ClientPreview modul={stav.modul} nacitava={nacitava} />
      ) : (
        <div aria-busy={nacitava || undefined} className={`${DOKUMENT} mt-6 grid min-h-56 place-items-center`}>
          <p role="status" className="text-sm text-ink-2">
            {nacitava ? 'Načítava sa náhľad pre klienta…' : ''}
          </p>
        </div>
      )}
    </>
  )
}

/**
 * Náhľad pre klienta v konfigurátore (vnútri `ObchodProvider`): pred načítaním počká na uloženie zmien v obchode
 * a obnoví sa pri každej zmene modulu (položky, poznámky, termín, splátky) aj jeho výsledku (výmery, prirážka).
 * Zapojenie: `<KonfiguratorModulu kod={kod} nahladPreKlienta={<NahladPreKlientaVObchode kod={kod} />} … />`.
 */
export function NahladPreKlientaVObchode({ kod }: { kod: string }) {
  const obchod = useObchod()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const vysledok = useVysledok((v) => v.moduly[kod])
  const zmena = useMemo(() => [modul, vysledok], [modul, vysledok])
  return <NahladPreKlienta kod={kod} cakajNaUlozenie={() => obchod.cakajNaUlozenie()} zmena={zmena} />
}
