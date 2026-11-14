'use client'

import { Fragment, useState, type FormEvent } from 'react'
import { predajCennika } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { fd, mjL, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { novaCenaPolozky } from '@/lib/sprava/akcie'
import type { CenaPolozkyCennika, DetailPolozkyCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { BoxTabulky } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { chybyCeny, nahladCeny, poleHlaskyServera, prazdnaCena, vstupCeny, type ChybyFormulara, type DruhCeny, type FormularCeny } from './formular'
import { PoleCennika, PoleDatumuCennika } from './polia'
import { cenaMj, textPrirazky, textRabatu, textZdroja } from './stav'

/** Štítok stĺpca histórie cien (hlavička `hlavicka`, 11 px / 800 verzálkami). */
const STITOK = 'border-b border-line bg-hlavicka stitok-stlpca py-2 align-middle font-extrabold text-ink-2'

/** Polia formulára novej ceny (chyba servera k nim patrí pri poli). */
const POLIA_CENY: ReadonlySet<string> = new Set(['nakupMj', 'cennikovaCena', 'rabat', 'platnostOd', 'zdrojPopis'])

/** Súhrn platnej ceny: predaj veľkým písmom, pod ním nákup, cenník s rabatom a odkedy platí; bez ceny výrazne. */
export function SuhrnCeny({ p, className }: { p: PolozkaCennika; className?: string }) {
  if (p.cena === null || p.rezim === 'bezCeny') {
    return (
      <div className={cx('rounded-card bg-card px-[18px] py-4 ramik', className)} data-rz="suhrn-ceny">
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
          <Chip tone="upozornenie">bez ceny</Chip>
          <span className="text-ink-2">Konfigurátor ju ponúkne bez ceny – rozpočtár by ju musel doplniť ručne.</span>
        </p>
        {p.buducaCena && <BuducaCena p={p} c={p.buducaCena} />}
      </div>
    )
  }
  return (
    <div className={cx('rounded-card bg-card px-[18px] py-4 ramik', className)} data-rz="suhrn-ceny">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-[13px] font-medium text-ink-2">{p.rezim === 'list' ? 'Predaj / MJ = cenníková cena' : `Predaj / MJ pri prirážke ${textPrirazky(p.prirazka)}`}</p>
          <p className="mt-0.5 text-[28px] font-extrabold leading-9 tracking-[-0.01em] num">
            {cenaMj(p.predajMj)}
            <span className="ml-1 text-base font-semibold text-ink-2">/ {mjL(p.mj)}</span>
          </p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-[13px]">
          <dt className="font-medium text-ink-2">Nákup / MJ</dt>
          <dd className="text-right font-bold num">{cenaMj(p.nakupMj)}</dd>
          {p.cena.cennikovaCena && (
            <>
              <dt className="font-medium text-ink-2">Cenník {textRabatu(p.cena.rabat) && <span>· rabat {textRabatu(p.cena.rabat).replace('−', '')}</span>}</dt>
              <dd className="text-right font-bold num">{cenaMj(p.cena.cennikovaCena)}</dd>
            </>
          )}
          <dt className="font-medium text-ink-2">Platí od</dt>
          <dd className="text-right font-bold num">{fd(p.cena.platnostOd)}</dd>
        </dl>
      </div>
      {p.buducaCena && <BuducaCena p={p} c={p.buducaCena} />}
    </div>
  )
}

function BuducaCena({ p, c }: { p: PolozkaCennika; c: CenaPolozkyCennika }) {
  const predaj = predajCennika(c, p.prirazka)
  return (
    <p className="mt-3 border-t border-line-2 pt-3 text-[13px] font-medium text-ink-2">
      Od <span className="font-semibold text-ink num">{fd(c.platnostOd)}</span> platí nová cena: nákup <span className="num">{cenaMj(predaj.nakupMj)}</span>, predaj{' '}
      <span className="font-semibold text-ink num">{cenaMj(predaj.predajMj)}</span>.
    </p>
  )
}

const DRUHY = [
  { value: 'nakup', label: 'Nákup / MJ' },
  { value: 'cennik', label: 'Cenník a rabat' },
] as const satisfies readonly { value: DruhCeny; label: string }[]

export type PoliaCenyProps = {
  f: FormularCeny
  zmen: (zmena: Partial<FormularCeny>) => void
  chyby: ChybyFormulara
  mj: string
  /** prirážka konfigurátora na náhľad predaja; null = bez náhľadu */
  prirazka: Cislo | null
  fokus?: boolean
  /** doterajšie ceny ako zástupný text polí */
  predosla?: { nakupMj: Cislo | null; cennikovaCena: Cislo | null }
  /** zdroj ceny (iba nová cena existujúcej položky) */
  bezZdroja?: boolean
  /** predvolený rabat dodávateľa položky (nápoveda pri rabate) */
  rabatDodavatela?: { nazov: string; rabat: Cislo } | null
}

/** Polia ceny: druh (nákup / cenník a rabat), suma, rabat, platnosť od, zdroj a náhľad predaja (engine). */
export function PoliaCeny({ f, zmen, chyby, mj, prirazka, fokus = false, predosla, bezZdroja = false, rabatDodavatela = null }: PoliaCenyProps) {
  const nahlad = prirazka === null ? null : nahladCeny(f, prirazka)
  const naMj = mj.trim() ? mjL(mj) : 'MJ'
  const zastupny = (x: Cislo | null | undefined) => (x ? cenaMj(x).replace(/\s€$/, '') : '0,00')
  return (
    <>
      <Segmented label="Druh ceny" value={f.druh} onChange={(druh) => zmen({ druh })} options={DRUHY} className="mt-2" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {f.druh === 'nakup' ? (
          <PoleCennika
            popis={`Nákup / ${naMj}`}
            jednotka="€"
            inputMode="decimal"
            placeholder={zastupny(predosla?.nakupMj)}
            value={f.nakupMj}
            onChange={(e) => zmen({ nakupMj: e.currentTarget.value })}
            chyba={chyby.nakupMj}
            data-autofocus={fokus ? '' : undefined}
            className="sm:col-span-2"
          />
        ) : (
          <>
            <PoleCennika
              popis={`Cenníková cena / ${naMj}`}
              jednotka="€"
              inputMode="decimal"
              placeholder={zastupny(predosla?.cennikovaCena)}
              value={f.cennikovaCena}
              onChange={(e) => zmen({ cennikovaCena: e.currentTarget.value })}
              chyba={chyby.cennikovaCena}
              data-autofocus={fokus ? '' : undefined}
            />
            <PoleCennika
              popis="Rabat"
              jednotka="%"
              inputMode="decimal"
              placeholder="0"
              value={f.rabat}
              onChange={(e) => zmen({ rabat: e.currentTarget.value })}
              chyba={chyby.rabat}
              napoveda={rabatDodavatela ? `Predvolený rabat dodávateľa ${rabatDodavatela.nazov}: ${prirazkaVPoli(rabatDodavatela.rabat)} %.` : undefined}
            />
          </>
        )}
        <PoleDatumuCennika popis="Platí od" value={f.platnostOd} onChange={(platnostOd) => zmen({ platnostOd })} chyba={chyby.platnostOd} />
        {!bezZdroja && (
          <PoleCennika
            popis="Zdroj (nepovinné)"
            placeholder="napr. cenník 2027"
            value={f.zdrojPopis}
            onChange={(e) => zmen({ zdrojPopis: e.currentTarget.value })}
            chyba={chyby.zdrojPopis}
          />
        )}
      </div>
      <p className="mt-2 min-h-5 text-[13px] font-medium text-ink-2" aria-live="polite">
        {nahlad && nahlad.predajMj !== null && prirazka !== null &&
          (f.druh === 'cennik' ? (
            <>
              Predaj <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span> = cenníková cena, nákup po rabate{' '}
              <span className="num">{cenaMj(nahlad.nakupMj)}</span>.
            </>
          ) : (
            <>
              Predaj bude <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span> pri prirážke {textPrirazky(prirazka)}.
            </>
          ))}
      </p>
    </>
  )
}


export type NovaCenaProps = {
  p: PolozkaCennika
  dnes: string
  /** predvolený rabat dodávateľa položky (Ceny a prirážky) – predvyplní rabat; null = posledný rabat položky */
  rabatDodavatela?: { nazov: string; rabat: Cislo } | null
  /** focus do poľa ceny pri otvorení panela (klik na cenu v zozname) */
  fokus: boolean
  onUlozena: (p: DetailPolozkyCennika) => void
}

/**
 * „Nová cena“ v paneli položky (Admin): nákup / MJ alebo cenníková cena s rabatom, platnosť od (predvolene dnes)
 * a popis zdroja. Pod poľami náhľad predaja pri prirážke konfigurátora (engine). Uloženie = nový záznam histórie
 * cien, staré sa neprepisujú. Enter v poli cenu uloží – zmena ceny zo zoznamu sú dva kliky.
 */
export function NovaCena({ p, dnes, fokus, onUlozena, rabatDodavatela = null }: NovaCenaProps) {
  // rabat: predvolený rabat dodávateľa, inak rabat platnej ceny
  const rabat = (x: PolozkaCennika) => rabatDodavatela?.rabat ?? x.cena?.rabat ?? null
  const [f, setF] = useState<FormularCeny>(() => prazdnaCena(dnes, p.rezim, rabat(p)))
  const [chyby, setChyby] = useState<ChybyFormulara>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const zmen = (zmena: Partial<FormularCeny>) => {
    setF((x) => ({ ...x, ...zmena }))
    setChyby({})
  }

  const uloz = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formular = e.currentTarget
    const ch = chybyCeny(f)
    if (Object.keys(ch).length > 0) {
      setChyby(ch)
      requestAnimationFrame(() => formular.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa nová cena…' })
    const v = await novaCenaPolozky(p.id, vstupCeny(f))
    if (!v.ok) {
      // pole z odpovede je pole novej ceny (`nakupMj` …); staršia odpoveď bez neho podľa textu (`cena.nakupMj`)
      const pole = v.pole ?? poleHlaskyServera(v.sprava)?.replace(/^cena\./, '')
      if (pole && POLIA_CENY.has(pole)) {
        setChyby({ [pole]: v.sprava })
        setHlasenie(null)
      } else setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    const od = f.platnostOd || dnes
    setF(prazdnaCena(dnes, v.polozka.rezim, rabat(v.polozka)))
    setHlasenie({ druh: 'ok', text: od > dnes ? `Nová cena je uložená a začne platiť ${fd(od)}.` : `Nová cena je uložená a platí od ${fd(od)}.` })
    onUlozena(v.polozka)
  }

  return (
    <form noValidate onSubmit={uloz} aria-label="Nová cena" className="mt-1 pb-2" data-rz="nova-cena">
      <PoliaCeny
        f={f}
        zmen={zmen}
        chyby={chyby}
        mj={p.mj}
        prirazka={p.prirazka}
        fokus={fokus}
        predosla={{ nakupMj: p.nakupMj, cennikovaCena: p.cena?.cennikovaCena ?? null }}
        rabatDodavatela={rabatDodavatela}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button type="submit" size="md" disabled={pracuje}>
          Uložiť cenu
        </Button>
        <span className="text-[13px] font-medium text-ink-2">Doterajšie ceny ostanú v histórii.</span>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}

/** Predaj záznamu histórie pri dnešnej prirážke konfigurátora (engine). */
function predajZaznamu(c: CenaPolozkyCennika, prirazka: Cislo) {
  return predajCennika(c, prirazka)
}

export type HistoriaCienProps = {
  p: PolozkaCennika
  /** celá história (najnovšia prvá); null = ešte sa načítava */
  ceny: readonly CenaPolozkyCennika[] | null
  dnes: string
}

/**
 * História cien položky: dátum platnosti, nákup, cenník a rabat, predaj (pri dnešnej prirážke konfigurátora), zdroj
 * a kto. Najnovšia hore, platná zvýraznená, budúca označená. Na úzkom paneli sa tabuľka posúva vodorovne.
 */
export function HistoriaCien({ p, ceny, dnes }: HistoriaCienProps) {
  return (
    <section aria-label="História cien" className="pb-2" data-rz="historia-cien">
      {ceny === null ? (
        <p role="status" className="mt-1 text-[13px] font-medium text-ink-2">
          Načítava sa história cien…
        </p>
      ) : ceny.length === 0 ? (
        <p className="mt-1 text-[13px] font-medium text-ink-2">Položka zatiaľ nemá žiadnu cenu.</p>
      ) : (
        // zdroj a autor ceny sú druhý riadok záznamu cez celú šírku – tabuľka sa zmestí do panela (432 px) aj na mobil
        <BoxTabulky nazov="Tabuľka histórie cien" minSirka={340} className="mt-1">
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">História cien, najnovšia hore; platná cena je označená</caption>
            <thead>
              <tr className="whitespace-nowrap">
                <th scope="col" className={cx(STITOK, 'pl-3.5 pr-2')}>
                  Platí od
                </th>
                <th scope="col" className={cx(STITOK, 'px-2 text-right')}>
                  Nákup
                </th>
                <th scope="col" className={cx(STITOK, 'px-2 text-right')}>
                  Cenník · rabat
                </th>
                <th scope="col" className={cx(STITOK, 'pl-2 pr-3.5 text-right')}>
                  Predaj
                </th>
              </tr>
            </thead>
            <tbody>
              {ceny.map((c) => {
                const platna = p.cena?.id === c.id
                const buduca = c.platnostOd > dnes
                const v = predajZaznamu(c, p.prirazka)
                return (
                  <Fragment key={c.id}>
                    <tr data-cena={c.id} data-platna={platna || undefined} className={cx('border-t border-line-2 [tbody>&:first-child]:border-t-0', platna && 'bg-vybrany')}>
                      <td className="whitespace-nowrap py-2.5 pl-3.5 pr-2 align-top num">
                        <span className={cx('block', platna ? 'font-extrabold' : 'font-semibold')}>{fd(c.platnostOd)}</span>
                        {platna && <span className="text-xs font-extrabold text-accent-ink">platí teraz</span>}
                        {buduca && <span className="text-xs font-bold text-ink-2">začne platiť</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right align-top num">{cenaMj(v.nakupMj)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right align-top num">
                        {c.cennikovaCena ? cenaMj(c.cennikovaCena) : '—'}
                        {textRabatu(c.rabat) && <span className="block text-xs font-medium text-ink-2">{textRabatu(c.rabat)}</span>}
                      </td>
                      <td className={cx('whitespace-nowrap py-2.5 pl-2 pr-3.5 text-right align-top num', platna ? 'font-extrabold' : 'font-semibold')}>{cenaMj(v.predajMj)}</td>
                    </tr>
                    <tr data-zdroj-ceny={c.id} className={cx(platna && 'bg-vybrany')}>
                      <td colSpan={4} className="px-3.5 pb-2.5 pt-0 text-[13px] font-medium text-ink-2">
                        <span className="sr-only">Zdroj a kto: </span>
                        <span className="text-ink wrap-anywhere">{textZdroja(c)}</span> · {c.vytvoril ?? 'systém'}
                      </td>
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </BoxTabulky>
      )}
    </section>
  )
}
