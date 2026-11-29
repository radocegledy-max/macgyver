'use client'

import { cx } from '@/components/ui/cx'
import { TABULKA } from '@/components/ui/Tabulka'
import { useInterneUdaje } from '@/lib/interne-udaje'
import { eur } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta } from '@/lib/moduly'
import { bezInternych, uzkyRiadokPorovnania, type PohladPorovnania, type ZmenaNaZobrazenie } from '@/lib/pohlady/zakazky'

/** Hlavička mriežky (štítky stĺpcov 11 px / 800) – od 768 px; na mobile sa riadky skladajú pod seba. */
const HLAVICKA = cx('hidden items-center gap-x-3 px-5 py-2.5 md:grid', TABULKA.hlavicka)
const RIADOK = cx('grid items-center gap-x-3 gap-y-0.5 px-5 py-2.5', TABULKA.riadok)
const STLPCE_SUM = 'grid-cols-2 md:grid-cols-[minmax(0,1fr)_130px_130px_120px]'
const STLPCE_MODULOV = 'grid-cols-2 md:grid-cols-[32px_minmax(0,1fr)_120px_120px_110px_110px]'
/** Nadpis časti porovnania (štítok 11 px / 800 nad boxom). */
const CAST = 'stitok-stlpca mt-5 px-1 text-ink-2'

