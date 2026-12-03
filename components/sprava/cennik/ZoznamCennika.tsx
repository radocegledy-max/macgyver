'use client'

import type { MouseEvent, ReactNode } from 'react'
import { textMarze } from '@/components/sprava/ceny/marza'
import { TABULKA } from '@/components/sprava/prvky'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { NahladObrazka } from '@/components/ui/Obrazok'
import type { Cislo } from '@/lib/kalkulacia'
import { fd, mjL } from '@/lib/kalkulacia/format'
import { modulPodlaKodu } from '@/lib/moduly'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import { jeCenaPrikladu } from './formular'
import { cenaMj, cisloModulu, klucSkupiny, nazovModulu, nazovSekcie, prirazkaSkupiny, skupinyStrany, textPredajaSkupiny, textRabatu, udajeRiadku, type SkupinaStrany } from './stav'

export type ZoznamCennikaProps = {
  polozky: readonly PolozkaCennika[]
  /** počty položiek skupín pri celom filtri (kľúč `klucSkupiny`) */
  poctySkupin: Readonly<Record<string, number>>
  /** Admin: výber zaškrtnutím a zmena ceny z riadku */
  upravy: boolean
  /** zoznam jedného konfigurátora (záložka v nastaveniach konfigurátora) – riadok skupiny bez konfigurátora */
  jedenModul?: boolean
  vybrane: ReadonlySet<string>
  onVyber: (p: PolozkaCennika, zapnut: boolean) => void
  onVyberVsetky: (zapnut: boolean) => void
  /** otvorí panel položky; `cena` = rovno na novú cenu (focus v poli) */
  onOtvor: (p: PolozkaCennika, ciel?: 'cena') => void
}

/**
 * Najmenšia šírka tabuľky – pod ňou sa posúva vo vlastnom boxe (zaškrtnutie a názov ostávajú vľavo). Úzky box má
 * Dodávateľa a Platí od pod názvom (`STLPCE_SIROKEHO`), preto stačí šírka zaškrtnutia, názvu, MJ, nákupu a predaja.
 */
export const MIN_SIRKA_CENNIKA = 600

/**
 * Stĺpce Dodávateľ a Platí od iba v boxe od 960 px (kolo k20 C8 – pri 1 024 px okna by sa nezmestili a useklo by ich
 * bez náznaku); v užšom boxe sú pod názvom položky (`UDAJE_UZKEHO`). Box je `@container` (ObrazovkaCennika).
 */
const STLPCE_SIROKEHO = 'hidden @min-[960px]:table-cell'
const UDAJE_UZKEHO = '@min-[960px]:hidden'
/**
 * Box užší ako tabuľka (`MIN_SIRKA_CENNIKA` – mobil): stĺpce Nákup a Predaj sú až za posunom, preto je predajná cena aj
 * pod názvom položky (kolo k22 C10) – ako „cena platí od“.
 */
const PREDAJ_UZKEHO = '@min-[600px]:hidden'

/**
 * Stĺpec zaškrtnutia (Admin) a názov sa pri vodorovnom posune držia vľavo – názov ostáva vidieť aj na mobile. Na úzkej
 * obrazovke sú užšie (48 + 176 px), aby vedľa nich bolo vidieť aj posúvané stĺpce.
 */
const VYBER = 'sticky left-0 z-[1] w-12 min-w-12 pl-0.5 pr-0 sm:w-14 sm:min-w-14 sm:pl-2.5'
const nazovStlpca = (upravy: boolean) => cx('sticky z-[1] min-w-44 pr-4 sm:min-w-60', upravy ? 'left-12 pl-1 sm:left-14' : 'left-0 pl-4 sm:pl-5')
/** Štítok stĺpca (hlavička `hlavicka`, 11 px / 800 verzálkami) – odsadenie dáva stĺpec. */
const STITOK = 'whitespace-nowrap border-b border-line bg-hlavicka stitok-stlpca py-2.5 align-middle font-extrabold text-ink-2'
/** Bunka tela (odsadenie predlohy, riadok aspoň 64 px ako `TABULKA.bunka`); posledný stĺpec 20 px od okraja boxu. */
const BUNKA = 'h-16 px-4 py-2.5 align-middle'
const POSLEDNA = 'h-16 pl-4 pr-5 py-2.5 align-middle'
/** Plocha lepkavej bunky (prekryje posunuté stĺpce): ako riadok – vybraný, pri prejdení myšou. */
const plochaLepkavej = (vybrana: boolean) => (vybrana ? 'bg-vybrany' : 'bg-card group-hover:bg-pas')

