'use client'

import { useId, useState, type ReactNode } from 'react'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Prepinac } from '@/components/ui/Prepinac'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { Volba } from '@/components/ui/Volba'
import { parseNum, type Cislo } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo } from '@/lib/kalkulacia/format'
import { hodnotyVyskytu, volbyParametra } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, VlastnaDlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import {
  nastavCisloSucasti,
  nastavKusy,
  nastavMnozstvoSucasti,
  nastavNakupPrepisu,
  nastavPrepisCeny,
  nastavVlastneMnozstvo,
  odstranVlastnuPracu,
  prepniDlazdicu,
  prepniSucast,
  zvolParameter,
} from '@/lib/konfigurator/dynamicky/akcie'
import { cenaPohladu, doPolaMnozstva, jednotkaPoctu, textMnozstvaRiadku, type CenaPohladu, type RiadokMaterialuPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { AkoSaRata } from './AkoSaRata'
import { useDynamicky } from './KontextDynamicky'
import { CipPridat } from './ParameterVolby'
import { ODKAZ_POLA, PoleCeny } from './PoleCeny'
import { PoleCisla } from './PoleCisla'
import { NaKus, StavPravidla, VetaDelitela } from './PoleNaKus'
import { VetaHlavneho } from './TeloDoplnku'
import { VlastnaVolba } from './VlastnaVolba'
import { VypocetSlovami } from './VypocetSlovami'

/** Riadok materiálu (predloha `.mr`): prepínač · názov a položka · suma; pod nimi detail (od 768 px odsadený o prepínač). */
const RIADOK = 'grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-2 border-t border-line py-3 first:border-t-0 max-md:grid-cols-[40px_minmax(0,1fr)_auto] max-md:gap-x-1.5'
const DETAIL = 'col-span-2 col-start-2 mt-2 flex min-w-0 flex-col gap-2 max-md:col-span-3 max-md:col-start-1'
const SUMA = 'whitespace-nowrap rounded-md px-1 pt-px text-right text-[15px] num -mr-1'

/**
 * Riadok montáže (vec 03, ukážka `.mr` + `@container`, UKS bod 9): od 640 px šírky zoznamu (1 440 px okna) v jednom
 * riadku – prepínač · názov a položka · „2 × [cena] štítok“ · suma; užší ako riadok materiálu (detail pod názvom,
 * na mobile cez celú šírku). Zoznam riadkov musí mať `@container`.
 */
const RIADOK_MONTAZE =
  "grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-2 border-t border-line py-2.5 [grid-template-areas:'a_h_s'_'._d_d'] first:border-t-0 max-md:grid-cols-[40px_minmax(0,1fr)_auto] max-md:gap-x-1.5 max-md:[grid-template-areas:'a_h_s'_'d_d_d'] @min-[640px]:grid-cols-[44px_minmax(0,1fr)_minmax(0,280px)_96px] @min-[640px]:items-center @min-[640px]:[grid-template-areas:'a_h_d_s']"
const DETAIL_MONTAZE = 'mt-1.5 flex min-w-0 flex-col gap-2 [grid-area:d] @min-[640px]:mt-0'
/**
 * Riadok montáže s poľom „4 m na kus → 100 m ×“ (vec 04): aj v širokom zozname je detail pod názvom cez celú šírku
 * (ukážka `.mr.na`) – pole, výsledok a cena sa do 280 px nezmestia.
 */
const RIADOK_MONTAZE_NA =
  "grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-2 border-t border-line py-2.5 [grid-template-areas:'a_h_s'_'._d_d'] first:border-t-0 max-md:grid-cols-[40px_minmax(0,1fr)_auto] max-md:gap-x-1.5 max-md:[grid-template-areas:'a_h_s'_'d_d_d'] @min-[640px]:grid-cols-[44px_minmax(0,1fr)_96px]"
const DETAIL_MONTAZE_NA = 'mt-1.5 flex min-w-0 flex-col gap-2 [grid-area:d]'
/**
 * Riadok montáže s vetou pod ním (dopočítaný počet „7 ks – 1 na každé [4] zásuvky“, stav upraveného čísla): cena
 * ostáva vpravo ako v bežnom riadku, veta je ďalší riadok cez celú šírku (ukážka `.mr-x`).
 */
const RIADOK_MONTAZE_X =
  "grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-2 border-t border-line py-2.5 [grid-template-areas:'a_h_s'_'._d_d'_'._x_x'] first:border-t-0 max-md:grid-cols-[40px_minmax(0,1fr)_auto] max-md:gap-x-1.5 max-md:[grid-template-areas:'a_h_s'_'d_d_d'_'x_x_x'] @min-[640px]:grid-cols-[44px_minmax(0,1fr)_minmax(0,280px)_96px] @min-[640px]:items-center @min-[640px]:[grid-template-areas:'a_h_d_s'_'._x_x_x']"
const VETA_MONTAZE = 'mt-1.5 flex min-w-0 flex-col items-start gap-1.5 [grid-area:x]'

/** Rozloženie riadku: materiál 02 (detail pod názvom) alebo montáž veci 03 (od 640 px v jednom riadku). */
export type RozlozenieRiadku = 'material' | 'montaz'

/** Hlavička riadku: prepínač (názov z textu), názov a tichá položka cenníka, suma vpravo. */
export function HlavaRiadku({
  id,
  nazov,
  popis,
  zapnuta,
  suma,
  sumaRef,
  upravy,
  onPrepni,
  montaz = false,
}: {
  id: string
  nazov: string
  popis: ReactNode
  zapnuta: boolean
  suma: string
  sumaRef: React.Ref<HTMLSpanElement>
  upravy: boolean
  onPrepni: (z: boolean) => void
  montaz?: boolean
}) {
  return (
    <>
      <span className={cx('-mt-1.5 grid place-items-center self-start max-md:-ml-1', montaz && '[grid-area:a] @min-[640px]:mt-0 @min-[640px]:self-center')}>
        <Prepinac zapnuty={zapnuta} oznacenie={`${id}-n`} popis={zapnuta ? undefined : `${id}-v`} disabled={!upravy} onPrepni={onPrepni} rz="prepinac-riadku" />
      </span>
      <span className={cx('min-w-0 pt-px', montaz && '[grid-area:h] @min-[640px]:pt-0')}>
        <span id={`${id}-n`} className={cx('block text-[14.5px] leading-snug', zapnuta ? 'font-bold text-ink' : 'font-semibold text-ink-2')}>
          {nazov}
        </span>
        {popis && <span className="mt-px block text-[12.5px] text-ink-2">{popis}</span>}
      </span>
      <span ref={sumaRef} className={cx(SUMA, zapnuta ? 'font-extrabold text-ink' : 'font-semibold text-ink-2', montaz && 'self-start [grid-area:s] @min-[640px]:self-center @min-[640px]:pt-0')} data-rz="suma-riadku">
        {suma}
      </span>
    </>
  )
}

/** Počítadlo kusov / pole množstva riadku (zakrývanie, „Ešte sa hodí“, vlastný materiál). */
function Pocitadlo({ q, mj, nazov, minimum, onMnozstvo, rz }: { q: Cislo; mj: string; nazov: string; minimum: number; onMnozstvo: (q: Cislo) => void; rz: string }) {
  const n = cislo(d(q).toDecimalPlaces(0))
  const krok = (smer: 1 | -1, text: string) => {
    const t = parseNum(text) ?? n
    const novy = d(t).plus(smer)
    if (novy.gte(minimum)) onMnozstvo(cislo(novy))
  }
  const tlacidlo = 'grid size-11 place-items-center rounded-xl bg-card text-ink ramik-pola transition-colors duration-150 hover:text-accent disabled:cursor-default disabled:opacity-40 disabled:hover:text-ink'
  return (
    <span className="inline-flex items-center gap-1.5" data-rz={rz}>
      <button type="button" aria-label={`O kus menej – ${nazov}`} disabled={d(n).lte(minimum)} onClick={() => krok(-1, n)} className={tlacidlo} data-rz="kus-menej">
        <Icon name="minus" size={18} />
      </button>
      <PoleCisla
        hodnota={fcislo(n, 0, 3)}
        onPotvrd={(text) => {
          const v = parseNum(text)
          if (v !== null && vRozsahu(v, 'mnozstvo') && d(v).gte(minimum) && !d(v).eq(n)) onMnozstvo(v)
        }}
        onSipka={krok}
        nazov={`Počet – ${nazov}`}
        sirka="w-[44px]"
        stred
        inputMode="numeric"
        rz="pocet-riadku"
      />
      <button type="button" aria-label={`O kus viac – ${nazov}`} onClick={() => krok(1, n)} className={tlacidlo} data-rz="kus-viac">
        <Icon name="plus" size={18} />
      </button>
      <span className="text-[13px] font-semibold text-ink-2">{jednotkaPoctu(n, mj)}</span>
    </span>
  )
}

/** Vlastný variant zákazky, ktorý má riadok zvolený (názov a cenu z „+ vlastné“) – „Uložiť do Správy“ pri jeho cene. */
type VlastnyVariant = { dlazdica: string; parameter: string; volba: string; nazov: string }

/** Zvolený variant riadku (02) alebo voľba, podľa ktorej sa riadi cena riadku (vec 03 – vlastný radiátor), ak je vlastná voľba zákazky (x-…); inak null. */
function vlastnyVariantRiadku(konfig: Parameters<typeof hodnotyVyskytu>[0], dl: Dlazdica, vyskyt: Vyskyt, r: RiadokMaterialuPohladu): VlastnyVariant | null {
  const parameter = r.variant?.parameter.id ?? r.parameterCeny
  if (parameter === undefined) return null
  const h = hodnotyVyskytu(konfig, dl, vyskyt)[parameter]
  return h?.typ === 'volba' && h.vlastna && h.volba ? { dlazdica: dl.id, parameter, volba: h.volba.id, nazov: h.volba.nazov } : null
}

/**
 * Pole ceny za balenie so štítkom pôvodu (zápis prepisu pod kľúčom riadku – variant: kľúč výrobku). „Uložiť do Správy“
 * (iba Admin): pri prepise ceny výrobku z cenníka nová cena; pri vlastnom variante celý variant (názov, balenie, cena)
 * – jeho spotrebu potom upraví Admin v Správe.
 */
function CenaRiadku({ cena, nazov, kluc, vlastny, vRiadku = false }: { cena: CenaPohladu; nazov: string; kluc: string; vlastny: VlastnyVariant | null; vRiadku?: boolean }) {
  const { konfig, zmen, upravy, interne, modul, ulozitDoSpravy, kod, data } = useDynamicky()
  const prepis = konfig.prepisyCien[cena.kluc]
  const ulozenie = !ulozitDoSpravy
    ? null
    : vlastny
      ? ulozitDoSpravy({
          druh: 'volba',
          modul: kod,
          verziaId: data.verziaId,
          dlazdica: vlastny.dlazdica,
          parameter: vlastny.parameter,
          volba: vlastny.volba,
          nazov: vlastny.nazov,
          rozmer: null,
          percento: null,
          vyska: null,
          predajMj: prepis?.predajMj ?? null,
          nakupMj: prepis?.nakupMj ?? null,
        })
      : prepis && cena.zdroj !== 'vlastna'
        ? ulozitDoSpravy({ druh: 'cena', modul: kod, verziaId: data.verziaId, kluc: cena.kluc, predajMj: prepis.predajMj, nakupMj: prepis.nakupMj })
        : null
  return (
    <PoleCeny
      cena={cena}
      nazov={`Cena za ${cena.mj} – ${nazov}`}
      kluc={kluc}
      upravy={upravy}
      interne={interne}
      onCena={(c) => zmen(nastavPrepisCeny(konfig, cena.kluc, c, { snimka: cena.snimka, prirazka: modul.prirazka }))}
      onNakup={(c) => {
        if (cena.predajMj !== null) zmen(nastavNakupPrepisu(konfig, cena.kluc, c, cena.predajMj, { snimka: cena.snimka, prirazka: modul.prirazka }))
      }}
      ulozenie={ulozenie}
      vRiadku={vRiadku}
    />
  )
}

/**
 * Varianty riadku (ukážka `htmlVarianty`): rádiá-čipy s cenou za balenie („Flexibilné 13,90 €“), za odporúčanou voľbou
 * štítok „odporúčané pre veľký formát“ (iba text – zvolený variant sa sám nemení) a „+ vlastné“ (názov, balenie, cena).
 */
function VariantyMaterialu({ dl, vyskyt, r }: { dl: Dlazdica; vyskyt: Vyskyt; r: RiadokMaterialuPohladu & { variant: NonNullable<RiadokMaterialuPohladu['variant']> } }) {
  const { konfig, zmen, upravy, vlastnaForma, nastavVlastnuFormu } = useDynamicky()
  const p = r.variant.parameter
  const hodnoty = hodnotyVyskytu(konfig, dl, vyskyt)
  const h = hodnoty[p.id]
  const zvolena = h?.typ === 'volba' ? h.volba?.id : undefined
  const formaOtvorena = vlastnaForma?.vyskyt === vyskyt.id && vlastnaForma.parameter === p.id
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 border-0 p-0" data-rz={`parameter-${p.id}`}>
      <legend className="sr-only">
        {p.nazov} – {r.nazov}
      </legend>
      {volbyParametra(konfig, dl.id, p).map((v) => {
        const odp = r.variant.odporucane.find((o) => o.volba === v.id)
        return (
          <span key={v.id} className="contents">
            <Volba name={`${vyskyt.id}-${p.id}`} value={v.id} checked={v.id === zvolena} disabled={!upravy} onVyber={() => zmen(zvolParameter(konfig, dl.id, vyskyt.id, p.id, v.id))} doplnok={r.variant.ceny[v.id]} rz={`volba-${v.id}`}>
              {v.nazov}
            </Volba>
            {odp && (
              <Chip tone="accent" data-rz="odporucane">
                <Icon name="ziarovka" size={12} />
                {odp.text}
              </Chip>
            )}
          </span>
        )
      })}
      {upravy && p.vlastna && (
        <CipPridat otvoreny={formaOtvorena} onClick={() => nastavVlastnuFormu(formaOtvorena ? null : { vyskyt: vyskyt.id, parameter: p.id })} rz="pridat-vlastnu-volbu">
          {p.vlastna.text}
        </CipPridat>
      )}
      {formaOtvorena && p.vlastna && (
        <VlastnaVolba
          dl={dl}
          vyskyt={vyskyt}
          parameter={{ ...p, vlastna: p.vlastna }}
          material={{ jednotka: r.ako?.jednotka ?? '', balenie: r.ako?.predvolene.balenie ?? null, mj: r.cena.mj }}
        />
      )}
    </fieldset>
  )
}

