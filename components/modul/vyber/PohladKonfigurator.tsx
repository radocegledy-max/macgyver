'use client'

import Link from 'next/link'
import { useCallback, useId, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Icon } from '@/components/ui/Icon'
import type { Polozka } from '@/lib/kalkulacia'
import type { Zostava } from '@/lib/sprava/typy'
import { plural } from '@/lib/kalkulacia/format'
import {
  aktivnyKrok,
  hladajVKrokoch,
  krokyVyberu,
  obsahKroku,
  polozkySekcie,
  sekciaPredKrokom,
  zodpovedaDodavatelovi,
  type CielPridania,
  type KrokVyberu,
  type VybranyKrok,
} from '@/lib/konfigurator/vyber'
import { zmenaVPonuke } from '@/lib/pohlady/ponuka'
import { trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { NotesCard } from '../NotesCard'
import { PaymentsTimeline } from '../PaymentsTimeline'
import { TermCard } from '../TermCard'
import { useDataVyberu } from './DataVyberu'
import { KartaCennika, KartaMimo, type SpolocneKariet } from './KartyVyberu'
import { KrokyKonfiguratora } from './KrokyKonfiguratora'
import { oznamCitacke } from '../oznamenie'
import { hlavnaSekcia, zostavyPasu } from '@/lib/zostavy'
import { PanelZostavy, type VysledokPridaniaZostavy } from './PanelZostavy'
import { PasZostav } from './PasZostav'
import { PasSuhrnu, SuhrnKonfiguratora } from './SuhrnKonfiguratora'
import { UlozitAkoZostavu } from './UlozitAkoZostavu'
import { VlastnaPolozka } from './VlastnaPolozka'
import { useObchod } from '@/lib/store/react'

/** Odkaz do Správy → Cenník (Admin). */
const TRASA_CENNIKA = trasaSpravy('cennik')

const PRAZDNE: readonly Polozka[] = []

/**
 * Pohľad Konfigurátor (predvolený pohľad modulu, KONCEPT-2 §3): kroky = sekcie, výber z cenníka firmy pre zvolenú
 * sekciu (karty s „Pridať“, stepperom, „z výmery“, Podrobnosťami), hľadanie v celom cenníku modulu, filter
 * dodávateľa, položky mimo cenníka, vlastná položka a súhrn s „Ponuka pre klienta“. Rozpočtár vyberá, nepíše.
 * Bez práva meniť (Čitateľ, odoslaná verzia) iba kroky a vybrané položky.
 */
export function PohladKonfigurator() {
  const { kod, upravy, krok, nastavKrok, dotaz, nastavDotaz, korenRef, vykonaj, zostava, nastavZostavu } = useKonfigurator()
  const obchod = useObchod()
  const data = useDataVyberu()
  const idNadpisu = useId()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const zoznamVymer = useRozpocet((s) => s.rozpocet.vymery)
  const vm = useVysledok((v) => v.moduly[kod])
  const vymery = useVysledok((v) => v.vymery)
  const polozky = modul?.polozky ?? PRAZDNE

  const kroky = useMemo(() => krokyVyberu(data.cennik?.sekcie ?? null, modul?.sekcie ?? []), [data.cennik, modul?.sekcie])
  const aktivny = aktivnyKrok(kroky, krok)
  const index = aktivny ? kroky.indexOf(aktivny) : -1
  const dalsi = index >= 0 ? (kroky[index + 1] ?? null) : null
  // filter dodávateľa platí pre všetky kroky; vybrané položky ostávajú vidieť vždy
  const [dodavatel, setDodavatel] = useState('')
  const nazovVymery = useCallback((k: string) => zoznamVymer.find((v) => v.kod === k)?.nazov ?? k, [zoznamVymer])
  // posledná pridaná zostava (tichý riadok nad kartami, kým sa nezmení krok)
  const [pridana, setPridana] = useState<{ text: string; krok: string | null } | null>(null)
  const [snimkaZostavy, setSnimkaZostavy] = useState<Zostava | null>(null)

  const vyberKrok = (k: VybranyKrok) => {
    flushSync(() => {
      nastavKrok(k)
      setPridana(null)
    })
    const nadpis = korenRef.current?.querySelector<HTMLElement>('[data-rz="vyber-nadpis"]')
    if (!nadpis) return
    nadpis.focus({ preventScroll: true })
    // „Ďalej“ na konci dlhého zoznamu: nový krok sa ukáže od začiatku
    const posun = nadpis.closest<HTMLElement>('[data-rz="ovl-scroll"]')
    if (posun && nadpis.getBoundingClientRect().top < posun.getBoundingClientRect().top) nadpis.scrollIntoView({ block: 'start' })
  }

  if (!modul || !vm) return null

  const spolocne: SpolocneKariet = { prirazka: modul.prirazka, vysledky: vm.polozky, vymery, zoznamVymer, nazovVymery }
  const ciel = (k: KrokVyberu): CielPridania => ({ sekciaId: k.sekciaId, nazov: k.nazov, za: sekciaPredKrokom(kroky, kroky.indexOf(k)) })
  const hladanie = upravy && dotaz.trim() !== ''
  const vysledky = hladanie ? hladajVKrokoch(kroky, polozky, data.cennikPodlaId, dotaz, dodavatel) : []
  const obsah = aktivny ? obsahKroku(aktivny, polozky, data.cennikPodlaId) : { ine: [], karty: [] }
  const karty = obsah.karty.filter((k) => (upravy ? zodpovedaDodavatelovi(k, dodavatel) : k.instancie.length > 0))
  // náhľady obrázkov: ak má obrázok aspoň jedna karta zobrazeného zoznamu, miesto naň majú všetky (bez obrázka
  // zástupný štvorec); inak karty bez zmeny
  const nahladKroku = karty.some((k) => k.polozka.obrazok !== null) || obsah.ine.some((x) => x.cennik?.obrazok != null)
  const nahladHladania = vysledky.some((s) => s.karty.some((k) => k.polozka.obrazok !== null))
  const dodavatelia = data.cennik?.dodavatelia ?? []
  const prazdnyModul = vm.pocetPoloziek === 0
  const bezCennika = data.cennik !== null && data.cennik.pocetPoloziek === 0
  // vypnutý konfigurátor (Správa → „Zapnutý v novej zákazke“ alebo Ponuka): položky sa dajú vyberať, ale do ponuky
  // nepôjdu – povie to a ponúkne zapnutie (tá istá operácia ako „Zapnúť“ na rozcestníku a prepínač v Ponuke)
  const vypnuty = !modul.zapnuty
  // zostavy: pás so všetkými zostavami (najprv tie s položkou v otvorenom kroku; pri hľadaní skrytý) a panel otvorenej zostavy
  const zostavyVPase = upravy && !hladanie ? zostavyPasu(data.zostavy, data.cennikPodlaId, aktivny?.klucCennika ?? null) : []
  const najdena = upravy && zostava !== null ? (data.zostavy.find((z) => z.id === zostava) ?? null) : null
  // otvorený panel drží zostavu, s ktorou sa otvoril – obnova zostáv pri návrate na kartu (úprava či zmazanie v Správe)
  // ho neprekreslí ani nezavrie a rozpracované voľby ostanú; nová podoba sa ukáže pri ďalšom otvorení
  if (zostava === null ? snimkaZostavy !== null : najdena !== null && snimkaZostavy?.id !== zostava) setSnimkaZostavy(zostava === null ? null : najdena)
  const otvorenaZostava = upravy && zostava !== null ? (snimkaZostavy?.id === zostava ? snimkaZostavy : najdena) : null
  const otvorZostavu = (id: string) => nastavZostavu(id)
  const poPridani = (v: VysledokPridaniaZostavy) => {
    const r = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
    const sekcieNovych = v.polozky.flatMap((id) => r?.polozky.find((p) => p.id === id)?.sekciaId ?? [])
    const ciel = hlavnaSekcia(sekcieNovych)
    const kolko = v.pocet > 1 ? ` (${v.pocet}×)` : ''
    const text = `Pridaná zostava „${v.nazov}“${kolko} – ${plural(v.polozky.length, 'položka', 'položky', 'položiek')}. Vrátiť zmenu (Ctrl Z) ju vráti celú.`
    // panel sa zavrie (focus sa vráti na kartu zostavy); ak v aktívnom kroku nič nepribudlo, otvorí sa krok, kam
    // pribudlo najviac položiek
    flushSync(() => nastavZostavu(null))
    const ostava = aktivny?.sekciaId != null && sekcieNovych.includes(aktivny.sekciaId)
    if (!ostava && ciel) {
      vyberKrok({ sekciaId: ciel })
      setPridana({ text, krok: ciel })
    } else setPridana({ text, krok: aktivny?.sekciaId ?? null })
    oznamCitacke(korenRef.current, `Pridaná zostava „${v.nazov}“${kolko} – ${plural(v.polozky.length, 'položka', 'položky', 'položiek')}.`)
  }

  return (
    // vlastný blok: lepkavý pás súhrnu sa drží iba v ňom (nie nad hlavičkou a lištou modulu); prvok s focusom sa
    // posunie nad pás súhrnu a tlačidlo asistenta (pod 768 px sú nad sebou) – WCAG 2.4.11
    <div
      data-rz="pohlad-konfigurator"
      className="[&_:is(a,button,input,select,textarea)]:scroll-mb-44 @tab:[&_:is(a,button,input,select,textarea)]:scroll-mb-28 @desk:[&_:is(a,button,input,select,textarea)]:scroll-mb-0"
    >
      {vypnuty && (
        <div data-rz="vypnuty-konfigurator" role="status" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-warn-soft px-4 py-2.5 text-sm text-warn-ink">
          <span className="min-w-0 flex-1 basis-64 font-medium">Konfigurátor je v tejto zákazke vypnutý – jeho položky do ponuky pre klienta nepôjdu.</span>
          {upravy && (
            <button
              type="button"
              onClick={() => vykonaj(zmenaVPonuke(kod, true))}
              className="inline-flex min-h-11 items-center rounded-xl bg-card px-3 text-[13px] font-semibold text-ink elev-card"
            >
              Zapnúť do ponuky
            </button>
          )}
        </div>
      )}
      <div
        data-rise
        className="mt-4 grid items-start gap-4 @lap:grid-cols-[15rem_minmax(0,1fr)] @desk:grid-cols-[16rem_minmax(0,1fr)_21rem]"
      >
        <KrokyKonfiguratora kroky={kroky} aktivny={aktivny} vm={vm} onVyber={vyberKrok} />

        <section aria-labelledby={idNadpisu} data-rz="vyber" className="min-w-0 rounded-3xl bg-card p-3 elev-card @tab:p-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-1 basis-56 flex-wrap items-center justify-between gap-x-2">
              <h2
                id={idNadpisu}
                data-rz="vyber-nadpis"
                tabIndex={-1}
                className="min-w-0 scroll-mt-4 px-1 font-display text-[22px] font-bold leading-7 tracking-tight wrap-break-word"
              >
                {hladanie ? 'Hľadanie v cenníku' : (aktivny?.nazov ?? modul.nazov)}
              </h2>
              {/* skratka do Správy (Admin) – rozpočtár ju nevidí */}
              {data.spravaCennika && (
                <Link
                  href={trasaKonfiguratora(kod)}
                  data-rz="nastavenia-konfiguratora"
                  className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-2 text-[13px] font-semibold text-ink-2 hover:bg-card-2"
                >
                  Nastavenia konfigurátora
                </Link>
              )}
            </div>
            {upravy && data.cennik !== null && data.cennik.pocetPoloziek > 0 && (
              <div className="flex w-full flex-wrap gap-2 @tab:w-auto">
                <label className="relative block w-full min-w-0 @tab:w-64">
                  <span className="sr-only">Hľadať v cenníku</span>
                  <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                  <input
                    type="search"
                    value={dotaz}
                    onChange={(e) => nastavDotaz(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && dotaz !== '') {
                        e.preventDefault()
                        nastavDotaz('')
                      }
                    }}
                    placeholder="Hľadať v cenníku"
                    className="h-11 w-full rounded-2xl bg-card-2 pl-11 pr-3 text-sm"
                  />
                </label>
                {dodavatelia.length > 1 && (
                  <label className="block w-full min-w-0 @tab:w-48">
                    <span className="sr-only">Dodávateľ</span>
                    <select
                      value={dodavatel}
                      onChange={(e) => setDodavatel(e.target.value)}
                      className="h-11 w-full min-w-0 rounded-2xl bg-card-2 px-3 text-sm"
                    >
                      <option value="">Všetci dodávatelia</option>
                      {dodavatelia.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.aktivny ? x.nazov : `${x.nazov} (neaktívny)`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
          {upravy && prazdnyModul && !hladanie && (
            <p className="mt-2 px-1 text-[15px] text-ink-2">
              {bezCennika ? 'Tento konfigurátor zatiaľ nemá cenník – pridajte vlastnú položku.' : 'Vyberte z cenníka, čo patrí do ponuky – suma sa počíta sama.'}
              {bezCennika && data.spravaCennika && (
                <>
                  {' '}
                  <Link href={TRASA_CENNIKA} className="font-semibold text-(--g-ink) underline underline-offset-2">
                    Doplniť cenník
                  </Link>
                </>
              )}
            </p>
          )}

          {pridana && pridana.krok === (aktivny?.sekciaId ?? null) && !hladanie && (
            <p data-rz="zostava-pridana" className="mt-3 rounded-2xl bg-(--g-soft) px-4 py-2.5 text-sm font-medium text-(--g-ink)">
              {pridana.text}
            </p>
          )}
          {zostavyVPase.length > 0 && <PasZostav zostavy={zostavyVPase} prazdny={prazdnyModul} onOtvor={otvorZostavu} />}

          {hladanie ? (
            vysledky.length > 0 ? (
              <div className="mt-4 flex flex-col gap-5">
                {vysledky.map((s) => (
                  <div key={s.krok.id}>
                    <h3 className="px-1 text-[13px] font-semibold text-ink-2">
                      {String(kroky.indexOf(s.krok) + 1).padStart(2, '0')} · {s.krok.nazov}
                    </h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {s.karty.map((k) => (
                        <KartaCennika key={k.polozka.id} karta={k} ciel={ciel(s.krok)} spolocne={spolocne} uroven={4} nahlad={nahladHladania} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-card-2 px-4 py-3 text-sm text-ink-2">V cenníku tohto konfigurátora nič také nie je.</p>
            )
          ) : (
            <>
              {obsah.ine.length + karty.length > 0 ? (
                <ul className="mt-4 flex flex-col gap-2">
                  {obsah.ine.map((x) => (
                    <KartaMimo key={x.polozka.id} polozka={x.polozka} mimoCennika={x.mimoCennika} cennik={x.cennik} spolocne={spolocne} nahlad={nahladKroku} />
                  ))}
                  {aktivny &&
                    karty.map((k) => <KartaCennika key={k.polozka.id} karta={k} ciel={ciel(aktivny)} spolocne={spolocne} nahlad={nahladKroku} />)}
                </ul>
              ) : (
                <p className="mt-4 rounded-2xl bg-card-2 px-4 py-3 text-sm text-ink-2">
                  {!upravy
                    ? 'Nič nevybrané.'
                    : data.cennik === null
                      ? 'Cenník sa nepodarilo načítať – pridajte vlastnú položku.'
                      : 'V tejto sekcii zatiaľ nie je nič z cenníka.'}
                  {upravy && data.spravaCennika && data.cennik !== null && (
                    <>
                      {' '}
                      <Link href={TRASA_CENNIKA} className="font-semibold text-(--g-ink) underline underline-offset-2">
                        Doplniť cenník
                      </Link>
                    </>
                  )}
                </p>
              )}
              {upravy && aktivny && <VlastnaPolozka ciel={ciel(aktivny)} prirazka={modul.prirazka} />}
              {upravy && aktivny === null && <VlastnaPolozka ciel={{ sekciaId: null, nazov: modul.nazov }} prirazka={modul.prirazka} />}
            </>
          )}

          {!hladanie && (dalsi || (upravy && aktivny)) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {upravy && aktivny ? (
                <UlozitAkoZostavu krok={aktivny.nazov} polozkyKroku={polozkySekcie(polozky, aktivny.sekciaId)} polozkyModulu={poradieModulu(polozky, vm.poradiePoloziek)} />
              ) : (
                <span />
              )}
              {dalsi && (
              <button
                type="button"
                onClick={() => vyberKrok({ sekciaId: dalsi.sekciaId, klucCennika: dalsi.klucCennika })}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-(--g-ink) hover:bg-card-2"
              >
                <span className="min-w-0">
                  Ďalej: {String(index + 2).padStart(2, '0')} {dalsi.nazov}
                </span>
                <Icon name="sipkaVpravo" size={16} />
              </button>
              )}
            </div>
          )}
        </section>

        <SuhrnKonfiguratora />
      </div>

      <div className="mt-7 grid gap-4 @lap:grid-cols-3">
        <NotesCard />
        <TermCard />
        <PaymentsTimeline />
      </div>
      <PasSuhrnu />
      {otvorenaZostava && (
        <PanelZostavy key={otvorenaZostava.id} zostava={otvorenaZostava} onZavri={() => nastavZostavu(null)} onPridana={poPridani} />
      )}
    </div>
  )
}

/** Položky modulu v poradí enginu (sekcie, potom poradie) – „Uložiť výber ako zostavu“ z celého konfigurátora. */
function poradieModulu(polozky: readonly Polozka[], poradie: readonly string[]): Polozka[] {
  const podlaId = new Map(polozky.map((p) => [p.id, p]))
  return poradie.flatMap((id) => podlaId.get(id) ?? [])
}
