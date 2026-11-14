'use client'

import type { ReactNode } from 'react'
import { BoxTabulky, TABULKA } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { NahladObrazka } from '@/components/ui/Obrazok'
import { fd, mjL } from '@/lib/kalkulacia/format'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import { cenaMj, cisloModulu, klucSkupiny, nazovModulu, nazovSekcie, skupinyStrany, textPrirazky, textRabatu, udajeRiadku, type SkupinaStrany } from './stav'

export type ZoznamCennikaProps = {
  polozky: readonly PolozkaCennika[]
  /** počty položiek skupín pri celom filtri (kľúč `klucSkupiny`) */
  poctySkupin: Readonly<Record<string, number>>
  /** Admin: výber zaškrtnutím a zmena ceny z riadku */
  upravy: boolean
  /** zoznam jedného konfigurátora (záložka v nastaveniach konfigurátora) – bez hlavičky konfigurátora */
  jedenModul?: boolean
  vybrane: ReadonlySet<string>
  onVyber: (p: PolozkaCennika, zapnut: boolean) => void
  onVyberVsetky: (zapnut: boolean) => void
  /** otvorí panel položky; `cena` = rovno na novú cenu (focus v poli) */
  onOtvor: (p: PolozkaCennika, ciel?: 'cena') => void
}

/** Stĺpec zaškrtnutia (Admin) a názov sa pri vodorovnom posune držia vľavo – názov ostáva vidieť aj na mobile. */
const VYBER = 'sticky left-0 z-[1] w-12 min-w-12 px-0'
const nazovStlpca = (upravy: boolean) => cx('sticky z-[1] min-w-56', upravy ? 'left-12' : 'left-0')

function pocetSkupiny(s: SkupinaStrany<PolozkaCennika>, pocty: Readonly<Record<string, number>>): number {
  return pocty[klucSkupiny(s.modulKod, s.sekcia)] ?? s.polozky.length
}

/** Štítky stavu pri názve: archivovaná, bez ceny. */
function Stitky({ p }: { p: PolozkaCennika }) {
  return (
    <>
      {!p.aktivna && <Chip tone="neutral">archivovaná</Chip>}
      {p.rezim === 'bezCeny' && <Chip tone="missing">bez ceny</Chip>}
    </>
  )
}

function ZaskrtnutiePolozky({ p, vybrana, onVyber }: { p: PolozkaCennika; vybrana: boolean; onVyber: ZoznamCennikaProps['onVyber'] }) {
  return (
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-card-2">
      <span className="sr-only">Vybrať {p.nazov}</span>
      <input type="checkbox" checked={vybrana} onChange={(e) => onVyber(p, e.currentTarget.checked)} className="size-5 accent-accent" />
    </label>
  )
}

/** Predaj / MJ: Admin ho klikom mení (panel rovno na novej cene); bez ceny „Doplniť cenu“. */
function Predaj({ p, upravy, onOtvor }: { p: PolozkaCennika; upravy: boolean; onOtvor: ZoznamCennikaProps['onOtvor'] }) {
  if (p.rezim === 'bezCeny') {
    return upravy ? (
      <Button variant="secondary" size="sm" aria-label={`Doplniť cenu – ${p.nazov}`} onClick={() => onOtvor(p, 'cena')}>
        Doplniť cenu
      </Button>
    ) : (
      <span className="text-ink-2">—</span>
    )
  }
  const text = cenaMj(p.predajMj)
  return upravy ? (
    <button
      type="button"
      onClick={() => onOtvor(p, 'cena')}
      aria-label={`${text} – zmeniť cenu ${p.nazov}`}
      className="-mr-2 inline-flex min-h-11 items-center rounded-xl px-2 font-semibold underline-offset-2 transition-colors duration-150 hover:bg-card-2 hover:underline num"
    >
      {text}
    </button>
  ) : (
    <span className="font-semibold num">{text}</span>
  )
}

/** Hlavička skupiny riadkov (konfigurátor alebo sekcia) cez celú šírku tabuľky – text sa drží vľavo pri posune. */
function HlavickaSkupiny({ stlpcov, children, className }: { stlpcov: number; children: ReactNode; className?: string }) {
  return (
    <tr>
      <th scope="rowgroup" colSpan={stlpcov} className={cx('px-0 text-left font-normal', className)}>
        <span className="sticky left-0 inline-flex max-w-[calc(100vw-48px)] flex-wrap items-baseline gap-x-3 px-1">{children}</span>
      </th>
    </tr>
  )
}

/**
 * Zoznam cenníka (Koncept 3 §4.7): pokojná tabuľka po skupinách konfigurátor → sekcia (poradie dátovej vrstvy) –
 * hlavička malým sivým textom, riadky s linkou. Široká tabuľka sa na úzkej obrazovke posúva vo vlastnom boxe
 * a prvý stĺpec (zaškrtnutie a názov) ostáva vľavo. Názov otvorí panel položky, predaj (Admin) rovno novú cenu;
 * pod názvom tichý riadok údajov (výrobca, rozmer, kód). Cenníková cena s rabatom je tichý riadok pod nákupom.
 */
