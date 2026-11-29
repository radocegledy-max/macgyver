'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { BoxTabulky, PrazdnySpravy, TABULKA } from '@/components/sprava/prvky'
import { buttonClass } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { PoleDatumu } from '@/components/ui/PoleDatumu'
import { TRASY } from '@/lib/moduly'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { FiltreHistorie, Strana, ZaznamHistorie } from '@/lib/sprava/typy'
import { adresaHistorie, dostupneDruhy, jeFiltrovane, riadokHistorie, textStrany, type FilterHistorieVAdrese, type RiadokHistorie } from './popisy'

/** Filter histórie v adrese (`?zakazka=…&kto=…&druh=…&od=…&do=…&strana=…`). */
export type VybranyFilter = FilterHistorieVAdrese

/** Bunka tabuľky histórie – viac riadkov textu, preto zarovnaná hore. */
const BUNKA = TABULKA.bunka.replace('align-middle', 'align-top')

/**
 * Stĺpce Kto a Zákazka iba v boxe od 900 px (kolo k20 C8 – pri 1 024 px okna by sa tabuľka useknula bez náznaku);
 * v užšom boxe je kto pod časom a zákazka pod tým, čo sa stalo (`V_UZKOM`). Box je `@container`.
 */
const STLPEC_SIROKEHO = 'hidden @min-[900px]:table-cell'
const V_UZKOM = '@min-[900px]:hidden'

/** Box poľa dátumu vo vzhľade polí (`Pole`): 44 px, rámik, chyba rámikom 2 px. */
const DATUM = 'min-h-11 rounded-xl bg-card pl-3.5 ramik-pola'

export type HistoriaZmienProps = {
  strana: Strana<ZaznamHistorie>
  filtre: FiltreHistorie
  /** mená entít (`entita:id` → názov) – dodávatelia na tejto strane */
  mena: Record<string, string>
  vybrane: VybranyFilter
}

/**
 * Správa · História zmien (Vzhľad B §4.7, iba Admin): AuditLog čitateľne v **tabuľke v boxe** – kedy, kto, zákazka, čo
 * sa stalo (ľudský popis, nie technický kľúč) a pole so starou → novou hodnotou. Filtre zákazka, kto a druh zmeny sú
 * v jednom riadku (polia 44 px), obdobie (od – do) pod „Viac filtrov“; všetky sú v adrese (server načíta stranu).
 * Stránkovanie Novšie / Staršie v pätke boxu. V užšom boxe tri stĺpce (Kedy s kto, Čo so zákazkou, Zmena); na
 * mobile sa tabuľka posúva vo vlastnom boxe s naznačeným pokračovaním vpravo.
 */