function pocetSkupiny(s: SkupinaStrany<PolozkaCennika>, pocty: Readonly<Record<string, number>>): number {
  return pocty[klucSkupiny(s.modulKod, s.sekcia)] ?? s.polozky.length
}

/** Štítky stavu pri názve: archivovaná, bez ceny, príklad (cena z ukážky konfigurátora – overte). */
function Stitky({ p }: { p: PolozkaCennika }) {
  return (
    <>
      {!p.aktivna && <Chip tone="neutral">archivovaná</Chip>}
      {p.rezim === 'bezCeny' && <Chip tone="upozornenie">bez ceny</Chip>}
      {p.rezim !== 'bezCeny' && jeCenaPrikladu(p.cena) && (
        <Chip tone="estimate" data-rz="stitok-priklad">
          príklad
        </Chip>
      )}
    </>
  )
}

/** Zaškrtnutie riadku (22 px, cieľ 44 px). */
function ZaskrtnutiePolozky({ p, vybrana, onVyber }: { p: PolozkaCennika; vybrana: boolean; onVyber: ZoznamCennikaProps['onVyber'] }) {
  return (
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
      <span className="sr-only">Vybrať {p.nazov}</span>
      <input type="checkbox" checked={vybrana} onChange={(e) => onVyber(p, e.currentTarget.checked)} className="shrink-0" />
    </label>
  )
}

