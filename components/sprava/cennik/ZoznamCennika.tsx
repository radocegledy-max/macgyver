'use client'

import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { NahladObrazka } from '@/components/ui/Obrazok'
import { fd, mjL } from '@/lib/kalkulacia/format'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import {
  cenaMj,
  cisloModulu,
  klucSkupiny,
  nazovModulu,
  nazovSekcie,
  skupinaModulu,
  skupinyStrany,
  textPrirazky,
  textRabatu,
  udajeRiadku,
  type SkupinaStrany,
} from './stav'

export type ZoznamCennikaProps = {
  polozky: readonly PolozkaCennika[]
  /** počty položiek skupín pri celom filtri (kľúč `klucSkupiny`) */
  poctySkupin: Readonly<Record<string, number>>
  /** Admin: výber zaškrtnutím a zmena ceny z riadku */
  upravy: boolean
  vybrane: ReadonlySet<string>
  onVyber: (p: PolozkaCennika, zapnut: boolean) => void
  onVyberVsetky: (zapnut: boolean) => void
  /** otvorí panel položky; `cena` = rovno na novú cenu (focus v poli) */
  onOtvor: (p: PolozkaCennika, ciel?: 'cena') => void
}

/** Štítok konfigurátora ako v palete Ctrl K: číslo modulu na farbe skupiny. */
function StitokModulu({ kod }: { kod: string | null }) {
  return (
    <span aria-hidden="true" className="grid h-7 min-w-7 shrink-0 place-items-center rounded-lg bg-(--g-ink) px-1.5 text-xs font-bold text-card num">
      {cisloModulu(kod)}
    </span>
  )
}

/** „predaj pri prirážke 20 %“ – predvolená prirážka konfigurátora, pri ktorej je počítaný predaj (Správa → Konfigurátory). */
function PrirazkaModulu({ s, className = 'ml-auto' }: { s: SkupinaStrany<PolozkaCennika>; className?: string }) {
  const p = s.polozky[0]
  if (!p) return null
  return <span className={cx('text-xs font-normal text-ink-2', className)}>predaj pri prirážke {textPrirazky(p.prirazka)}</span>
}

function pocetSkupiny(s: SkupinaStrany<PolozkaCennika>, pocty: Readonly<Record<string, number>>): number {
  return pocty[klucSkupiny(s.modulKod, s.sekcia)] ?? s.polozky.length
}

/** Štítky stavu pri názve: archivovaná, bez ceny (výrazne), budúca cena. */
function Stitky({ p }: { p: PolozkaCennika }) {
  return (
    <>
      {!p.aktivna && <Chip tone="neutral">archivovaná</Chip>}
      {p.rezim === 'bezCeny' && <Chip tone="missing">bez ceny</Chip>}
    </>
  )
}

/**
 * Malý náhľad obrázka pri názve (iba položka s obrázkom – ostatné riadky sa nemenia). 40 px sa zmestí do výšky
 * riadku tabuľky (určuje ju tlačidlo predaja, 44 px), riadok sa nezvýši.
 */
function SNahladom({ p, children }: { p: PolozkaCennika; children: ReactNode }) {
  if (!p.obrazok) return children
  return (
    <span className="flex items-center gap-3">
      <NahladObrazka obrazok={p.obrazok} className="size-10 rounded-lg" />
      <span className="block min-w-0 flex-1">{children}</span>
    </span>
  )
}

function ZaskrtnutiePolozky({ p, vybrana, onVyber, className }: { p: PolozkaCennika; vybrana: boolean; onVyber: ZoznamCennikaProps['onVyber']; className?: string }) {
  return (
    <label className={cx('grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-card-2', className)}>
      <span className="sr-only">Vybrať {p.nazov}</span>
      <input type="checkbox" checked={vybrana} onChange={(e) => onVyber(p, e.currentTarget.checked)} className="size-5 accent-(--g-ink)" />
    </label>
  )
}

/** Predaj / MJ: Admin ho klikom mení (panel rovno na novej cene); bez ceny „Doplniť cenu“. */
function Predaj({ p, upravy, onOtvor, className, sMj = false }: { p: PolozkaCennika; upravy: boolean; onOtvor: ZoznamCennikaProps['onOtvor']; className?: string; sMj?: boolean }) {
  if (p.rezim === 'bezCeny') {
    return upravy ? (
      <Button size="sm" className={className} aria-label={`Doplniť cenu – ${p.nazov}`} onClick={() => onOtvor(p, 'cena')}>
        Doplniť cenu
      </Button>
    ) : (
      <span className={cx('text-ink-2', className)}>—</span>
    )
  }
  const text = cenaMj(p.predajMj)
  const mj = sMj ? <span className="ml-1 font-normal text-ink-2">/ {mjL(p.mj)}</span> : null
  return upravy ? (
    <button
      type="button"
      onClick={() => onOtvor(p, 'cena')}
      aria-label={`${text}${sMj ? ` / ${mjL(p.mj)}` : ''} – zmeniť cenu ${p.nazov}`}
      className={cx('inline-flex min-h-11 items-center rounded-xl px-2 font-semibold underline-offset-2 hover:bg-card-2 hover:underline num', className)}
    >
      {text}
      {mj}
    </button>
  ) : (
    <span className={cx('inline-flex min-h-11 items-center font-semibold num', className)}>
      {text}
      {mj}
    </span>
  )
}

