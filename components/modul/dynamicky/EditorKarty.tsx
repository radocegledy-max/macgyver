'use client'

import { useId, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { cx } from '@/components/ui/cx'
import { Icon, ikonaDlazdice } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { Volba } from '@/components/ui/Volba'
import { adresaObrazka } from '@/lib/cennik/obrazok'
import { parseNum } from '@/lib/kalkulacia'
import { fcislo } from '@/lib/kalkulacia/format'
import { hodnotyVyskytu, jeKartaVeci, jeViditelny, parameterKariet } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, ParameterRezervy, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavNakupPrepisu, nastavPrepisCeny, odoberVyskyt, prepniHlavnyRiadok, zvolParameter, zvolRezervu } from '@/lib/konfigurator/dynamicky/akcie'
import { blokKarty, hlavnyRiadok, sucastiPohladu, textMnozstva, type BlokPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { KamPojde } from './KamPojde'
import { KdeAKolko } from './KdeAKolko'
import { NaKtorePlochy } from './NaKtorePlochy'
import { SucastiVyskytu } from './SucastiVyskytu'
import { useDynamicky } from './KontextDynamicky'
import { ParameterVolby, RiadokEditora } from './ParameterVolby'
import { PoleCeny } from './PoleCeny'
import { PoleCisla } from './PoleCisla'
import { PoznamkyVyskytu } from './PoznamkyVyskytu'
import { HlavaRiadku } from './RiadokMaterialu'
import { VypocetSlovami } from './VypocetSlovami'

/** Selektor bloku výskytu karty (skoky, agent – `data-vyskyt`, rovnaký ako výskyt dlaždice 01 – 04). */
export const selBloku = (vyskyt: string) => `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(vyskyt)}"]`

/** Id bloku výskytu (`aria-controls` karty). */
export const idBloku = (vyskyt: string) => `blok-${vyskyt}`

/** Selektor karty voľby (agent, focus po Vrátiť). */
export const selKarty = (dlazdica: string, volba: string) => `[data-rz="karta"][data-dlazdica="${CSS.escape(dlazdica)}"][data-volba="${CSS.escape(volba)}"]`

/**
 * Vzorka karty a bloku: obrázok položky cenníka vpísaný na bielej ploche (ako náhľad Cenníka), inak pokojná neutrálna
 * plôška s ikonou dlaždice (UKS 9 – žiadne vymyslené drevo); vlastná voľba akcentovou plochou. Tenký rámik tokenom.
 */
export function Vzorka({ obrazok, vlastna, ikona, className, velkostIkony = 24 }: { obrazok: string | null; vlastna: boolean; ikona: string; className?: string; velkostIkony?: number }) {
  if (obrazok)
    return (
      <span className={cx('relative block shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-line', className)} data-rz="vzorka">
        {/* obrázok cenníka zo servera aplikácie (trasa /api/cennik/obrazok) – next/image by ho len znova zmenšoval;
            absolútne vpísaný, aby výšku plôšky dávala karta, nie obrázok (vysoký obrázok by kartu natiahol) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={adresaObrazka(obrazok)} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full object-contain" />
      </span>
    )
  return (
    <span aria-hidden="true" className={cx('grid shrink-0 place-items-center rounded-lg ring-1 ring-line', vlastna ? 'bg-accent-soft text-accent-ink' : 'bg-card-2 text-ink-2', className)} data-rz="vzorka">
      <Icon name={ikonaDlazdice(ikona)} size={velkostIkony} />
    </span>
  )
}

/**
 * Blok pridanej voľby karty (docs/KONFIGURATOR-PODLAHA.md §5 `EditorKarty`, ukážka `htmlBlok`): jeden otvorený naraz
 * (stav `otvoreny` ako výskyt 01 – 04 – klik na kartu aj agent), ostatné zbalené do riadku „Vinyl SPC, klik · Kuchyňa,
 * Chodba · 17,35 m² · 499,68 €“; hlavička je tlačidlo `aria-expanded`, ✕ odoberie voľbu (oznam s Vrátiť). Telo: „Kam
 * pôjde“ s „Naraz:“, rezerva na prerez, „Z čoho sa to skladá“ (hlavný riadok s prepínačom) a tiché vety. Čitateľ vidí
 * iba zbalený riadok.
 */
export function BlokKarty({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, otvoreny, otvor, upravy, suhrny, konfig, zmen, data, nastavVlastnuFormu } = useDynamicky()
  const id = useId()
  const otv = upravy && otvoreny === vyskyt.id
  const b = blokKarty(z, dl, vyskyt, vysledok, suhrny.vyskyty[vyskyt.id], data.konfigurator.polozkyDefinicie)
  const ref = useZvyraznenie<HTMLSpanElement>(`bk:${vyskyt.id}`, `${b.mnozstvo ?? ''}|${b.suma}`)
  const hlavicka = (
    <>
      <Vzorka obrazok={b.obrazok} vlastna={b.vlastna} ikona={dl.ikona} className={otv ? 'size-11' : 'size-[34px]'} velkostIkony={otv ? 22 : 18} />
      {otv ? (
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[17px] font-extrabold leading-tight tracking-[-0.01em]" data-rz="nazov-bloku">
            {b.nazov}
          </span>
          <span ref={ref} className="-mx-1 mt-0.5 w-fit rounded-md px-1 text-[13px] text-ink-2 num" data-rz="meta-bloku">
            {b.meta}
          </span>
        </span>
      ) : (
        // od 768 px jeden riadok (názov · miestnosti, m², suma), na mobile názov cez celú šírku a pod ním m² a suma
        <span className="flex min-w-0 flex-1 items-center gap-x-3 max-md:flex-col max-md:items-start max-md:gap-y-0.5">
          <span className="min-w-0 flex-1 truncate font-bold max-md:w-full max-md:whitespace-normal" data-rz="nazov-bloku">
            {b.nazov}
            {b.kde && <span className="font-semibold text-ink-2"> · {b.kde}</span>}
          </span>
          <span className="flex shrink-0 items-baseline gap-x-3">
            <span className="whitespace-nowrap text-[13px] font-bold text-ink-2 num" data-rz="mnozstvo-vyskytu">
              {b.mnozstvo ?? b.bezMnozstva}
            </span>
            <span ref={ref} className="-mx-1 min-w-[84px] whitespace-nowrap rounded-md px-1 text-right font-extrabold num max-md:min-w-0" data-rz="suma-vyskytu">
              {b.suma}
            </span>
          </span>
        </span>
      )}
    </>
  )
  return (
    <div id={idBloku(vyskyt.id)} data-rz="vyskyt" data-vyskyt={vyskyt.id} data-dlazdica={dl.id} data-volba={b.volba ?? undefined} data-otvoreny={otv || undefined} className={cx('min-w-0 scroll-mt-4 rounded-card bg-card transition-shadow duration-150', otv ? 'ramik-vybrany' : 'ramik')}>
      <div className="flex items-center gap-1 pr-2.5 max-md:pr-1.5">
        {upravy ? (
          <button
            type="button"
            aria-expanded={otv}
            aria-controls={otv ? `${id}-telo` : undefined}
            onClick={() => {
              flushSync(() => {
                otvor(otv ? null : vyskyt.id)
                nastavVlastnuFormu(null)
              })
            }}
            data-rz="riadok-vyskytu"
            className={cx(
              'flex min-w-0 flex-1 items-center gap-x-3 rounded-[11px] text-left transition-colors duration-150',
              otv ? 'min-h-[76px] py-3.5 pl-3.5 pr-2.5' : 'min-h-[58px] py-2 pl-3 pr-2.5 hover:bg-pas',
            )}
          >
            {hlavicka}
            <Icon name="dole" size={16} className={cx('shrink-0 text-ink-2 transition-transform duration-200', otv && 'rotate-180')} />
          </button>
        ) : (
          <div className="flex min-h-[58px] min-w-0 flex-1 items-center gap-x-3 py-2 pl-3 pr-2.5" data-rz="riadok-vyskytu">
            {hlavicka}
          </div>
        )}
        {upravy && (
          <button
            type="button"
            aria-label={`Odobrať: ${b.nazov}`}
            title="Odobrať"
            onClick={() => {
              const fokus = b.volba ? selKarty(dl.id, b.volba) : '[data-rz="nadpis-kroku"]'
              zmen(odoberVyskyt(konfig, dl.id, vyskyt.id), { oznam: `Odobraté: ${b.nazov}`, fokus })
              if (otv) otvor(null)
              // blok zmizol – focus na jeho kartu
              requestAnimationFrame(() => document.querySelector<HTMLElement>(fokus)?.focus({ preventScroll: true }))
            }}
            data-rz="odobrat-vyskyt"
            className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            <span className="grid size-9 place-items-center rounded-[9px] bg-card ramik-pola">
              <Icon name="zavriet" size={14} />
            </span>
          </button>
        )}
      </div>
      {otv && (
        <div id={`${id}-telo`} className="mx-3.5 flex flex-col gap-3.5 border-t border-line pb-4 pt-3.5 max-md:mx-3" data-rz="editor-vyskytu">
          <EditorKarty dl={dl} vyskyt={vyskyt} vysledok={vysledok} b={b} />
        </div>
      )}
    </div>
  )
}

/**
 * Telo bloku (§5): „Kam pôjde“ a „Naraz:“; s miestnosťou ďalšie parametre dlaždice, rezerva na prerez (rádiá s „vlastná“
 * a poľom %) a „Z čoho sa to skladá“ s hlavným riadkom; tiché vety podľa voľby (`poznamky`). Čísla z jadra.
 */
function EditorKarty({ dl, vyskyt, vysledok, b }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu; b: BlokPohladu }) {
  const { z, konfig } = useDynamicky()
  const id = useId()
  const hodnoty = hodnotyVyskytu(konfig, dl, vyskyt)
  const karty = parameterKariet(dl)
  const viditelne = dl.parametre.filter((p) => jeViditelny(p, hodnoty) && p.id !== karty?.id)
  const rezerva = viditelne.find((p): p is ParameterRezervy => p.typ === 'rezerva') ?? null
  const ostatne = viditelne.filter((p) => p !== rezerva)
  // karta veci (kolo k17 U10): kusy po miestnostiach a súčasti s prepínačom pod hlavným riadkom
  const vec = jeKartaVeci(dl)
  const sucasti = vec ? sucastiPohladu(z, vysledok.sucasti) : []
  return (
    <>
      {vec ? (
        <KdeAKolko dl={dl} vyskyt={vyskyt} />
      ) : dl.mnozstvo.druh === 'plochyPrace' ? (
        <NaKtorePlochy dl={dl} vyskyt={vyskyt} vysledok={vysledok} nazovVolby={b.nazov} />
      ) : (
        <KamPojde dl={dl} vyskyt={vyskyt} nazovVolby={b.nazov} />
      )}
      {b.maMiestnost && (
        <>
          {ostatne.map((p) => (
            <ParameterVolby key={p.id} dl={dl} vyskyt={vyskyt} hodnoty={hodnoty} parameter={p} farba={null} />
          ))}
          {rezerva && <RezervaVyskytu dl={dl} vyskyt={vyskyt} p={rezerva} />}
          <section aria-labelledby={`${id}-sk`} className="flex flex-col" data-rz="z-coho-sa-sklada">
            <h3 id={`${id}-sk`} className="flex items-center gap-2.5 stitok-stlpca text-ink-2 after:h-px after:flex-1 after:bg-line after:content-['']">
              Z čoho sa to skladá
            </h3>
            <div className="@container pt-1">
              <HlavnyRiadokKarty dl={dl} vyskyt={vyskyt} vysledok={vysledok} />
              {sucasti.length > 0 && <SucastiVyskytu dl={dl} vyskyt={vyskyt} sucasti={sucasti} />}
            </div>
          </section>
        </>
      )}
      <PoznamkyVyskytu dl={dl} vyskyt={vyskyt} />
    </>
  )
}

/**
 * Rezerva výskytu (§5): rádiá volieb rezervy ako čipy („**5 %** · rovné kladenie“) a „vlastná“ s poľom % (`zvolRezervu`
 * – kanonické číslo; písanie nestratí focus, jedno písanie = jedno Vrátiť). Klik na „vlastná“ začne aktuálnym percentom
 * a dá focus do poľa.
 */
function RezervaVyskytu({ dl, vyskyt, p }: { dl: Dlazdica; vyskyt: Vyskyt; p: ParameterRezervy }) {
  const { konfig, zmen, upravy } = useDynamicky()
  const h = hodnotyVyskytu(konfig, dl, vyskyt)[p.id]
  const zvolena = h?.typ === 'volba' ? h.volba : null
  const vlastna = !!p.vlastna && zvolena !== null && !p.volby.some((v) => v.id === zvolena.id)
  const percento = (zvolena as { percento?: string } | null)?.percento ?? '0'
  const kluc = `rezerva:${vyskyt.id}`
  const nazov = `${vyskyt.id}-${p.id}`
  return (
    <RiadokEditora popis={p.nazov} skupina rz="rezerva">
      {p.volby.map((v) => {
        // „5 % · rovné kladenie“ – krátky text tučne, zvyšok názvu ako tichý doplnok
        const kratko = v.kratko && v.nazov.startsWith(v.kratko) ? v.kratko : null
        return (
          <Volba
            key={v.id}
            name={nazov}
            value={v.id}
            checked={!vlastna && zvolena?.id === v.id}
            disabled={!upravy}
            onVyber={() => zmen(zvolParameter(konfig, dl.id, vyskyt.id, p.id, v.id))}
            doplnok={kratko ? v.nazov.slice(kratko.length).trim() : undefined}
            rz={`volba-${v.id}`}
          >
            {kratko ?? v.nazov}
          </Volba>
        )
      })}
      {p.vlastna && (
        <Volba
          name={nazov}
          value="vlastna"
          checked={vlastna}
          disabled={!upravy}
          onVyber={() => {
            flushSync(() => zmen(zvolRezervu(konfig, dl.id, vyskyt.id, p.id, percento)))
            document.querySelector<HTMLInputElement>(`[data-k="${CSS.escape(kluc)}"]`)?.focus()
          }}
          rz="volba-vlastna"
        >
          {p.vlastna.text}
        </Volba>
      )}
      {vlastna && (
        <PoleCisla
          hodnota={fcislo(percento, 0, 2)}
          onPotvrd={(t) => {
            const c = parseNum(t)
            if (c !== null) zmen(zvolRezervu(konfig, dl.id, vyskyt.id, p.id, c))
          }}
          jednotka="%"
          nazov={`Vlastná rezerva v percentách – ${p.nazov}`}
          sirka="w-[44px]"
          stred
          upravene
          kluc={kluc}
          disabled={!upravy}
          rz="pole-rezervy"
        />
      )}
    </RiadokEditora>
  )
}

/** Riadok hlavného riadku (ukážka `.mr`): prepínač · názov a položka · suma; pod nimi veta a pole ceny, pod tým veta vypnutého. */
const RIADOK_HLAVNY =
  "grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-2 py-2.5 [grid-template-areas:'a_h_s'_'._d_d'_'._x_x'] max-md:grid-cols-[40px_minmax(0,1fr)_auto] max-md:gap-x-1.5 max-md:[grid-template-areas:'a_h_s'_'d_d_d'_'x_x_x']"

/**
 * Hlavný riadok výskytu (§5, `RiadokMaterialu` rozloženie montáž): prepínač „ráta sa“ (`prepniHlavnyRiadok` – vypnutý =
 * „neráta sa“, podložka a lišty sa rátajú ďalej, suma „+ 1 053,92 €“), názov a položka cenníka, „46,24 m² + 5 % =
 * **48,55 m²** ×“ a pole ceny so štítkom („pôvodná“, „Uložiť do Správy“ – cena, pri vlastnej voľbe celá voľba).
 */
function HlavnyRiadokKarty({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, zmen, upravy, interne, modul, suhrny, ulozitDoSpravy, kod, data } = useDynamicky()
  const id = useId()
  const polozky = data.konfigurator.polozkyDefinicie
  const suma = suhrny.vyskyty[vyskyt.id]
  const h = useMemo(() => hlavnyRiadok(z, dl, vyskyt, vysledok, suma, polozky), [z, dl, vyskyt, vysledok, suma, polozky])
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`hr:${vyskyt.id}`, `${h.suma}|${h.zapnuty}`)
  const vetaRef = useZvyraznenie<HTMLElement>(`hv:${vyskyt.id}`, vysledok.mnozstvo)
  const cena = h.cena
  const prepis = konfig.prepisyCien[cena.kluc]
  const karty = parameterKariet(dl)
  const hodnota = karty ? hodnotyVyskytu(konfig, dl, vyskyt)[karty.id] : undefined
  const vlastna = hodnota?.typ === 'volba' && hodnota.vlastna && hodnota.volba ? hodnota.volba : null
  const ulozenie = !ulozitDoSpravy
    ? null
    : vlastna && karty
      ? ulozitDoSpravy({
          druh: 'volba',
          modul: kod,
          verziaId: data.verziaId,
          dlazdica: dl.id,
          parameter: karty.id,
          volba: vlastna.id,
          nazov: vlastna.nazov,
          rozmer: null,
          percento: null,
          vyska: null,
          predajMj: prepis?.predajMj ?? null,
          nakupMj: prepis?.nakupMj ?? null,
        })
      : prepis
        ? ulozitDoSpravy({ druh: 'cena', modul: kod, verziaId: data.verziaId, kluc: cena.kluc, predajMj: prepis.predajMj, nakupMj: prepis.nakupMj })
        : null
  return (
    <div className={RIADOK_HLAVNY} data-rz="riadok-materialu" data-sucast="hl" data-zapnuta={h.zapnuty || undefined}>
      <HlavaRiadku
        id={id}
        nazov={h.nazov}
        popis={h.polozka}
        zapnuta={h.zapnuty}
        suma={h.suma}
        sumaRef={sumaRef}
        upravy={upravy}
        onPrepni={() => zmen(prepniHlavnyRiadok(konfig, dl.id, vyskyt.id))}
        montaz
      />
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink-2 num [grid-area:d]" data-rz="cena-riadku">
        {h.veta && (
          <span className="whitespace-nowrap max-md:whitespace-normal">
            <VypocetSlovami ref={vetaRef} casti={h.veta} rz="veta-rezervy" className="-mx-1 rounded-md px-1" /> <span aria-hidden="true">×</span>
          </span>
        )}
        {/* karta veci a plochy bez rezervy (kolo k17): „7 ks ×“ – množstvo pred cenou */}
        {!h.veta && (jeKartaVeci(dl) || dl.mnozstvo.druh === 'plochyPrace') && (
          <span ref={vetaRef} className="-mx-1 whitespace-nowrap rounded-md px-1" data-rz="mnozstvo-hlavneho">
            {textMnozstva(vysledok.mnozstvo, vysledok.mj)} <span aria-hidden="true">×</span>
          </span>
        )}
        <PoleCeny
          cena={cena}
          nazov={`Cena za ${cena.mj} – ${h.nazov}`}
          kluc={`cena:${vyskyt.id}`}
          upravy={upravy}
          interne={interne}
          onCena={(c) => zmen(nastavPrepisCeny(konfig, cena.kluc, c, { snimka: cena.snimka, prirazka: modul.prirazka }))}
          onNakup={(c) => {
            if (cena.predajMj !== null) zmen(nastavNakupPrepisu(konfig, cena.kluc, c, cena.predajMj, { snimka: cena.snimka, prirazka: modul.prirazka }))
          }}
          ulozenie={ulozenie}
          vRiadku
        />
      </div>
      {h.nerata && (
        <p id={`${id}-v`} className="mt-1.5 text-[13px] text-ink-2 [grid-area:x]" data-rz="riadok-nerata">
          {h.nerata}
        </p>
      )}
    </div>
  )
}
