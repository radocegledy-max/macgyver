'use client'

import { memo, useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { cx } from '@/components/ui/cx'
import { eur, plural } from '@/lib/kalkulacia'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator'
import { odoberRiadok } from '@/lib/konfigurator/dynamicky/akcie'
import { malym, metaRozpoctu, textBezCeny, textBezMnozstva, textPrazdnehoRozpoctu, zoznamRozpoctu, type RiadokRozpoctu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useVysledok } from '@/lib/store/react'
import { Icon } from '@/components/ui/Icon'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'
import { odobratVsetky, PovodnePolozky, RIADOK_ROZPOCTU, X_ROZPOCTU } from './PovodnePolozky'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'

export type RozpocetNazivoProps = {
  /** v dialógu (okno < 1 280 px): bez vlastného nadpisu (má ho dialóg), ✕ vždy viditeľné */
  vDialogu?: boolean
  /** skok „bez ceny – doplňte“ (zavrie dialóg, otvorí krok a výskyt, focus do ceny) */
  onDoplnCeny: () => void
  /** skok „bez množstva – doplňte“ (zavrie dialóg, prvá položka bez množstva – kolo k19 B3) */
  onDoplnMnozstvo: () => void
  /** pôvodná položka do tabuľkového pohľadu (riadok, focus do ceny) */
  onPovodnaVTabulke: (id: string) => void
}

/**
 * Rozpočet naživo (docs/KONFIGURATOR-DYNAMICKY.md §6.3, predloha `.rozpocet`): suma modulu bez DPH, počet položiek,
 * DPH a s DPH (engine; firma zákazky, ktorá nie je platiteľ DPH – kolo k10: iba suma a počet položiek, bez „bez DPH“),
 * so zapnutými internými údajmi náklad a zisk; upozornenie „2 položky bez ceny – doplňte ich“
 * (skok do poľa ceny) a „36 položiek bez množstva – doplňte ho“ (skok na prvú – kolo k19 B3); skupina „Pôvodné položky
 * (N) · suma“; riadky po krokoch so sumou kroku a ✕ (hlavný riadok
 * odoberie výskyt, súčasť ju vypne – oznam s Vrátiť). Prázdny: „Zatiaľ nič. Kliknite na prácu a hneď uvidíte cenu.“
 */
export function RozpocetNazivo({ vDialogu = false, onDoplnCeny, onDoplnMnozstvo, onPovodnaVTabulke }: RozpocetNazivoProps) {
  const { kod, definicia, gen, modul, vm, konfig, zmen, vykonajSOznamom, upravy, interne, material } = useDynamicky()
  const { prejdi } = useKonfigurator()
  const id = useId()
  const sadzba = useVysledok((v) => v.sadzbaDph)
  const platitelDph = useVysledok((v) => v.platitelDph)
  // zlučovanie riadkov (04): po sekciách modulu s „odkiaľ“; 01 – 03 po krokoch ako doteraz. Riadky sa skladajú
  // z odložených vstupov (kolo k15, výkon mriežky): písanie do bunky prekreslí obrazovku a sumu hneď, zoznam riadkov
  // v ďalšom, prerušiteľnom vykreslení (✕ ďalej pracuje s aktuálnymi voľbami)
  const vstupZoznamu = useDeferredValue(useMemo(() => ({ gen, polozky: modul.polozky, sekcie: modul.sekcie, konfig, vm }), [gen, modul.polozky, modul.sekcie, konfig, vm]))
  const zoznam = useMemo(
    () => zoznamRozpoctu(definicia, vstupZoznamu.gen, vstupZoznamu.polozky, vstupZoznamu.vm, { sekcie: vstupZoznamu.sekcie, konfig: vstupZoznamu.konfig }),
    [definicia, vstupZoznamu],
  )
  const meta = metaRozpoctu(vm, sadzba)
  const sumaRef = useZvyraznenie<HTMLSpanElement>('modul', vm.predaj.zaokruhlene)
  // riadky, ktoré pribudnú po prvom vykreslení zoznamu, sa zvýraznia aj pri pripojení (efekt riadku sa číta skôr)
  const pripojeny = useRef(false)
  useEffect(() => {
    pripojeny.current = true
  }, [])
  const jeNovy = useMemo(() => () => pripojeny.current, [])
  const prazdny = zoznam.kroky.length === 0 && zoznam.povodne === null

  const odober = (r: RiadokRozpoctu) => {
    if (r.konfigKluc === null) return
    // zlúčený riadok (04): ✕ vypne všetky jeho časti jednou zmenou – oznam povie, pri čom („– zásuvky, vypínače a internet“);
    // časti z aktuálneho generovania (riadok sa nemusel prekresliť – `RiadokNazivo` je memo)
    const zlozenie = r.zlozenie ? (gen.riadky.find((x) => x.konfigKluc === r.konfigKluc)?.zlozenie ?? r.zlozenie) : undefined
    // s definíciou: ✕ riadku hlavnej súčasti (05 – podložka, lišty) odoberie celú dlaždicu, nie iba súčasť
    const o = odoberRiadok(konfig, r.konfigKluc, zlozenie, definicia)
    if (o.casti) {
      zmen(o.konfig, { oznam: oznamOdobratia(definicia, r.predmet, o.casti.map((c) => c.dlazdica)) })
      return
    }
    const dl = o.dlazdica ? najdiDlazdicu(definicia, o.dlazdica) : null
    const hlavna = o.sucast !== null && dl?.sucasti.find((s) => s.id === o.sucast)?.hlavna === true
    const nazov = hlavna && dl ? dl.nazov : o.sucast ? (gen.vyskyty[r.konfigKluc.slice(0, r.konfigKluc.lastIndexOf(':'))]?.sucasti.find((s) => s.id === o.sucast)?.nazov ?? r.predmet) : r.predmet
    zmen(o.konfig, { oznam: `Odobraté: ${nazov}` })
  }
  // stabilné ✕ pre memo riadky (vždy aktuálne voľby – ref)
  const odoberRef = useRef(odober)
  useLayoutEffect(() => {
    odoberRef.current = odober
  })
  const odoberStabilne = useCallback((r: RiadokRozpoctu) => odoberRef.current(r), [])
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-rz="rozpocet-nazivo">
      <div className={cx('border-b border-line pb-4', vDialogu ? 'pt-0' : 'px-5 pt-[22px]')}>
        {!vDialogu && (
          <h2 className="flex items-center gap-[7px] text-[13px] font-bold text-ink-2">
            <span aria-hidden="true" className="size-[7px] rounded-full bg-accent shadow-[0_0_0_3px_var(--color-accent-soft)]" />
            Rozpočet naživo
          </h2>
        )}
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span ref={sumaRef} className="-mx-1 rounded-md px-1 text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] num" data-rz="suma-rozpoctu">
            {eur(vm.predaj.zaokruhlene)}
          </span>
          {platitelDph && <span className="text-[13px] font-semibold text-ink-2">bez DPH</span>}
        </p>
        <p className="mt-1.5 text-[12.5px] text-ink-2 num" data-rz="meta-rozpoctu">
          {vm.pocetPoloziek > 0 ? (
            <>
              {platitelDph ? (
                <>
                  {meta.polozky}
                  {/* súčet v MJ (kolo k17 U12 – „52 hod“) */}
                  {zoznam.mnozstvo && <> · {zoznam.mnozstvo}</>} · {meta.dph}
                  <br />
                  spolu s DPH <b className="font-bold text-ink">{meta.sDph}</b>
                </>
              ) : (
                <>
                  {meta.polozky}
                  {zoznam.mnozstvo && <> · {zoznam.mnozstvo}</>}
                </>
              )}
              {interne && (
                <>
                  <br />
                  náklad <b className="font-bold text-ink">{eur(vm.naklad.zaokruhlene)}</b> · zisk <b className="font-bold text-ink">{eur(vm.zisk.zaokruhlene)}</b>
                </>
              )}
            </>
          ) : (
            plural(0, 'položka', 'položky', 'položiek')
          )}
        </p>
      </div>
      {/* Čitateľ nemá v zozname nič fokusovateľné – posúvaný zoznam musí dostať focus sám (klávesnica, axe) */}
      <div
        className={cx('min-h-0 flex-1 overflow-y-auto pb-4 pt-1.5', vDialogu ? '-mx-1' : 'px-2.5')}
        tabIndex={upravy ? undefined : 0}
        role={upravy ? undefined : 'region'}
        aria-label={upravy ? undefined : 'Riadky rozpočtu'}
      >
        {prazdny ? (
          <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center text-ink-2" data-rz="rozpocet-prazdny">
            <Icon name="zoznam" size={30} />
            <p className="text-[13.5px] leading-normal">
              <b className="font-bold text-ink">Zatiaľ nič.</b>
              <br />
              {textPrazdnehoRozpoctu(definicia, material)}
            </p>
          </div>
        ) : (
          <>
            {zoznam.bezCeny > 0 && !upravy && (
              <p className="mb-0.5 mt-2 flex min-h-11 items-center gap-2 rounded-xl border border-warn bg-warn-soft px-3 py-2 text-[13px] font-bold text-warn-ink" data-rz="rozpocet-bez-ceny">
                <Icon name="upozornenie" size={18} />
                <span>{plural(zoznam.bezCeny, 'položka', 'položky', 'položiek')} bez ceny</span>
              </p>
            )}
            {zoznam.bezCeny > 0 && upravy && (
              <button
                type="button"
                onClick={onDoplnCeny}
                className="mb-0.5 mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-warn bg-warn-soft px-3 py-2 text-left text-[13px] font-bold text-warn-ink"
                data-rz="rozpocet-bez-ceny"
              >
                <Icon name="upozornenie" size={18} />
                <span>{textBezCeny(zoznam.bezCeny)}</span>
              </button>
            )}
            {zoznam.bezMnozstva > 0 && !upravy && (
              <p className="mb-0.5 mt-2 flex min-h-11 items-center gap-2 rounded-xl border border-warn bg-warn-soft px-3 py-2 text-[13px] font-bold text-warn-ink" data-rz="rozpocet-bez-mnozstva">
                <Icon name="upozornenie" size={18} />
                <span>{plural(zoznam.bezMnozstva, 'položka', 'položky', 'položiek')} bez množstva</span>
              </p>
            )}
            {zoznam.bezMnozstva > 0 && upravy && (
              <button
                type="button"
                onClick={onDoplnMnozstvo}
                className="mb-0.5 mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-warn bg-warn-soft px-3 py-2 text-left text-[13px] font-bold text-warn-ink"
                data-rz="rozpocet-bez-mnozstva"
              >
                <Icon name="upozornenie" size={18} />
                <span>{textBezMnozstva(zoznam.bezMnozstva)}</span>
              </button>
            )}
            {zoznam.povodne && (
              <PovodnePolozky
                nazov={zoznam.povodne.nazov}
                suma={zoznam.povodne.suma}
                riadky={zoznam.povodne.riadky}
                upravy={upravy}
                vzdyX={vDialogu}
                onOdober={(r) => vykonajSOznamom([{ typ: 'polozka.odstran', modul: kod, id: r.id }], { oznam: `Odobraté: ${r.predmet}` })}
                onOdoberVsetky={() => {
                  const p = zoznam.povodne
                  if (p) vykonajSOznamom(odobratVsetky(kod, p.riadky), { oznam: `Odobraté pôvodné položky (${p.pocet})` })
                }}
                onTabulka={() => prejdi({ pohlad: 'tabulka' })}
                onBezCeny={(r) => onPovodnaVTabulke(r.id)}
              />
            )}
            {zoznam.kroky.map((k) => (
              <section key={k.krok} aria-labelledby={`${id}-${k.krok}`} className="mt-2.5" data-rz="krok-rozpoctu">
                <h3 id={`${id}-${k.krok}`} className="flex justify-between gap-2.5 pb-1 pl-2 pr-[52px] pt-1.5 stitok-stlpca text-ink-2 num">
                  <span>{k.nazov}</span>
                  <span>
                    {k.mnozstvo && <>{k.mnozstvo} · </>}
                    {k.suma}
                  </span>
                </h3>
                <ul className="flex flex-col">
                  {k.riadky.map((r) => (
                    <RiadokNazivo key={r.id} r={r} novy={jeNovy} upravy={upravy} vzdyX={vDialogu} onOdober={odoberStabilne} />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

/** „Odobraté: krabičky univerzálne – zásuvky, vypínače a internet“ (názvy vecí malým, bez opakovania). */
function oznamOdobratia(definicia: Parameters<typeof najdiDlazdicu>[0], predmet: string, dlazdice: string[]): string {
  const nazvy = [...new Set(dlazdice)].flatMap((id) => {
    const dl = najdiDlazdicu(definicia, id)
    return dl ? [malym(dl.nazov)] : []
  })
  const kde = nazvy.length <= 1 ? (nazvy[0] ?? '') : `${nazvy.slice(0, -1).join(', ')} a ${nazvy.at(-1)}`
  return kde ? `Odobraté: ${predmet} – ${kde}` : `Odobraté: ${predmet}`
}

type RiadokNazivoProps = { r: RiadokRozpoctu; novy: () => boolean; upravy: boolean; vzdyX: boolean; onOdober: (r: RiadokRozpoctu) => void }

/** Riadok sa prekreslí iba pri zmene toho, čo ukazuje (písanie do bunky mriežky nemení ostatné riadky). */
const POLIA_RIADKU = ['id', 'konfigKluc', 'predmet', 'mnozstvo', 'cena', 'suma', 'bezCeny', 'vzorka', 'sucast', 'odkial'] as const
const RiadokNazivo = memo(
  RiadokNazivoTelo,
  (a: RiadokNazivoProps, b: RiadokNazivoProps) =>
    a.upravy === b.upravy && a.vzdyX === b.vzdyX && a.novy === b.novy && a.onOdober === b.onOdober && (a.r.zlozenie !== undefined) === (b.r.zlozenie !== undefined) && (a.r.zlozenie?.length ?? 0) === (b.r.zlozenie?.length ?? 0) && POLIA_RIADKU.every((k) => a.r[k] === b.r[k]),
)

function RiadokNazivoTelo({ r, novy, upravy, vzdyX, onOdober }: RiadokNazivoProps) {
  const ref = useZvyraznenie<HTMLLIElement>(`roz:${r.id}`, `${r.mnozstvo}|${r.suma}`, { priPripojeni: novy })
  const viacVeci = new Set(r.zlozenie?.map((c) => c.vyskyt) ?? []).size > 1
  const odob = viacVeci ? 'Odobrať pri všetkých veciach' : r.sucast ? 'Odobrať súčasť' : 'Odobrať celú voľbu'
  return (
    <li ref={ref} className={RIADOK_ROZPOCTU} data-rz="riadok-rozpoctu" data-kluc={r.konfigKluc ?? undefined}>
      <span className="min-w-0 pt-1.5 text-[13px] leading-snug">
        {r.vzorka && <span aria-hidden="true" className="mr-1.5 inline-block size-3.5 rounded align-[-2px] ramik-pola" style={{ backgroundColor: r.vzorka }} />}
        {r.predmet}
      </span>
      <span className="row-span-2 whitespace-nowrap pt-1.5 text-right font-bold num">{r.suma}</span>
      {upravy ? (
        <button type="button" className={cx(X_ROZPOCTU, 'row-span-2 -mt-1', !vzdyX && 'opacity-0 group-hover:opacity-100')} aria-label={`${odob}: ${r.predmet}`} title={odob} onClick={() => onOdober(r)} data-rz="odobrat-riadok">
          <Icon name="zavriet" size={14} />
        </button>
      ) : (
        <span className="row-span-2" />
      )}
      <span className={cx('col-start-1 mt-0.5 flex flex-wrap items-center gap-1 text-xs text-ink-2 num', !r.odkial && 'pb-1')}>
        {r.mnozstvo} × {r.cena ?? <span className="inline-flex min-h-6 items-center rounded-lg bg-warn-soft px-2 text-xs font-extrabold text-warn-ink">bez ceny</span>}
      </span>
      {r.odkial && (
        <span className="col-start-1 mt-px pb-1 text-[11.5px] leading-snug text-ink-2 num" data-rz="odkial">
          {r.odkial}
        </span>
      )}
    </li>
  )
}