/** Predaj / MJ: Admin ho klikom mení (panel rovno na novej cene); bez ceny „+ Doplniť cenu“ (čiarkovaný rámik). */
function Predaj({ p, upravy, onOtvor }: { p: PolozkaCennika; upravy: boolean; onOtvor: ZoznamCennikaProps['onOtvor'] }) {
  if (p.rezim === 'bezCeny') {
    return upravy ? (
      <button
        type="button"
        aria-label={`Doplniť cenu – ${p.nazov}`}
        onClick={() => onOtvor(p, 'cena')}
        className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border border-dashed border-ramik-2 px-3 text-[13px] font-extrabold text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft"
      >
        + Doplniť cenu
      </button>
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
      className="-mr-2 inline-flex min-h-11 items-center rounded-xl px-2 font-extrabold text-ink underline-offset-2 transition-colors duration-150 hover:bg-accent-soft hover:text-accent-ink hover:underline num"
    >
      {text}
    </button>
  ) : (
    <span className="font-extrabold num">{text}</span>
  )
}

/** Marža pri hlavičke konfigurátora (k25 R2): „· marža 16,67 %“ – iba keď sa všetky položky predávajú jednou prirážkou. */
function MarzaSkupiny({ prirazka }: { prirazka: Cislo | null | undefined }) {
  const marza = prirazka == null ? null : textMarze(prirazka)
  if (!marza) return null
  return (
    <span className="font-medium text-ink-2" data-rz="marza-skupiny">
      · {marza}
    </span>
  )
}

/** Riadok skupiny (konfigurátor · sekcia · počet) – podfarbený riadok tabuľky; text sa pri posune drží vľavo. */
function RiadokSkupiny({ stlpcov, children }: { stlpcov: number; children: ReactNode }) {
  return (
    <tr className={TABULKA.skupina}>
      <th scope="rowgroup" colSpan={stlpcov} className="p-0 font-normal">
        {/* najviac šírka boxu (`cqw` – box je `@container`), aby text skupiny úzku tabuľku nerozšíril */}
        <span className="sticky left-0 flex w-max max-w-[min(calc(100vw-48px),100cqw)] flex-wrap items-center gap-x-2 px-5 py-2 text-[13px] leading-5">{children}</span>
      </th>
    </tr>
  )
}

/** Klik na riadok myšou otvorí panel položky – okrem klikov na ovládacie prvky v ňom (zaškrtnutie, cena) a výberu textu. */
function klikRiadku(e: MouseEvent<HTMLTableRowElement>, otvor: () => void) {
  if ((e.target as HTMLElement).closest('a, button, input, label, select, textarea')) return
  if (window.getSelection()?.toString()) return
  otvor()
}

/**
 * Zoznam cenníka (Vzhľad B §4.7, predloha tabuľky): **jedna tabuľka** do boxu obrazovky (`BoxTabulky`) – hlavička
 * `hlavicka` so štítkami stĺpcov, riadok skupiny (konfigurátor · sekcia · počet) ako podfarbený riadok tabuľky,
 * riadky s oddeľovačom `line-2`, čísla vpravo tabulárnymi číslicami, označený riadok `vybrany`. Stĺpce: zaškrtnutie
 * (Admin), Položka (náhľad 40 px, ak má obrázok aspoň jedna položka strany; názov 15 px / 700 a tichý riadok
 * výrobca · kód), MJ, Nákup / MJ (pod ním cenník s rabatom), Predaj / MJ (Admin: klik = nová cena), Dodávateľ, Platí
 * od (v boxe užšom ako 960 px pod názvom: „Majer · cena platí od 1. 11. 2026“). Riadok otvára panel položky – myšou
 * klik kamkoľvek do riadku, klávesnica a čítačka tlačidlom s názvom. Zaškrtnutie a názov sa pri vodorovnom posune
 * držia vľavo.
 */
export function ZoznamCennika({ polozky, poctySkupin, upravy, jedenModul = false, vybrane, onVyber, onVyberVsetky, onOtvor }: ZoznamCennikaProps) {
  const skupiny = skupinyStrany(polozky)
  const vsetkyVybrane = polozky.length > 0 && polozky.every((p) => vybrane.has(p.id))
  const niektoreVybrane = !vsetkyVybrane && polozky.some((p) => vybrane.has(p.id))
  const sObrazkami = polozky.some((p) => p.obrazok)
  const stlpcov = upravy ? 7 : 6

  return (
    <table className={TABULKA.tabulka} data-rz="tabulka-cennika">
      <caption className="sr-only">Položky cenníka podľa konfigurátora a sekcie</caption>
      <thead>
        <tr>
          {upravy && (
            <td className={cx('border-b border-line bg-hlavicka align-middle', VYBER, 'py-0')}>
              <label className="grid size-11 cursor-pointer place-items-center">
                <span className="sr-only">Vybrať všetky položky na strane</span>
                <input
                  type="checkbox"
                  checked={vsetkyVybrane}
                  ref={(el) => {
                    if (el) el.indeterminate = niektoreVybrane
                  }}
                  onChange={(e) => onVyberVsetky(e.currentTarget.checked)}
                  className="shrink-0"
                />
              </label>
            </td>
          )}
          <th scope="col" className={cx(STITOK, nazovStlpca(upravy))}>
            Položka
          </th>
          <th scope="col" className={cx(STITOK, 'w-16 px-4')}>
            MJ
          </th>
          <th scope="col" className={cx(STITOK, 'w-32 px-4 text-right')}>
            Nákup / MJ
          </th>
          <th scope="col" className={cx(STITOK, 'w-36 px-4 text-right @max-[960px]:pr-5')}>
            Predaj / MJ
          </th>
          <th scope="col" className={cx(STITOK, STLPCE_SIROKEHO, 'w-40 px-4')}>
            Dodávateľ
          </th>
          <th scope="col" className={cx(STITOK, STLPCE_SIROKEHO, 'w-32 pl-4 pr-5')}>
            Platí od
          </th>
        </tr>
      </thead>
      {skupiny.map((s) => {
        const cislo = s.modulKod ? modulPodlaKodu(s.modulKod)?.cislo : undefined
        return (
        <tbody key={s.kluc} data-skupina={s.kluc}>
          <RiadokSkupiny stlpcov={stlpcov}>
            {!jedenModul && (
              <>
                {cislo !== undefined && <IkonaKonfiguratora cislo={cislo} velkost="xs" />}
                <span className="font-extrabold text-ink">
                  <span className="text-ink-2 num">{cisloModulu(s.modulKod)}</span> {nazovModulu(s.modulKod)}
                </span>
                <span className="text-ink-2">·</span>
              </>
            )}
            <span className="font-bold text-ink">
              {nazovSekcie(s.sekcia)} <span className="font-medium text-ink-2 num">· {pocetSkupiny(s, poctySkupin)}</span>
            </span>
            {/* prirážka konfigurátora nad položkami s vlastnou prirážkou by klamala – pri zmiešaných „predaj podľa položky“ (k23 b-C10) */}
            {s.prvaVModule && !jedenModul && s.polozky[0] && (
              <span className="font-medium text-ink-2 sm:ml-2" data-rz="predaj-skupiny">
                {textPredajaSkupiny(skupiny.filter((x) => x.modulKod === s.modulKod).flatMap((x) => x.polozky))}
              </span>
            )}
            {/* marža z predaja pri tej istej prirážke (k25 R2) */}
            {s.prvaVModule && !jedenModul && s.polozky[0] && (
              <MarzaSkupiny prirazka={prirazkaSkupiny(skupiny.filter((x) => x.modulKod === s.modulKod).flatMap((x) => x.polozky))} />
            )}
          </RiadokSkupiny>
          {s.polozky.map((p) => {
            const udaje = udajeRiadku(p)
            // úzky box: dodávateľ a platnosť ceny pod názvom (stĺpce Dodávateľ a Platí od sú skryté)
            const uzke = [p.dodavatel?.nazov, p.cena ? `cena platí od ${fd(p.cena.platnostOd)}` : null, p.buducaCena ? `nová od ${fd(p.buducaCena.platnostOd)}` : null].filter((x): x is string => !!x)
            const vybrana = vybrane.has(p.id)
            return (
              <tr
                key={p.id}
                data-polozka={p.id}
                onClick={(e) => klikRiadku(e, () => onOtvor(p))}
                className={cx(TABULKA.riadok, 'group cursor-pointer', vybrana ? TABULKA.vybrany : 'hover:bg-pas')}
              >
                {upravy && (
                  <td className={cx(VYBER, 'py-1', plochaLepkavej(vybrana))}>
                    <ZaskrtnutiePolozky p={p} vybrana={vybrana} onVyber={onVyber} />
                  </td>
                )}
                <th scope="row" className={cx(nazovStlpca(upravy), 'py-2.5 text-left align-middle font-normal', plochaLepkavej(vybrana))}>
                  <span className="flex items-center gap-3">
                    {sObrazkami &&
                      (p.obrazok ? (
                        <NahladObrazka obrazok={p.obrazok} className="size-10 shrink-0 rounded-lg" />
                      ) : (
                        <span aria-hidden="true" className="size-10 shrink-0" />
                      ))}
                    <span className="block min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onOtvor(p)}
                          className={cx('rounded-md text-left text-[15px] font-bold leading-5 underline-offset-2 hover:underline', p.aktivna ? 'text-ink' : 'text-ink-2')}
                        >
                          {p.nazov}
                        </button>
                        <Stitky p={p} />
                      </span>
                      {udaje.length > 0 && <span className="mt-0.5 block text-[13px] font-medium leading-5 text-ink-2">{udaje.join(' · ')}</span>}
                      {p.rezim !== 'bezCeny' && p.predajMj !== null && (
                        <span className={cx('mt-0.5 block text-[13px] font-medium leading-5 text-ink-2', PREDAJ_UZKEHO)} data-rz="predaj-uzky">
                          predaj <span className="font-bold text-ink num">{cenaMj(p.predajMj)}</span> / {mjL(p.mj)}
                        </span>
                      )}
                      {uzke.length > 0 && (
                        <span className={cx('mt-0.5 block text-[13px] font-medium leading-5 text-ink-2', UDAJE_UZKEHO)} data-rz="dodavatel-a-platnost">
                          {uzke.join(' · ')}
                        </span>
                      )}
                    </span>
                  </span>
                </th>
                <td className={cx(BUNKA, 'text-ink-2')}>{mjL(p.mj)}</td>
                <td className={cx(BUNKA, TABULKA.cislo)}>
                  {p.rezim === 'bezCeny' ? <span className="text-ink-2">—</span> : cenaMj(p.nakupMj)}
                  {p.cena?.cennikovaCena && (
                    <span className="block text-[13px] font-medium text-ink-2">
                      cenník {cenaMj(p.cena.cennikovaCena)}
                      {textRabatu(p.cena.rabat) && ` ${textRabatu(p.cena.rabat)}`}
                    </span>
                  )}
                </td>
                <td className="px-4 py-1 text-right align-middle @max-[960px]:pr-5">
                  <Predaj p={p} upravy={upravy} onOtvor={onOtvor} />
                </td>
                <td className={cx(BUNKA, STLPCE_SIROKEHO, 'max-w-40 truncate')}>{p.dodavatel?.nazov ?? <span className="text-ink-2">—</span>}</td>
                <td className={cx(POSLEDNA, STLPCE_SIROKEHO, 'whitespace-nowrap num')}>
                  {p.cena ? fd(p.cena.platnostOd) : <span className="text-ink-2">—</span>}
                  {p.buducaCena && <span className="block text-[13px] font-medium text-ink-2">nová od {fd(p.buducaCena.platnostOd)}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
        )
      })}
    </table>
  )
}