export function HistoriaZmien({ strana, filtre, mena, vybrane }: HistoriaZmienProps) {
  const id = useId()
  const router = useRouter()
  const cesta = usePathname()
  const [nacitava, startTransition] = useTransition()
  const riadky = useMemo(() => strana.polozky.map((z) => riadokHistorie(z, mena)), [strana.polozky, mena])
  const druhy = useMemo(() => dostupneDruhy(filtre.operacie), [filtre.operacie])
  const filtrovane = jeFiltrovane(vybrane)
  const [viac, setViac] = useState(Boolean(vybrane.od || vybrane.do))

  // naposledy požadované filtre: dve zmeny tesne po sebe (Od, Tab, Do) – druhá nesmie vyjsť z adresy pred prvou,
  // kým server prvú ešte nevykreslil (inak by „Do“ zahodilo práve zadané „Od“)
  const pozadovane = useRef(vybrane)
  useEffect(() => {
    pozadovane.current = vybrane
  }, [vybrane])
  const zmen = (zmena: Partial<VybranyFilter>) => {
    const novy = { ...pozadovane.current, ...zmena }
    pozadovane.current = novy
    startTransition(() => router.push(adresaHistorie(cesta, novy), { scroll: false }))
  }

  return (
    <>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('historia')}
        pod={
          <p className="mt-1.5 text-[13px] font-medium text-ink-2 num" data-rz="pocet-zaznamov">
            {textStrany(strana)}
          </p>
        }
      />

      <form role="search" aria-label="Filter histórie" className="mt-6" onSubmit={(e) => e.preventDefault()} data-rz="filtre-historie">
        <div className="flex flex-wrap items-end gap-3">
          <VyberPola
            popis={<span className="sr-only">Zákazka</span>}
            value={vybrane.zakazka}
            onChange={(e) => zmen({ zakazka: e.currentTarget.value })}
            className="w-full sm:w-auto sm:flex-[1.4_1_14rem]"
          >
            <option value="">Všetky zákazky</option>
            <option value="mimo">Mimo zákaziek (Správa)</option>
            {/* záznamy zákaziek, ktoré už neexistujú – nie medzi zmenami Správy; iba keď nejaké sú (fáza C k21) */}
            {(filtre.zmazaneZakazky || vybrane.zakazka === 'zmazane') && <option value="zmazane">Zmazané zákazky</option>}
            {filtre.zakazky.map((z) => (
              <option key={z.id} value={z.id}>
                {z.cislo ? `${z.cislo} · ${z.nazov}` : z.nazov}
              </option>
            ))}
          </VyberPola>
          <VyberPola popis={<span className="sr-only">Kto</span>} value={vybrane.kto} onChange={(e) => zmen({ kto: e.currentTarget.value })} className="w-full sm:w-auto sm:flex-[1_1_10rem]">
            <option value="">Všetci používatelia</option>
            {filtre.pouzivatelia.map((p) => (
              <option key={p.id} value={p.id}>
                {p.meno}
              </option>
            ))}
          </VyberPola>
          <VyberPola
            popis={<span className="sr-only">Druh zmeny</span>}
            value={vybrane.druh}
            onChange={(e) => zmen({ druh: e.currentTarget.value })}
            className="w-full sm:w-auto sm:flex-[1_1_12rem]"
          >
            <option value="">Všetky zmeny</option>
            {druhy.map((s) => (
              <optgroup key={s.skupina} label={s.skupina}>
                {s.druhy.map((d) => (
                  <option key={d.kluc} value={d.kluc}>
                    {d.nazov}
                  </option>
                ))}
              </optgroup>
            ))}
          </VyberPola>
          <span className="flex items-center gap-2">
            <button
              type="button"
              aria-expanded={viac}
              aria-controls={`${id}-viac`}
              onClick={() => setViac((v) => !v)}
              className={buttonClass({ variant: 'secondary', className: 'aria-expanded:bg-card-2' })}
            >
              Viac filtrov
              {(vybrane.od || vybrane.do) && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[10px] bg-accent-soft px-1.5 text-[11px] font-extrabold text-accent-ink num">
                  {(vybrane.od ? 1 : 0) + (vybrane.do ? 1 : 0)}
                </span>
              )}
              <Icon name="dole" size={16} className={cx('text-ink-2 transition-transform duration-200 motion-reduce:transition-none', viac && 'rotate-180')} />
            </button>
            {filtrovane && (
              <Link href={cesta} scroll={false} className={buttonClass({ variant: 'quiet' })}>
                Zrušiť filtre
              </Link>
            )}
          </span>
        </div>
        {viac && (
          <div id={`${id}-viac`} className="mt-3 flex flex-wrap items-start gap-3" data-rz="obdobie-historie">
            <div className="flex w-[calc(50%-6px)] flex-col gap-1.5 sm:w-48">
              <label htmlFor={`${id}-od`} className={TRIEDA_STITKU}>
                Od
              </label>
              <PoleDatumu
                id={`${id}-od`}
                value={vybrane.od}
                max={vybrane.do || undefined}
                onChange={(od) => zmen({ od })}
                className={DATUM}
                triedaChyby="shadow-[inset_0_0_0_2px_var(--color-error)]!"
                triedaPola="text-base"
                nazovKalendara="Vybrať začiatok obdobia v kalendári"
              />
            </div>
            <div className="flex w-[calc(50%-6px)] flex-col gap-1.5 sm:w-48">
              <label htmlFor={`${id}-do`} className={TRIEDA_STITKU}>
                Do
              </label>
              <PoleDatumu
                id={`${id}-do`}
                value={vybrane.do}
                min={vybrane.od || undefined}
                onChange={(hodnota) => zmen({ do: hodnota })}
                className={DATUM}
                triedaChyby="shadow-[inset_0_0_0_2px_var(--color-error)]!"
                triedaPola="text-base"
                nazovKalendara="Vybrať koniec obdobia v kalendári"
              />
            </div>
          </div>
        )}
      </form>

      <div aria-busy={nacitava || undefined} className={cx('mt-4 transition-opacity duration-150', nacitava && 'opacity-60')}>
        {riadky.length === 0 ? (
          <PrazdnySpravy
            nadpis={filtrovane ? 'Pre tento výber nie sú žiadne zmeny.' : 'Zatiaľ sa nič nezmenilo.'}
            text={filtrovane ? 'Skúste iné obdobie alebo zrušte niektorý filter.' : 'Každá zmena zákaziek, cenníka a Správy sa tu objaví s menom a časom.'}
          />
        ) : (
          <BoxTabulky
            nazov="Záznamy histórie"
            minSirka={560}
            // stĺpce Kto a Zákazka podľa šírky boxu (kolo k20 C8)
            className="@container"
            pata={
              strana.pocetStran > 1 ? (
                <nav aria-label="Stránkovanie histórie" className="flex w-full flex-wrap items-center gap-2">
                  {strana.strana > 1 && (
                    <Link href={adresaHistorie(cesta, vybrane, strana.strana - 1)} scroll={false} className={buttonClass({ variant: 'quiet' })}>
                      <Icon name="chevron" size={16} className="rotate-180" />
                      Novšie
                    </Link>
                  )}
                  <span className="px-2 text-[13px] font-semibold text-ink-2 num">
                    Strana {strana.strana} z {strana.pocetStran}
                  </span>
                  {strana.strana < strana.pocetStran && (
                    <Link href={adresaHistorie(cesta, vybrane, strana.strana + 1)} scroll={false} className={buttonClass({ variant: 'quiet', className: 'ml-auto' })}>
                      Staršie
                      <Icon name="chevron" size={16} />
                    </Link>
                  )}
                </nav>
              ) : undefined
            }
          >
            <table aria-label="Zmeny" className={TABULKA.tabulka}>
              <thead>
                <tr>
                  <th scope="col" className={cx(TABULKA.hlavicka, 'w-40')}>
                    Kedy
                  </th>
                  <th scope="col" className={cx(TABULKA.hlavicka, STLPEC_SIROKEHO, 'w-32')}>
                    Kto
                  </th>
                  <th scope="col" className={cx(TABULKA.hlavicka, STLPEC_SIROKEHO, 'w-40')}>
                    Zákazka
                  </th>
                  <th scope="col" className={cx(TABULKA.hlavicka, 'w-[30%]')}>
                    Čo
                  </th>
                  <th scope="col" className={TABULKA.hlavicka}>
                    Zmena
                  </th>
                </tr>
              </thead>
              <tbody>
                {riadky.map((r) => (
                  <RiadokZmeny key={r.id} r={r} />
                ))}
              </tbody>
            </table>
          </BoxTabulky>
        )}
      </div>

    </>
  )
}