/**
 * Riadok materiálu v skupine (docs/KONFIGURATOR-MATERIAL.md §6, ukážka `htmlMr`): prepínač „dodá klient“ (vypnutý =
 * „Neráta sa – dodá klient alebo netreba.“ a koľko by pridal), názov s položkou cenníka, varianty, výpočet slovami,
 * „10 vriec × [cena] [štítok]“ alebo počítadlo (upraviteľný počet, „prepočítať podľa práce“), „Ako sa to ráta“.
 * Riadok „Ešte sa hodí“ má „odobrať“ (späť medzi čipy). Čitateľ vidí všetko na čítanie.
 */
export function RiadokMaterialu({
  dl,
  vyskyt,
  r,
  rozlozenie = 'material',
  nerata = 'Neráta sa – dodá klient alebo netreba.',
}: {
  dl: Dlazdica
  vyskyt: Vyskyt
  r: RiadokMaterialuPohladu
  rozlozenie?: RozlozenieRiadku
  /** veta vypnutého riadku (materiál „… dodá klient alebo netreba“, montáž veci „Neráta sa.“) */
  nerata?: string
}) {
  const { konfig, zmen, upravy, akcia, ulozitDoSpravy, kod, data } = useDynamicky()
  const id = useId()
  const [akoOtvorene, setAkoOtvorene] = useState(false)
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`mr:${vyskyt.id}:${r.id}`, `${r.suma}|${r.zapnuta}`)
  const textVypoctu = r.vypocet?.map((c) => c.text).join('') ?? ''
  const vypocetRef = useZvyraznenie<HTMLElement>(`mv:${vyskyt.id}:${r.id}`, textVypoctu)
  const montaz = rozlozenie === 'montaz'
  // číslo pravidla v zákazke (04): „4 m na kus“ / RCD „2 ks“ (pole namiesto počítadla) a veta deliteľa
  const naKus = r.zapnuta ? (r.naKus ?? null) : null
  const delitel = r.zapnuta ? (r.delitel ?? null) : null
  // pole „na kus“ (kábel veci, RCD) – detail pod názvom cez celú šírku; veta deliteľa a stav čísla – ďalší riadok
  const sirokyDetail = montaz && naKus !== null
  const pravidlo = naKus?.upravene ? { povodne: naKus.textPovodne } : delitel?.upravene ? { povodne: delitel.povodne } : null
  // veta hlavného pri veci (kolo k17 – žľab, tapety) ide tiež pod riadok cez celú šírku
  const hlavne = r.zapnuta ? (r.hlavne ?? null) : null
  const vetaPod = montaz && !sirokyDetail && (delitel !== null || pravidlo !== null || hlavne !== null)
  const ulozeniePravidla =
    pravidlo && ulozitDoSpravy
      ? ulozitDoSpravy({ druh: 'pravidlo', modul: kod, verziaId: data.verziaId, dlazdica: dl.id, sucast: r.id, krat: naKus?.hodnota ?? null, delitel: naKus ? null : (delitel?.delitel ?? null) })
      : null
  const vetaPravidla = (delitel || pravidlo || hlavne) && (
    <>
      {/* pravidlo `hlavne` s rezervou alebo deliteľom pri veci (kolo k17 U6, N5 O-1 / O-6) */}
      {hlavne && <VetaHlavneho dl={dl} vyskyt={vyskyt} sucast={r.id} hlavne={hlavne} kluc={`mh:${vyskyt.id}:${r.id}`} nazov={r.nazov} />}
      {delitel && <VetaDelitela dl={dl} vyskyt={vyskyt} sucast={r.id} nazovRiadku={r.nazov} v={delitel} />}
      {pravidlo && <StavPravidla povodne={pravidlo.povodne} nazov={r.nazov} onPovodne={() => zmen(nastavCisloSucasti(akcia, konfig, dl.id, vyskyt.id, r.id, null))} ulozenie={ulozeniePravidla} />}
    </>
  )
  // riadok čipu „Ešte sa hodí“ s viacerými súčasťami (ventil s montážou) – „odobrať“ vráti medzi čipy všetky
  const nazovOdobratia = r.cip ? (dl.sucasti.find((x) => x.id === r.id)?.cip ?? r.nazov) : r.nazov
  const odobrat = r.navyse && upravy && (
    <button
      type="button"
      className={ODKAZ_POLA}
      onClick={() => zmen((r.cip ?? [r.id]).reduce((k, sid) => prepniSucast(k, dl.id, vyskyt.id, sid, false), konfig), { oznam: `Odobraté: ${nazovOdobratia}` })}
      data-rz="odobrat-riadok"
    >
      odobrať<span className="sr-only"> – {r.nazov}</span>
    </button>
  )
  const vypocet = r.vypocet && (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <VypocetSlovami ref={vypocetRef} casti={r.vypocet} className="-mx-1 rounded-md px-1 text-[13px] leading-normal text-ink-2" />
      {r.rucne && upravy && (
        <button type="button" className={ODKAZ_POLA} onClick={() => zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, r.id, null))} data-rz="prepocitat">
          prepočítať podľa práce<span className="sr-only"> – {r.nazov}</span>
        </button>
      )}
    </span>
  )
  return (
    <div className={sirokyDetail ? RIADOK_MONTAZE_NA : vetaPod ? RIADOK_MONTAZE_X : montaz ? RIADOK_MONTAZE : RIADOK} data-rz="riadok-materialu" data-sucast={r.id} data-zapnuta={r.zapnuta || undefined}>
      <HlavaRiadku
        id={id}
        nazov={r.nazov}
        popis={
          r.naTrase ? (
            <>
              {r.polozka}
              {/* násobok číselným parametrom (kolo k17 U6): „2 ks × 5 m (dĺžka trasy)“ */}
              <span className="mt-px block num" data-rz="veta-na-trase">
                {r.naTrase}
              </span>
            </>
          ) : (
            r.polozka
          )
        }
        zapnuta={r.zapnuta}
        suma={r.suma}
        sumaRef={sumaRef}
        upravy={upravy}
        onPrepni={(z) => zmen(prepniSucast(konfig, dl.id, vyskyt.id, r.id, z))}
        montaz={montaz}
      />
      <div className={cx(sirokyDetail ? DETAIL_MONTAZE_NA : montaz ? DETAIL_MONTAZE : DETAIL, !r.zapnuta && 'mt-0.5')}>
        {!r.zapnuta ? (
          <p id={`${id}-v`} className="text-[13px] text-ink-2" data-rz="riadok-nerata">
            {nerata}
          </p>
        ) : (
          <>
            {r.variant && <VariantyMaterialu dl={dl} vyskyt={vyskyt} r={{ ...r, variant: r.variant }} />}
            {!r.upravitelna && vypocet}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink-2 num" data-rz="cena-riadku">
              {naKus ? (
                <NaKus dl={dl} vyskyt={vyskyt} sucast={r.id} nazovRiadku={r.nazov} n={naKus} />
              ) : r.upravitelna && upravy && !delitel && !r.hlavne && (r.naTrase !== undefined || !d(r.mnozstvo).isInteger()) ? (
                // desatinné množstvo (kolo k17 – „Horné skrinky 3,4 bm“ z dĺžky linky): pole s číslom, nie počítadlo kusov
                <>
                  <PoleCisla
                    hodnota={doPolaMnozstva(r.mnozstvo)}
                    onPotvrd={(t) => {
                      const q = parseNum(t)
                      if (q !== null && vRozsahu(q, 'mnozstvo') && !d(q).eq(d(r.mnozstvo))) zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, r.id, q))
                    }}
                    jednotka={r.mj}
                    nazov={`Množstvo (${r.mj}) – ${r.nazov}`}
                    sirka="w-[64px]"
                    kluc={`mnozstvo:${vyskyt.id}:${r.id}`}
                    upravene={r.rucne}
                    rz="mnozstvo-riadku-pole"
                  />
                  {r.rucne && (
                    <button type="button" className={ODKAZ_POLA} onClick={() => zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, r.id, null))} data-rz="prepocitat">
                      prepočítať<span className="sr-only"> – {r.nazov}</span>
                    </button>
                  )}
                  <span aria-hidden="true">×</span>
                </>
              ) : r.upravitelna && upravy && !delitel && !r.hlavne ? (
                <>
                  <Pocitadlo q={r.mnozstvo} mj={r.cena.mj} nazov={r.nazov} minimum={0} onMnozstvo={(q) => zmen(nastavMnozstvoSucasti(konfig, dl.id, vyskyt.id, r.id, q))} rz="pocitadlo-riadku" />
                  <span aria-hidden="true">×</span>
                </>
              ) : r.bezVolby ? null : (
                <span className={montaz ? 'whitespace-nowrap' : undefined} data-rz="mnozstvo-riadku">
                  {/* montáž: „2 ×“ – jednotka je pri cene („€ / ks“) */}
                  {montaz ? fcislo(r.mnozstvo, 0, 2) : r.mnozstvoText} <span aria-hidden="true">×</span>
                </span>
              )}
              {r.bezVolby ? (
                // cenu nesie voľba, ktorá ešte nie je zvolená (N5 O-5) – pole ceny by zapísalo cenu súčasti, nie výrobku
                <span className="text-[13px] font-semibold text-warn-ink" data-rz="veta-bez-volby">
                  {r.bezVolby}
                </span>
              ) : (
                <CenaRiadku cena={r.cena} nazov={r.nazov} kluc={`cena:${vyskyt.id}:${r.id}`} vlastny={upravy ? vlastnyVariantRiadku(konfig, dl, vyskyt, r) : null} vRiadku={montaz} />
              )}
              {r.ako && (
                <button
                  type="button"
                  aria-expanded={akoOtvorene}
                  aria-controls={akoOtvorene ? `${id}-ako` : undefined}
                  onClick={() => setAkoOtvorene((o) => !o)}
                  className={cx(ODKAZ_POLA, 'ml-auto max-md:ml-0')}
                  data-rz="ako-prepni"
                >
                  Ako sa to ráta
                  <span className="sr-only"> – {r.nazov}</span>
                  <Icon name="dole" size={14} className={cx('ml-1 transition-transform duration-200', akoOtvorene && 'rotate-180')} />
                </button>
              )}
              {odobrat}
            </div>
            {r.upravitelna && vypocet}
            {!vetaPod && vetaPravidla}
            {akoOtvorene && r.ako && <AkoSaRata id={`${id}-ako`} dl={dl} vyskyt={vyskyt} sucast={r.id} nazov={r.nazov} ako={r.ako} />}
          </>
        )}
      </div>
      {vetaPod && <div className={VETA_MONTAZE}>{vetaPravidla}</div>}
    </div>
  )
}