function Zmeny({ zmeny }: { zmeny: readonly ZmenaNaZobrazenie[] }) {
  return (
    <ul className="mt-0.5 flex flex-col gap-0.5 text-[13px] font-medium text-ink-2">
      {zmeny.map((z, i) => (
        <li key={i} className="num">
          {z.pole}: <span className="line-through decoration-ink-3">{z.stara}</span> → <span className="font-bold text-ink">{z.nova}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Sumy jedného riadku pod 768 px (bez hlavičky stĺpcov – kolo k22 C7): „v1 57 886,52 € → v2 54 655,37 € (−3 231,15 €)“;
 * časti sa zalomia celé, medzery medzi nimi sú v texte (čítačka) a viditeľné cez `gap`.
 */
function UzkeSumy({ casti, zmenene, as: Prvok = 'span' }: { casti: ReturnType<typeof uzkyRiadokPorovnania>; zmenene: boolean; as?: 'span' | 'dd' }) {
  return (
    <Prvok data-rz="porovnanie-uzke" className="col-span-2 flex flex-wrap items-baseline gap-x-1.5 text-sm num md:hidden">
      <span className="whitespace-nowrap text-ink-2">{casti.stara}</span> <span className="text-ink-2">→</span>{' '}
      <span className="whitespace-nowrap font-bold">{casti.nova}</span>{' '}
      <span className={cx('whitespace-nowrap font-extrabold', zmenene ? 'text-ink' : 'text-ink-3')}>{casti.rozdiel}</span>
    </Prvok>
  )
}

/**
 * Porovnanie dvoch verzií (R20) v údajoch zákazky, v boxoch Vzhľadu B: súčty zákazky (stará → nová → rozdiel) ako
 * tabuľka, zmenené konfigurátory s rozdielom predaja, pridané, odobraté a zmenené položky po poliach, výmery a sekcie.
 * Zisk a zmeny nákupu, prirážok a rabatu iba pri zapnutom „Zobraziť náklad a zisk“ (kolo k20 C4). Pod 768 px (bez
 * hlavičky stĺpcov) má každý riadok súčtov a konfigurátorov všetky tri sumy s označením verzie – „v1 … → v2 … (rozdiel)“
 * (`skratky`, kolo k22 C7); od 768 px stĺpce ako doteraz.
 */
export function PorovnanieVerzii({
  pohlad,
  stara,
  nova,
  skratky,
}: {
  pohlad: PohladPorovnania
  stara: string
  nova: string
  /** krátke označenie verzií pre úzku šírku („v1“, „v2“) */
  skratky: { stara: string; nova: string }
}) {
  const [interne] = useInterneUdaje()
  const p = interne ? pohlad : bezInternych(pohlad)
  return (
    <section data-rz="porovnanie" aria-label={`Porovnanie: ${stara} → ${nova}`} className="mt-4">
      <h3 className="px-1 text-[15px] font-extrabold">
        {stara} → {nova}
      </h3>
      {p.bezZmien ? (
        <p role="status" className="mt-2 rounded-card bg-card px-5 py-4 text-sm font-medium text-ink-2 ramik">
          Verzie sa nelíšia.
        </p>
      ) : (
        <>
          <div className={cx(TABULKA.box, 'mt-2')}>
            <div className={cx(HLAVICKA, STLPCE_SUM)} aria-hidden="true">
              <span>Zákazka</span>
              <span className="text-right">{stara}</span>
              <span className="text-right">{nova}</span>
              <span className="text-right">Rozdiel</span>
            </div>
            <dl className="text-sm">
              {p.sucty.map((s) => (
                <div key={s.popis} className={cx(RIADOK, STLPCE_SUM)}>
                  <dt className="col-span-2 font-medium text-ink-2 md:col-span-1">{s.popis}</dt>
                  <dd className="hidden text-right text-ink-2 num md:block">{eur(s.stara)}</dd>
                  <dd className="hidden font-bold num md:block md:text-right">{eur(s.nova)}</dd>
                  <dd className={cx('hidden text-right font-extrabold num md:block', s.zmenene ? 'text-ink' : 'text-ink-3')}>{s.rozdiel}</dd>
                  <UzkeSumy as="dd" casti={uzkyRiadokPorovnania(skratky, s)} zmenene={s.zmenene} />
                </div>
              ))}
            </dl>
            {p.zakazka.length > 0 && (
              <div className="border-t border-line-2 px-5 py-2.5">
                <Zmeny zmeny={p.zakazka} />
              </div>
            )}
          </div>

          {p.moduly.length > 0 && (
            <>
              <h4 className={CAST}>Zmenené konfigurátory</h4>
              <div className={cx(TABULKA.box, 'mt-2')}>
                <div className={cx(HLAVICKA, STLPCE_MODULOV)} aria-hidden="true">
                  <span>Č.</span>
                  <span>Konfigurátor</span>
                  <span className="text-right">{stara}</span>
                  <span className="text-right">{nova}</span>
                  <span className="text-right">Rozdiel</span>
                  <span className="text-right">Položky</span>
                </div>
                <ul>
                  {p.moduly.map((m) => (
                    <li key={m.kod} className={cx(RIADOK, STLPCE_MODULOV, 'min-h-11')}>
                      <span className="hidden text-[13px] font-extrabold text-ink-2 num md:block">{m.cislo === null ? '' : cisloNaDveMiesta(m.cislo)}</span>
                      <span className="col-span-2 min-w-0 text-sm font-bold leading-5 md:col-span-1">
                        {m.nazov}
                        {m.zmeny.length > 0 && <Zmeny zmeny={m.zmeny} />}
                      </span>
                      <span className="hidden text-right text-sm text-ink-2 num md:block">{eur(m.stara)}</span>
                      <span className="hidden text-sm font-semibold num md:block md:text-right">{eur(m.nova)}</span>
                      <span className="hidden text-right text-sm font-extrabold num md:block">{m.rozdiel}</span>
                      <UzkeSumy casti={uzkyRiadokPorovnania(skratky, m)} zmenene />
                      <span className="col-span-2 text-[13px] font-medium text-ink-2 md:col-span-1 md:text-right">{m.polozky}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          <ZoznamPoloziek nadpis="Zmenené položky" polozky={p.zmenene} />
          <ZoznamPoloziek nadpis="Pridané položky" polozky={p.pridane} />
          <ZoznamPoloziek nadpis="Odobraté položky" polozky={p.odobrate} />
          {p.prepocitane > 0 && (
            <p className="mt-3 px-1 text-[13px] font-medium text-ink-2">Ďalším {p.prepocitane} položkám sa zmenila iba suma (výmera alebo prirážka modulu).</p>
          )}
          {p.vymery.length > 0 && (
            <>
              <h4 className={CAST}>Výmery</h4>
              <ul className={cx(TABULKA.box, 'mt-2')}>
                {p.vymery.map((v) => (
                  <li key={v.nazov} className={cx(TABULKA.riadok, 'px-5 py-2.5 text-sm font-bold')}>
                    {v.nazov}
                    <Zmeny zmeny={v.zmeny} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {p.sekcie.length > 0 && (
            <ul className="mt-3 px-1 text-[13px] font-medium text-ink-2">
              {p.sekcie.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function ZoznamPoloziek({
  nadpis,
  polozky,
}: {
  nadpis: string
  polozky: readonly { id: string; predmet: string; modul: string; predaj: string; zmeny?: ZmenaNaZobrazenie[] }[]
}) {
  if (polozky.length === 0) return null
  return (
    <>
      <h4 className={CAST}>
        {nadpis} <span className="num">({polozky.length})</span>
      </h4>
      <ul className={cx(TABULKA.box, 'mt-2')}>
        {polozky.map((x) => (
          <li key={x.id} className={cx(TABULKA.riadok, 'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 px-5 py-2.5 text-sm')}>
            <span className="min-w-0">
              <span className="font-bold">{x.predmet}</span> <span className="text-[13px] font-medium text-ink-2">{x.modul}</span>
              {x.zmeny && <Zmeny zmeny={x.zmeny} />}
            </span>
            <span className="text-right font-bold num">{x.predaj}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
