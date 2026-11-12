import { cx } from '@/components/ui/cx'
import { eur } from '@/lib/kalkulacia/format'
import type { PohladPorovnania, ZmenaNaZobrazenie } from '@/lib/pohlady/zakazky'

const HLAVICKA = 'hidden items-center gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 md:grid'
const STLPCE_SUM = 'md:grid-cols-[minmax(0,1fr)_120px_120px_120px]'
const STLPCE_MODULOV = 'md:grid-cols-[28px_minmax(0,1fr)_116px_116px_116px_120px]'

function Zmeny({ zmeny }: { zmeny: readonly ZmenaNaZobrazenie[] }) {
  return (
    <ul className="mt-0.5 flex flex-col gap-0.5 text-xs text-ink-2">
      {zmeny.map((z, i) => (
        <li key={i} className="num">
          {z.pole}: <span className="line-through decoration-ink-3">{z.stara}</span> → <span className="font-semibold text-ink">{z.nova}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Porovnanie dvoch verzií (nad rámec dizajnu, R20) v štýle tabuľky modulov Zhrnutia (Main:704–737): súčty zákazky
 * (stará → nová → rozdiel), zmenené moduly s rozdielom predaja, pridané, odobraté a zmenené položky po poliach,
 * výmery a sekcie.
 */
export function PorovnanieVerzii({ pohlad: p, stara, nova }: { pohlad: PohladPorovnania; stara: string; nova: string }) {
  return (
    <section data-rz="porovnanie" aria-label={`Porovnanie: ${stara} → ${nova}`} className="mt-4">
      <h4 className="px-2 font-display text-base font-bold tracking-tight">
        {stara} → {nova}
      </h4>
      {p.bezZmien ? (
        <p role="status" className="mt-2 px-2 text-sm text-ink-2">
          Verzie sa nelíšia.
        </p>
      ) : (
        <>
          <div className={cx('mt-3', HLAVICKA, STLPCE_SUM)} aria-hidden="true">
            <span>Zákazka</span>
            <span className="text-right">{stara}</span>
            <span className="text-right">{nova}</span>
            <span className="text-right">Rozdiel</span>
          </div>
          <dl className="mt-1 rounded-2xl bg-card-2 px-2 py-2 text-sm">
            {p.sucty.map((s) => (
              <div key={s.popis} className={cx('grid grid-cols-2 items-center gap-x-3 px-2 py-1', STLPCE_SUM)}>
                <dt className="col-span-2 text-ink-2 md:col-span-1">{s.popis}</dt>
                <dd className="hidden text-right num md:block">{eur(s.stara)}</dd>
                <dd className="font-semibold num md:text-right md:font-normal">{eur(s.nova)}</dd>
                <dd className={cx('text-right font-semibold num', s.zmenene ? 'text-ink' : 'text-ink-3')}>{s.rozdiel}</dd>
              </div>
            ))}
          </dl>
          {p.zakazka.length > 0 && (
            <div className="mt-2 px-2">
              <Zmeny zmeny={p.zakazka} />
            </div>
          )}

          {p.moduly.length > 0 && (
            <>
              <h5 className="mt-5 px-2 text-[13px] font-semibold text-ink-2">Zmenené moduly</h5>
              <div className={cx('mt-1', HLAVICKA, STLPCE_MODULOV)} aria-hidden="true">
                <span>#</span>
                <span>Modul</span>
                <span className="text-right">{stara}</span>
                <span className="text-right">{nova}</span>
                <span className="text-right">Rozdiel</span>
                <span className="text-right">Položky</span>
              </div>
              <ul>
                {p.moduly.map((m) => (
                  <li key={m.kod} className={cx('grid min-h-11 grid-cols-2 items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5', STLPCE_MODULOV)}>
                    <span className="hidden text-[13px] text-ink-3 num md:block">{m.cislo ?? ''}</span>
                    <span className="col-span-2 min-w-0 text-sm font-medium leading-5 md:col-span-1">
                      {m.nazov}
                      {m.zmeny.length > 0 && <Zmeny zmeny={m.zmeny} />}
                    </span>
                    <span className="hidden text-right text-sm text-ink-2 num md:block">{eur(m.stara)}</span>
                    <span className="text-sm num md:text-right">{eur(m.nova)}</span>
                    <span className="text-right text-sm font-semibold num">{m.rozdiel}</span>
                    <span className="col-span-2 text-xs text-ink-2 md:col-span-1 md:text-right">{m.polozky}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <ZoznamPoloziek nadpis="Zmenené položky" polozky={p.zmenene} />
          <ZoznamPoloziek nadpis="Pridané položky" polozky={p.pridane} />
          <ZoznamPoloziek nadpis="Odobraté položky" polozky={p.odobrate} />
          {p.prepocitane > 0 && (
            <p className="mt-3 px-2 text-xs text-ink-2">
              Ďalším {p.prepocitane} položkám sa zmenila iba suma (výmera alebo prirážka modulu).
            </p>
          )}
          {p.vymery.length > 0 && (
            <>
              <h5 className="mt-5 px-2 text-[13px] font-semibold text-ink-2">Výmery</h5>
              <ul className="mt-1">
                {p.vymery.map((v) => (
                  <li key={v.nazov} className="rounded-xl px-2 py-1.5 text-sm">
                    {v.nazov}
                    <Zmeny zmeny={v.zmeny} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {p.sekcie.length > 0 && (
            <ul className="mt-3 px-2 text-xs text-ink-2">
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
      <h5 className="mt-5 px-2 text-[13px] font-semibold text-ink-2">
        {nadpis} <span className="num">({polozky.length})</span>
      </h5>
      <ul className="mt-1">
        {polozky.map((x) => (
          <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl px-2 py-1.5 text-sm">
            <span className="min-w-0">
              {x.predmet} <span className="text-xs text-ink-3">{x.modul}</span>
              {x.zmeny && <Zmeny zmeny={x.zmeny} />}
            </span>
            <span className="text-right text-sm num">{x.predaj}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