/**
 * Zoznam cenníka (Koncept 2 §4) po skupinách konfigurátor → sekcia (poradie dátovej vrstvy). Od 1 280 px tabuľka
 * (riadok = položka, hlavičky skupín `scope="rowgroup"`), pod tým karty – rovnako ako Prehľad zákaziek. Názov otvorí
 * panel položky, predaj (Admin) rovno novú cenu; pod názvom tichý riadok údajov (výrobca, rozmer, kód).
 */
export function ZoznamCennika({ polozky, poctySkupin, upravy, vybrane, onVyber, onVyberVsetky, onOtvor }: ZoznamCennikaProps) {
  const id = useId()
  const skupiny = skupinyStrany(polozky)
  const vsetkyVybrane = polozky.length > 0 && polozky.every((p) => vybrane.has(p.id))
  const stlpcov = upravy ? 8 : 7

  return (
    <>
      {/* od 1 280 px: tabuľka */}
      <table className="hidden w-full border-collapse text-sm xl:table" data-rz="tabulka-cennika">
        <caption className="sr-only">Položky cenníka podľa konfigurátora a sekcie</caption>
        <thead>
          <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-ink-3">
            {upravy && (
              <th scope="col" className="w-11 pb-1 font-semibold">
                <label className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-card-2">
                  <span className="sr-only">Vybrať všetky položky na strane</span>
                  <input type="checkbox" checked={vsetkyVybrane} onChange={(e) => onVyberVsetky(e.currentTarget.checked)} className="size-5 accent-(--g-ink)" />
                </label>
              </th>
            )}
            <th scope="col" className="px-2 pb-1 font-semibold">
              Položka
            </th>
            <th scope="col" className="w-14 px-2 pb-1 font-semibold">
              MJ
            </th>
            <th scope="col" className="w-[104px] px-2 pb-1 text-right font-semibold">
              Nákup / MJ
            </th>
            <th scope="col" className="w-[124px] px-2 pb-1 text-right font-semibold">
              Cenník · rabat
            </th>
            <th scope="col" className="w-[124px] px-2 pb-1 text-right font-semibold">
              Predaj / MJ
            </th>
            <th scope="col" className="w-[136px] px-2 pb-1 font-semibold">
              Dodávateľ
            </th>
            <th scope="col" className="w-[104px] px-2 pb-1 font-semibold">
              Platí od
            </th>
          </tr>
        </thead>
        {skupiny.map((s) => (
          <tbody key={s.kluc} data-g={skupinaModulu(s.modulKod)} data-skupina={s.kluc}>
            {s.prvaVModule && (
              <tr>
                <th scope="rowgroup" colSpan={stlpcov} className="px-2 pb-1 pt-5 text-left font-normal">
                  <span className="flex items-center gap-2.5">
                    <StitokModulu kod={s.modulKod} />
                    <span className="font-display text-base font-bold tracking-tight">{nazovModulu(s.modulKod)}</span>
                    <PrirazkaModulu s={s} />
                  </span>
                </th>
              </tr>
            )}
            <tr className="border-b border-line">
              <th scope="rowgroup" colSpan={stlpcov} className="px-2 pb-1.5 pt-3 text-left text-[13px] font-semibold text-ink-2">
                {nazovSekcie(s.sekcia)} <span className="font-normal text-ink-3 num">· {pocetSkupiny(s, poctySkupin)}</span>
              </th>
            </tr>
            {s.polozky.map((p) => {
              const udaje = udajeRiadku(p)
              const vybrana = vybrane.has(p.id)
              return (
                <tr key={p.id} data-polozka={p.id} className={cx('border-b border-line last:border-b-0', vybrana && 'bg-(--g-soft)', !p.aktivna && 'text-ink-2')}>
                  {upravy && (
                    <td className="py-0.5">
                      <ZaskrtnutiePolozky p={p} vybrana={vybrana} onVyber={onVyber} />
                    </td>
                  )}
                  <th scope="row" className="px-2 py-2 text-left font-normal">
                    <SNahladom p={p}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button type="button" onClick={() => onOtvor(p)} className="rounded-lg py-0.5 text-left text-sm font-semibold leading-5 underline-offset-2 hover:underline">
                          {p.nazov}
                        </button>
                        <Stitky p={p} />
                      </span>
                      {udaje.length > 0 && <span className="block text-xs text-ink-2">{udaje.join(' · ')}</span>}
                    </SNahladom>
                  </th>
                  <td className="px-2 py-2">{mjL(p.mj)}</td>
                  <td className="px-2 py-2 text-right num">{p.rezim === 'bezCeny' ? <span className="text-ink-3">—</span> : cenaMj(p.nakupMj)}</td>
                  <td className="px-2 py-2 text-right num">
                    {p.cena?.cennikovaCena ? (
                      <>
                        {cenaMj(p.cena.cennikovaCena)}
                        {textRabatu(p.cena.rabat) && <span className="block text-xs text-ink-2">{textRabatu(p.cena.rabat)}</span>}
                      </>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className="py-1 pl-1 pr-0 text-right">
                    <Predaj p={p} upravy={upravy} onOtvor={onOtvor} />
                  </td>
                  <td className="max-w-[136px] truncate px-2 py-2">{p.dodavatel?.nazov ?? <span className="text-ink-3">—</span>}</td>
                  <td className="px-2 py-2 num">
                    {p.cena ? fd(p.cena.platnostOd) : <span className="text-ink-3">—</span>}
                    {p.buducaCena && <span className="block text-xs text-ink-2">nová od {fd(p.buducaCena.platnostOd)}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        ))}
      </table>

      {/* pod 1 280 px: karty */}
      <div className="xl:hidden" data-rz="karty-cennika">
        {upravy && (
          <label className="-mt-1 mb-1 inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 text-sm text-ink-2 hover:bg-card-2">
            <input type="checkbox" checked={vsetkyVybrane} onChange={(e) => onVyberVsetky(e.currentTarget.checked)} className="size-5 accent-(--g-ink)" />
            Vybrať všetky na strane
          </label>
        )}
        {skupiny.map((s, i) => (
          <section key={s.kluc} data-g={skupinaModulu(s.modulKod)} aria-labelledby={`${id}-s${i}`} className={cx(i > 0 && 'mt-2')}>
            {s.prvaVModule && (
              <p className="flex items-start gap-2.5 px-2 pt-3">
                <StitokModulu kod={s.modulKod} />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-base font-bold leading-7 tracking-tight">{nazovModulu(s.modulKod)}</span>
                  <PrirazkaModulu s={s} className="block" />
                </span>
              </p>
            )}
            <h3 id={`${id}-s${i}`} className="border-b border-line px-2 pb-1.5 pt-3 text-[13px] font-semibold text-ink-2">
              {s.prvaVModule ? '' : <span className="sr-only">{nazovModulu(s.modulKod)} – </span>}
              {nazovSekcie(s.sekcia)} <span className="font-normal text-ink-3 num">· {pocetSkupiny(s, poctySkupin)}</span>
            </h3>
            <ul>
              {s.polozky.map((p) => {
                const udaje = udajeRiadku(p)
                const vybrana = vybrane.has(p.id)
                return (
                  <li key={p.id} data-polozka={p.id} className={cx('flex gap-1 border-b border-line py-2 last:border-b-0', vybrana && 'bg-(--g-soft)', !p.aktivna && 'text-ink-2')}>
                    {upravy && <ZaskrtnutiePolozky p={p} vybrana={vybrana} onVyber={onVyber} className="-my-0.5" />}
                    {p.obrazok && <NahladObrazka obrazok={p.obrazok} className={cx('mt-0.5 size-10 rounded-lg', !upravy && 'ml-2')} />}
                    <div className={cx('min-w-0 flex-1', (!upravy || p.obrazok) && 'pl-2')}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button type="button" onClick={() => onOtvor(p)} className="min-h-11 rounded-lg text-left text-sm font-semibold leading-5 underline-offset-2 hover:underline">
                          {p.nazov}
                        </button>
                        <Stitky p={p} />
                      </span>
                      {udaje.length > 0 && <span className="-mt-1.5 block text-xs text-ink-2">{udaje.join(' · ')}</span>}
                      <span className="flex flex-wrap items-center gap-x-4 text-[13px] text-ink-2">
                        <span className="text-sm text-ink">
                          <span className="sr-only">Predaj </span>
                          <Predaj p={p} upravy={upravy} onOtvor={onOtvor} sMj className={upravy && p.rezim !== 'bezCeny' ? '-ml-2' : undefined} />
                        </span>
                        {p.rezim !== 'bezCeny' && <span className="num">Nákup {cenaMj(p.nakupMj)}</span>}
                        {p.cena?.cennikovaCena && (
                          <span className="num">
                            Cenník {cenaMj(p.cena.cennikovaCena)} {textRabatu(p.cena.rabat)}
                          </span>
                        )}
                        {p.dodavatel && <span>{p.dodavatel.nazov}</span>}
                        {p.cena && <span className="num">od {fd(p.cena.platnostOd)}</span>}
                        {p.buducaCena && <span className="num">nová od {fd(p.buducaCena.platnostOd)}</span>}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