/**
 * Vlastný materiál v skupine („+ Vlastný materiál“ – vlastná dlaždica so `skupina`): prepínač, názov, „vlastný
 * materiál“, suma; počítadlo kusov alebo zadané množstvo, cena za jednotku a „odobrať“ (dlaždica zanikne – Vrátiť).
 */
export function RiadokVlastnehoMaterialu({
  v,
  vysledok,
  rozlozenie = 'material',
  popis = 'vlastný materiál',
  nerata = 'Neráta sa – dodá klient alebo netreba.',
}: {
  v: VlastnaDlazdica
  vysledok: VysledokVyskytu | undefined
  rozlozenie?: RozlozenieRiadku
  /** tichý text pod názvom („vlastný materiál“, „vlastná položka“) */
  popis?: string
  nerata?: string
}) {
  const { z, konfig, zmen, upravy, akcia, suhrny, ulozitDoSpravy, kod, data } = useDynamicky()
  const id = useId()
  const stav = konfig.dlazdice[v.id]
  const zapnuta = stav?.zapnuta === true
  const vyskyt = stav?.vyskyty[0]
  const suma = vysledok ? (suhrny.vyskyty[vysledok.vyskyt]?.zaokruhlene ?? '0') : null
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`vm:${v.id}`, `${suma ?? ''}|${zapnuta}`)
  const cena = vysledok ? cenaPohladu(z, vysledok.cena, vysledok.mj) : null
  const montaz = rozlozenie === 'montaz'
  const odobrat = upravy && (
    <button type="button" className={ODKAZ_POLA} onClick={() => zmen(odstranVlastnuPracu(konfig, v.id), { oznam: `Odobraté: ${v.nazov}` })} data-rz="odobrat-vlastny">
      odobrať{zapnuta ? '' : ' zo zoznamu'}
      <span className="sr-only"> – {v.nazov}</span>
    </button>
  )
  // vlastná položka veci (Admin): „Uložiť do Správy“ – server z nej spraví riadok veci s čipom „Ešte sa hodí“
  const ulozenie =
    upravy && v.vyskyt !== undefined && ulozitDoSpravy
      ? ulozitDoSpravy({
          druh: 'dlazdica',
          modul: kod,
          verziaId: data.verziaId,
          vlastnaDlazdica: v.id,
          krok: v.krok,
          nazov: v.nazov,
          mj: v.mj,
          zdroj: v.mnozstvo,
          katalog: v.katalog,
          predajMj: konfig.prepisyCien[v.id]?.predajMj ?? null,
          nakupMj: konfig.prepisyCien[v.id]?.nakupMj ?? null,
        })
      : null
  return (
    <div className={montaz ? RIADOK_MONTAZE : RIADOK} data-rz="riadok-materialu" data-vlastny={v.id} data-zapnuta={zapnuta || undefined}>
      <HlavaRiadku
        id={id}
        nazov={v.nazov}
        popis={popis}
        zapnuta={zapnuta}
        suma={suma === null ? '' : eur(suma)}
        sumaRef={sumaRef}
        upravy={upravy}
        onPrepni={() => zmen(prepniDlazdicu(akcia, konfig, v.id).konfig)}
        montaz={montaz}
      />
      <div className={cx(montaz ? DETAIL_MONTAZE : DETAIL, !zapnuta && 'mt-0.5')}>
        {!zapnuta || !vysledok || !vyskyt || !cena ? (
          <p id={`${id}-v`} className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2">
            {nerata} {odobrat}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink-2 num">
            {v.mnozstvo === 'kusyVeci' ? (
              // vlastná položka veci: × počet kusov výskytu (mení sa s „Kde a koľko“)
              <span className="whitespace-nowrap" data-rz="mnozstvo-riadku">
                {fcislo(vysledok.mnozstvo, 0, 2)} <span aria-hidden="true">×</span>
              </span>
            ) : !upravy ? (
              <span>
                {textMnozstvaRiadku(vysledok.mnozstvo, vysledok.mj)} <span aria-hidden="true">×</span>
              </span>
            ) : v.mnozstvo === 'kusy' ? (
              <>
                <Pocitadlo q={vysledok.mnozstvo} mj={vysledok.mj} nazov={v.nazov} minimum={1} onMnozstvo={(q) => zmen(nastavKusy(konfig, v.id, vyskyt.id, q))} rz="pocitadlo-riadku" />
                <span aria-hidden="true">×</span>
              </>
            ) : (
              <>
                <PoleCisla
                  hodnota={doPolaMnozstva(vyskyt.vlastne ?? vysledok.mnozstvo)}
                  onPotvrd={(t) => {
                    const q = parseNum(t)
                    if (q !== null && vRozsahu(q, 'mnozstvo')) zmen(nastavVlastneMnozstvo(konfig, v.id, vyskyt.id, q))
                  }}
                  jednotka={vysledok.mj}
                  nazov={`Množstvo – ${v.nazov}`}
                  sirka="w-[64px]"
                  rz="mnozstvo-riadku"
                />
                <span aria-hidden="true">×</span>
              </>
            )}
            <CenaRiadku cena={cena} nazov={v.nazov} kluc={`cena:${vyskyt.id}`} vlastny={null} vRiadku={montaz} />
            {odobrat}
            {ulozenie}
          </div>
        )}
      </div>
    </div>
  )
}