export function ZoznamCennika({ polozky, poctySkupin, upravy, jedenModul = false, vybrane, onVyber, onVyberVsetky, onOtvor }: ZoznamCennikaProps) {
  const skupiny = skupinyStrany(polozky)
  const vsetkyVybrane = polozky.length > 0 && polozky.every((p) => vybrane.has(p.id))
  const stlpcov = upravy ? 7 : 6

  return (
    <BoxTabulky nazov="Tabuľka položiek cenníka">
      <table className={cx(TABULKA.tabulka, 'min-w-[760px]')} data-rz="tabulka-cennika">
        <caption className="sr-only">Položky cenníka podľa konfigurátora a sekcie</caption>
        <thead>
          <tr>
            {upravy && (
              <td className={cx(VYBER, 'bg-bg pb-1 align-bottom')}>
                <label className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-card-2">
                  <span className="sr-only">Vybrať všetky položky na strane</span>
                  <input type="checkbox" checked={vsetkyVybrane} onChange={(e) => onVyberVsetky(e.currentTarget.checked)} className="size-5 accent-accent" />
                </label>
              </td>
            )}
            <th scope="col" className={cx(TABULKA.hlavicka, nazovStlpca(upravy), 'bg-bg')}>
              Položka
            </th>
            <th scope="col" className={cx(TABULKA.hlavicka, 'w-14')}>
              MJ
            </th>
            <th scope="col" className={cx(TABULKA.hlavicka, 'w-32 text-right')}>
              Nákup / MJ
            </th>
            <th scope="col" className={cx(TABULKA.hlavicka, 'w-28 text-right')}>
              Predaj / MJ
            </th>
            <th scope="col" className={cx(TABULKA.hlavicka, 'w-32')}>
              Dodávateľ
            </th>
            <th scope="col" className={cx(TABULKA.hlavicka, 'w-28')}>
              Platí od
            </th>
          </tr>
        </thead>
        {skupiny.map((s) => (
          <tbody key={s.kluc} data-skupina={s.kluc}>
            {s.prvaVModule && !jedenModul && (
              <HlavickaSkupiny stlpcov={stlpcov} className="border-t border-line pb-1 pt-6">
                <span className="text-[15px] font-bold text-ink">
                  <span className="text-ink-2 num">{cisloModulu(s.modulKod)}</span> {nazovModulu(s.modulKod)}
                </span>
                {s.polozky[0] && <span className="text-[13px] text-ink-2">predaj pri prirážke {textPrirazky(s.polozky[0].prirazka)}</span>}
              </HlavickaSkupiny>
            )}
            <HlavickaSkupiny stlpcov={stlpcov} className={cx('pb-2 text-[13px] font-semibold text-ink-2', s.prvaVModule && !jedenModul ? 'pt-2' : 'border-t border-line pt-4')}>
              <span>
                {nazovSekcie(s.sekcia)} <span className="font-normal num">· {pocetSkupiny(s, poctySkupin)}</span>
              </span>
            </HlavickaSkupiny>
            {s.polozky.map((p) => {
              const udaje = udajeRiadku(p)
              const vybrana = vybrane.has(p.id)
              return (
                <tr key={p.id} data-polozka={p.id} className={cx(TABULKA.riadok, vybrana && 'bg-accent-soft')}>
                  {upravy && (
                    <td className={cx(VYBER, 'py-1', vybrana ? 'bg-accent-soft' : 'bg-bg')}>
                      <ZaskrtnutiePolozky p={p} vybrana={vybrana} onVyber={onVyber} />
                    </td>
                  )}
                  <th scope="row" className={cx(TABULKA.bunka, nazovStlpca(upravy), 'py-2 text-left font-normal', upravy && 'pl-1', vybrana ? 'bg-accent-soft' : 'bg-bg')}>
                    <span className="flex items-center gap-2">
                      {p.obrazok && <NahladObrazka obrazok={p.obrazok} className="size-10 shrink-0 rounded-lg" />}
                      <span className="block min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => onOtvor(p)}
                            className={cx('rounded-lg py-0.5 text-left text-[15px] font-semibold leading-5 underline-offset-2 hover:underline', p.aktivna ? 'text-ink' : 'text-ink-2')}
                          >
                            {p.nazov}
                          </button>
                          <Stitky p={p} />
                        </span>
                        {udaje.length > 0 && <span className="block text-[13px] leading-5 text-ink-2">{udaje.join(' · ')}</span>}
                      </span>
                    </span>
                  </th>
                  <td className={TABULKA.bunka}>{mjL(p.mj)}</td>
                  <td className={cx(TABULKA.bunka, TABULKA.cislo)}>
                    {p.rezim === 'bezCeny' ? <span className="text-ink-2">—</span> : cenaMj(p.nakupMj)}
                    {p.cena?.cennikovaCena && (
                      <span className="block text-[13px] text-ink-2">
                        cenník {cenaMj(p.cena.cennikovaCena)}
                        {textRabatu(p.cena.rabat) && ` ${textRabatu(p.cena.rabat)}`}
                      </span>
                    )}
                  </td>
                  <td className={cx(TABULKA.bunka, 'py-1 text-right')}>
                    <Predaj p={p} upravy={upravy} onOtvor={onOtvor} />
                  </td>
                  <td className={cx(TABULKA.bunka, 'max-w-32 truncate')}>{p.dodavatel?.nazov ?? <span className="text-ink-2">—</span>}</td>
                  <td className={cx(TABULKA.bunka, 'num')}>
                    {p.cena ? fd(p.cena.platnostOd) : <span className="text-ink-2">—</span>}
                    {p.buducaCena && <span className="block text-[13px] text-ink-2">nová od {fd(p.buducaCena.platnostOd)}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        ))}
      </table>
    </BoxTabulky>
  )
}
