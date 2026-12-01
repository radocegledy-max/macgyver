'use client'

import { Fragment, useId, useState, type FormEvent } from 'react'
import type { Cislo } from '@/lib/kalkulacia'
import { eur, fd, mjL, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { detailPolozkyCennika, novaCenaPolozky, upravPolozkuCennika, vratZmenuCennika } from '@/lib/sprava/akcie'
import type { CenaPolozkyCennika, DetailPolozkyCennika, DphCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { textMarze } from '@/components/sprava/ceny/marza'
import { BoxTabulky } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import {
  cenaSDphFormulara,
  chybaPrirazky,
  chybyCeny,
  dovetokCenySDph,
  formularPrirazky,
  jeCenaPrikladu,
  maVlastnuPrirazku,
  nahladCeny,
  obeCeny,
  podielPrirazky,
  poleHlaskyServera,
  prazdnaCena,
  predajPolozkyCennika,
  textVratenia,
  vetaRozpracovanych,
  vstupCeny,
  vstupPrirazky,
  zmenenaPrirazka,
  type ChybyFormulara,
  type DruhCeny,
  type FormularCeny,
  type FormularPrirazky,
} from './formular'
import { PoleCennika, PoleDatumuCennika } from './polia'
import { cenaMj, textPrirazky, textRabatu, textZdroja } from './stav'

/** Štítok stĺpca histórie cien (hlavička `hlavicka`, 11 px / 800 verzálkami). */
const STITOK = 'border-b border-line bg-hlavicka stitok-stlpca py-2 align-middle font-extrabold text-ink-2'

/**
 * „Vrátiť“ po uložení ceny alebo prirážky (kolo k23 b-B4): vráti dávku a panel dostane položku znova zo servera. Bez
 * potvrdenia – klik platí hneď.
 */
async function vratDavku(davka: string, id: string, co: 'cena' | 'prirazka'): Promise<{ hlasenie: Hlasenie; polozka: DetailPolozkyCennika | null }> {
  const v = await vratZmenuCennika(davka)
  if (!v.ok) return { hlasenie: { druh: 'chyba', text: v.sprava }, polozka: null }
  const p = await detailPolozkyCennika(id)
  return { hlasenie: { druh: 'ok', text: textVratenia(v, co) }, polozka: p.ok ? p.polozka : null }
}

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
  const vlastna = maVlastnuPrirazku(p.cena, p) && p.vlastnaPrirazka != null ? p.vlastnaPrirazka : null
  // predaj = cenníková cena (prirážku nemá) – nie pri konfigurátore s cenou z cenníka ako nákupom (k25 R3, fáza C)
  const predajZoZoznamu = p.rezim === 'list' && !p.cennikAkoNakup
  // marža z predaja pri prirážke (k25 R2)
  const marza = predajZoZoznamu ? null : textMarze(vlastna ?? p.prirazka)
  return (
    <div className={cx('rounded-card bg-card px-[18px] py-4 ramik', className)} data-rz="suhrn-ceny">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-[13px] font-medium text-ink-2">
            <span data-rz="popis-predaja">
              {predajZoZoznamu
                ? 'Predaj / MJ = cenníková cena'
                : vlastna !== null
                  ? `Predaj / MJ – vlastná prirážka ${textPrirazky(vlastna)}`
                  : `Predaj / MJ pri prirážke ${textPrirazky(p.prirazka)}`}
            </span>
            {marza && <span data-rz="marza-predaja"> · {marza}</span>}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[28px] font-extrabold leading-9 tracking-[-0.01em] num">
            <span>
              {cenaMj(p.predajMj)}
              <span className="ml-1 text-base font-semibold text-ink-2">/ {mjL(p.mj)}</span>
            </span>
            {/* cena z ukážky konfigurátora (kolo k17 K4) – Admin ju má overiť */}
            {jeCenaPrikladu(p.cena) && (
              <Chip tone="estimate" className="tracking-normal" data-rz="stitok-priklad">
                príklad – overte
              </Chip>
            )}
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

/** Budúca cena vetou – peniaze na 2 miesta („nákup 216,39 €“, nie „216,3920 €“ – kolo k24 b-B5). */
function BuducaCena({ p, c }: { p: PolozkaCennika; c: CenaPolozkyCennika }) {
  const predaj = predajPolozkyCennika(c, p)
  return (
    <p className="mt-3 border-t border-line-2 pt-3 text-[13px] font-medium text-ink-2" data-rz="buduca-cena-polozky">
      Od <span className="font-semibold text-ink num">{fd(c.platnostOd)}</span> platí nová cena: nákup <span className="num">{eur(predaj.nakupMj)}</span>, predaj{' '}
      <span className="font-semibold text-ink num">{eur(predaj.predajMj)}</span>.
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
  /** vlastná prirážka položky (konfigurátor s predajom z cenníka) – nový nákup ju zachová; null / chýba = konfigurátora */
  vlastnaPrirazka?: Cislo | null
  fokus?: boolean
  /** doterajšie ceny ako zástupný text polí */
  predosla?: { nakupMj: Cislo | null; cennikovaCena: Cislo | null }
  /** zdroj ceny (iba nová cena existujúcej položky) */
  bezZdroja?: boolean
  /** predvolený rabat dodávateľa položky (nápoveda pri rabate) */
  rabatDodavatela?: { nazov: string; rabat: Cislo } | null
  /** sadzba DPH a nastavenie firmy (k25 R1) – prepínač „bez DPH / s DPH“; null / chýba = bez prepínača */
  dph?: DphCennika | null
  /** konfigurátor berie cenu z cenníka dodávateľa ako nákup (k25 R3) – náhľad predaja ako v zákazke */
  cennikAkoNakup?: boolean
}

const DPH_VOLBY = [
  { value: 'bez', label: 'bez DPH' },
  { value: 's', label: 's DPH' },
] as const

/**
 * Polia ceny: druh (nákup / cenník a rabat), pri Admine „bez DPH / s DPH“ (k25 R1 – predvolené podľa Nastavení), suma,
 * rabat, platnosť od, zdroj a náhľad predaja (engine). Pri cene s DPH veta „4,10 € s DPH = 3,33 € bez DPH …“ – uloží sa
 * cena bez DPH.
 */
export function PoliaCeny({ f, zmen, chyby, mj, prirazka, vlastnaPrirazka = null, fokus = false, predosla, bezZdroja = false, rabatDodavatela = null, dph = null, cennikAkoNakup = false }: PoliaCenyProps) {
  const sadzba = dph?.sadzba ?? null
  const nahlad = prirazka === null ? null : nahladCeny(f, prirazka, vlastnaPrirazka, sadzba, cennikAkoNakup)
  // cenník − rabat je nákup a predaj má prirážku (k25 R3) – veta ako pri nákupe, s nákupom po rabate
  const akoNakup = cennikAkoNakup && f.druh === 'cennik'
  const sDph = dph ? cenaSDphFormulara(f, sadzba) : null
  const naMj = mj.trim() ? mjL(mj) : 'MJ'
  const zDph = dph && f.sDph ? ' s DPH' : ''
  const zastupny = (x: Cislo | null | undefined) => (x ? cenaMj(x).replace(/\s€$/, '') : '0,00')
  const marza = nahlad && (f.druh === 'nakup' || akoNakup) ? textMarze(vlastnaPrirazka ?? prirazka) : null
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        <Segmented label="Druh ceny" value={f.druh} onChange={(druh) => zmen({ druh })} options={DRUHY} className="flex-[2_1_16rem]" />
        {dph && (
          <Segmented
            label={f.druh === 'cennik' ? 'Cenníková cena je' : 'Nákup je'}
            value={f.sDph ? 's' : 'bez'}
            onChange={(x) => zmen({ sDph: x === 's' })}
            options={DPH_VOLBY}
            className="flex-[1_1_11rem]"
          />
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {f.druh === 'nakup' ? (
          <PoleCennika
            popis={`Nákup${zDph} / ${naMj}`}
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
              popis={`Cenníková cena${zDph} / ${naMj}`}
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
      {/* cena s DPH → uloží sa bez DPH (k25 R1) */}
      {sDph && sadzba !== null && (
        <p className="mt-2 text-[13px] font-medium text-ink-2" aria-live="polite" data-rz="veta-dph">
          <span className="font-bold text-ink num">{obeCeny(sDph)}</span> {dovetokCenySDph(sDph, sadzba)}
        </p>
      )}
      <p className="mt-2 min-h-5 text-[13px] font-medium text-ink-2" aria-live="polite">
        {nahlad && nahlad.predajMj !== null && prirazka !== null &&
          (akoNakup ? (
            <>
              Predaj bude <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span> – nákup je cenník po rabate{' '}
              <span className="num">{cenaMj(nahlad.nakupMj)}</span> a prirážka {textPrirazky(prirazka)}
              {marza ? ` · ${marza}` : ''}.
            </>
          ) : f.druh === 'cennik' ? (
            <>
              Predaj <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span> = cenníková cena, nákup po rabate{' '}
              <span className="num">{cenaMj(nahlad.nakupMj)}</span>.
            </>
          ) : (
            <>
              Predaj bude <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span>
              {vlastnaPrirazka !== null
                ? ` – vlastná prirážka ${textPrirazky(vlastnaPrirazka)} ostáva.${marza ? ` ${marza.replace(/^marža/, 'Marža z predaja')}.` : ''}`
                : ` pri prirážke ${textPrirazky(prirazka)}${marza ? ` · ${marza}` : ''}.`}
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
  /** sadzba DPH a predvolené „s DPH“ z Nastavení (k25 R1); null / chýba = bez prepínača DPH */
  dph?: DphCennika | null
}

/**
 * „Nová cena“ v paneli položky (Admin): nákup / MJ alebo cenníková cena s rabatom, bez DPH / s DPH (k25 R1 – predvolené
 * podľa Nastavení, uloží sa bez DPH), platnosť od (predvolene dnes) a popis zdroja. Pod poľami náhľad predaja pri
 * prirážke konfigurátora (engine). Uloženie = nový záznam histórie cien, staré sa neprepisujú. Enter v poli cenu uloží –
 * zmena ceny zo zoznamu sú dva kliky.
 */
export function NovaCena({ p, dnes, fokus, onUlozena, rabatDodavatela = null, dph = null }: NovaCenaProps) {
  // rabat: predvolený rabat dodávateľa, inak rabat platnej ceny
  const rabat = (x: PolozkaCennika) => rabatDodavatela?.rabat ?? x.cena?.rabat ?? null
  const [f, setF] = useState<FormularCeny>(() => prazdnaCena(dnes, p.rezim, rabat(p), dph?.sDph ?? false))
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
    // cena s DPH: obe ceny aj v hláške (k25 R1); ďalšia cena ostane v tom istom režime DPH
    const sDph = dph ? cenaSDphFormulara(f, dph.sadzba) : null
    setF(prazdnaCena(dnes, v.polozka.rezim, rabat(v.polozka), f.sDph))
    // koho sa týka a „Vrátiť“ (kolo k23 b-B4)
    const zakazky = vetaRozpracovanych(v.zakazky, true)
    const davka = v.davka
    setHlasenie({
      druh: 'ok',
      text: `${od > dnes ? `Nová cena je uložená a začne platiť ${fd(od)}.` : `Nová cena je uložená a platí od ${fd(od)}.`}${sDph ? ` ${obeCeny(sDph)}.` : ''}${zakazky ? ` ${zakazky}` : ''}`,
      akcia: davka
        ? {
            text: 'Vrátiť',
            onClick: async () => {
              setHlasenie({ druh: 'pracuje', text: 'Cena sa vracia…' })
              const x = await vratDavku(davka, p.id, 'cena')
              setHlasenie(x.hlasenie)
              if (x.polozka) {
                setF(prazdnaCena(dnes, x.polozka.rezim, rabat(x.polozka), f.sDph))
                onUlozena(x.polozka)
              }
            },
          }
        : undefined,
    })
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
        vlastnaPrirazka={p.vlastnaPrirazka ?? null}
        fokus={fokus}
        predosla={{ nakupMj: p.nakupMj, cennikovaCena: p.cena?.cennikovaCena ?? null }}
        rabatDodavatela={rabatDodavatela}
        dph={dph}
        cennikAkoNakup={p.cennikAkoNakup === true}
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

/** Predaj záznamu histórie pri dnešnej prirážke konfigurátora, pri vlastnej prirážke položky ňou (engine). */
function predajZaznamu(c: CenaPolozkyCennika, p: PolozkaCennika) {
  return predajPolozkyCennika(c, p)
}

export type HistoriaCienProps = {
  p: PolozkaCennika
  /** celá história (najnovšia prvá); null = ešte sa načítava */
  ceny: readonly CenaPolozkyCennika[] | null
  dnes: string
}

/**
 * História cien položky: dátum platnosti, nákup, cenník a rabat, predaj (pri dnešnej prirážke konfigurátora, pri
 * vlastnej prirážke položky ňou), zdroj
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
                const v = predajZaznamu(c, p)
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

export type PrirazkaPolozkyProps = {
  p: PolozkaCennika
  onUlozena: (p: DetailPolozkyCennika) => void
}

/**
 * Pole **„Prirážka“** položky v konfigurátore s predajom z cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1 bod 11,
 * iba Admin): podľa konfigurátora (10 %) alebo vlastná [38] %. Ukladá sa s položkou (`upravPolozkuCennika` s verziou
 * riadku – audit a súbeh ako ostatné polia); nová nákupná cena prirážku zachová sama. Náhľad predaja pri platnej cene.
 */
export function PrirazkaPolozky({ p, onUlozena }: PrirazkaPolozkyProps) {
  const id = useId()
  const [f, setF] = useState<FormularPrirazky>(() => formularPrirazky(p))
  const [chyba, setChyba] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmenene = zmenenaPrirazka(f, p)
  const pracuje = hlasenie?.druh === 'pracuje'
  // nedotknuté pole (zaokrúhlený text uloženej prirážky) = uložená prirážka v plnej presnosti – náhľad je dnešná cena
  const podiel = f.vlastna && !zmenene && p.vlastnaPrirazka != null ? p.vlastnaPrirazka : podielPrirazky(f)
  const nahlad = predajPolozkyCennika(p.cena, { prirazka: p.prirazka, vlastnaPrirazka: f.vlastna ? podiel : null })
  const zmen = (x: FormularPrirazky) => {
    setF(x)
    setChyba(null)
    setHlasenie(null)
  }
  const uloz = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formular = e.currentTarget
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const ch = chybaPrirazky(f)
    if (ch) {
      setChyba(ch)
      requestAnimationFrame(() => formular.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa prirážka…' })
    const v = await upravPolozkuCennika(p.id, { vlastnaPrirazka: vstupPrirazky(f) }, p.verziaRiadku)
    if (!v.ok) {
      if (v.pole === 'vlastnaPrirazka') {
        setChyba(v.sprava)
        return setHlasenie(null)
      }
      return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    setF(formularPrirazky(v.polozka))
    const davka = v.davka
    setHlasenie({
      druh: 'ok',
      text: v.polozka.vlastnaPrirazka == null ? 'Prirážka je uložená – položka sa ráta prirážkou konfigurátora.' : `Prirážka je uložená – vlastná ${textPrirazky(v.polozka.vlastnaPrirazka)}.`,
      // „Vrátiť“ (kolo k23 b-B4)
      akcia: davka
        ? {
            text: 'Vrátiť',
            onClick: async () => {
              setHlasenie({ druh: 'pracuje', text: 'Prirážka sa vracia…' })
              const x = await vratDavku(davka, p.id, 'prirazka')
              setHlasenie(x.hlasenie)
              if (x.polozka) {
                setF(formularPrirazky(x.polozka))
                onUlozena(x.polozka)
              }
            },
          }
        : undefined,
    })
    onUlozena(v.polozka)
  }
  const bezNakupu = p.rezim === 'list' || p.cena === null || p.cena.nakupMj === null
  return (
    <form noValidate onSubmit={uloz} aria-labelledby={`${id}-n`} className="mt-3 rounded-card bg-card px-[18px] py-3.5 ramik" data-rz="prirazka-polozky">
      <p id={`${id}-n`} className="text-sm font-bold text-ink">
        Prirážka
      </p>
      <Segmented
        label="Prirážka položky"
        value={f.vlastna ? 'vlastna' : 'konfigurator'}
        onChange={(x) => zmen({ vlastna: x === 'vlastna', percento: x === 'vlastna' && f.percento === '' ? prirazkaVPoli(p.prirazka) : f.percento })}
        options={[
          { value: 'konfigurator', label: `Podľa konfigurátora (${textPrirazky(p.prirazka)})` },
          { value: 'vlastna', label: 'Vlastná' },
        ]}
        className="mt-2"
      />
      {f.vlastna && (
        <PoleCennika
          popis="Vlastná prirážka"
          jednotka="%"
          inputMode="decimal"
          value={f.percento}
          onChange={(e) => zmen({ ...f, percento: e.currentTarget.value })}
          chyba={chyba ?? undefined}
          napoveda="Predaj = nákup × (1 + prirážka). Nová nákupná cena ju zachová, zmena prirážky konfigurátora ju nezmení."
          // úzke je iba pole – nápoveda pod ním ide na šírku formulára
          className="mt-3 [&>.relative]:sm:max-w-56"
          data-rz="vlastna-prirazka"
        />
      )}
      {!f.vlastna && chyba && <p className="mt-2 text-sm font-semibold text-error">{chyba}</p>}
      <p className="mt-2 min-h-5 text-[13px] font-medium text-ink-2" aria-live="polite" data-rz="nahlad-prirazky">
        {bezNakupu ? (
          'Položka má cenníkovú cenu alebo nemá nákup – predaj sa ráta bez prirážky položky.'
        ) : nahlad.predajMj !== null ? (
          <>
            Predaj / {mjL(p.mj)} bude <span className="font-semibold text-ink num">{cenaMj(nahlad.predajMj)}</span>
            {/* marža z predaja pri prirážke naživo (k25 R2) */}
            {f.vlastna
              ? podiel !== null
                ? ` – vlastná prirážka ${textPrirazky(podiel)} · ${textMarze(podiel) ?? ''}.`
                : '.'
              : ` – prirážka konfigurátora ${textPrirazky(p.prirazka)} · ${textMarze(p.prirazka) ?? ''}; jej zmena v Správe ho prepočíta.`}
          </>
        ) : null}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button type="submit" variant="secondary" size="md" disabled={pracuje || !zmenene} data-rz="ulozit-prirazku">
          Uložiť prirážku
        </Button>
        {zmenene && (
          <Button variant="quiet" size="md" onClick={() => zmen(formularPrirazky(p))}>
            Vrátiť
          </Button>
        )}
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}