/** Kto zmenu spravil (meno, zdroj „AI“, „späť“ / „znova“). */
function KtoZmeny({ r, className }: { r: RiadokHistorie; className?: string }) {
  return (
    <span className={cx('flex flex-wrap items-center gap-1.5 font-semibold', className)}>
      {r.kto}
      {r.zdroj && <Chip>{r.zdroj}</Chip>}
      {r.spatZnova && <Chip>{r.spatZnova}</Chip>}
    </span>
  )
}

/** Zákazka zmeny (odkaz), zmazaná zákazka tichým textom, zmena mimo zákaziek „Správa“. */
function ZakazkaZmeny({ r }: { r: RiadokHistorie }) {
  if (r.zakazka?.id)
    return (
      <Link href={TRASY.zakazka(r.zakazka.id)} className="font-semibold text-ink underline decoration-ramik-2 underline-offset-2 hover:decoration-ink">
        {r.zakazka.text}
      </Link>
    )
  return <span className="text-ink-2">{r.zakazka ? r.zakazka.text : 'Správa'}</span>
}

function RiadokZmeny({ r }: { r: RiadokHistorie }) {
  return (
    <tr data-zaznam={r.id} className={TABULKA.riadok}>
      <td className={cx(BUNKA, 'whitespace-nowrap text-[13px] font-semibold num')}>
        {r.kedy}
        {/* úzky box: kto pod časom */}
        <KtoZmeny r={r} className={cx('mt-1 whitespace-normal text-base', V_UZKOM)} />
      </td>
      <td className={cx(BUNKA, STLPEC_SIROKEHO)}>
        <KtoZmeny r={r} />
      </td>
      <td className={cx(BUNKA, STLPEC_SIROKEHO, '[overflow-wrap:anywhere]')}>
        <ZakazkaZmeny r={r} />
      </td>
      <td className={BUNKA}>
        <span className="block font-bold">{r.co}</span>
        {r.predmet && <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere]">{r.predmet}</span>}
        {/* úzky box: zákazka pod tým, čo sa stalo */}
        <span className={cx('mt-1 block text-[13px] [overflow-wrap:anywhere]', V_UZKOM)}>
          <ZakazkaZmeny r={r} />
        </span>
      </td>
      <td className={cx(BUNKA, '[overflow-wrap:anywhere]')}>
        {r.pole !== null && (
          <>
            <span className="block text-[13px] font-medium text-ink-2">{r.pole}</span>
            {/* bez starej hodnoty (pridaná časť, prvá podoba, prvá snímka ceny) iba nová – bez „— →“ (fáza C k21) */}
            {r.stara === null ? (
              <span className="block font-bold">{r.nova}</span>
            ) : (
              <span className="block">
                <span className="sr-only">z </span>
                <span className="text-ink-2">{r.stara}</span>
                <span aria-hidden="true" className="px-1.5 text-ink-2">
                  →
                </span>
                <span className="sr-only"> na </span>
                <span className="font-bold">{r.nova}</span>
              </span>
            )}
          </>
        )}
      </td>
    </tr>
  )
}
