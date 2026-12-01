'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { CisloNazivo } from '@/components/ui/CisloNazivo'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import { Volba } from '@/components/ui/Volba'
import { nazovZnacky } from '@/components/sprava/ciselniky/znacky'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { kodyVoVolbach } from '@/lib/kalkulacia/konfigurator/kusy'
import type { Operacia } from '@/lib/operacie'
import { useObchodAkJe } from '@/lib/store/react'
import {
  cipySablony,
  druhyMiestnosti,
  jeVlastnaMiestnost,
  nazovPoOpusteni,
  nezvyclajnyRozmer,
  odobratie,
  opravaRozmeru,
  pridanieVlastnej,
  pridanieZoSablony,
  stitokMiestnosti,
  suhrnMiestnosti,
  textPola,
  textRozmeruPola,
  textVzorca,
  vetaRozmeru,
  vypocetRiadku,
  oznamDruhu,
  zmenaCisla,
  zmenaDruhu,
  zmenaNazvu,
  zvolenyDruh,
  type CiselnePoleMiestnosti,
  type DruhMiestnosti,
  type RozmerMiestnosti,
} from './miestnosti'

export type EditorMiestnostiProps = {
  /** miestnosti verzie v poradí (`Rozpocet.miestnosti`) */
  miestnosti: Miestnost[]
  /** konštanty výpočtu plôch verzie (`Rozpocet.vypocetMiestnosti`) */
  vypocet: VypocetMiestnosti
  /** aktívne šablóny miestností zo Správy (čipy pridania) */
  sablona: SablonaMiestnosti[]
  /** úpravy dovolené (inak Čitateľ / odoslaná alebo staršia verzia – iba na čítanie) */
  upravy: boolean
  /**
   * zmena: iba operácie `miestnost.*` – zosúladenie s konfigurátormi (`operacieKonfiguratora`) pridá volajúci; písanie
   * do jedného poľa posiela rovnakú `znacka` (jeden krok Vrátiť zmenu)
   */
  onZmena(ops: Operacia[], znacka?: string): void
  /** zbalený stav (pás konfigurátora): súhrn a štítky miestností namiesto tabuľky */
  zbalene?: boolean
  /** súhrn v zbalenom stave (predvolene áno; volajúci, ktorý ho má v hlavičke – `SuhrnMiestnosti` –, dá `false`) */
  suhrn?: boolean
}

/** Mriežka riadku: od 620 px šírky editora stĺpce ako v ukážke, pod tým názov + ✕ a polia s popisom pod sebou. */
const RIADOK =
  'grid grid-cols-[repeat(3,minmax(0,1fr))_2.75rem] items-end gap-x-2 gap-y-2 @min-[620px]:grid-cols-[minmax(110px,1fr)_repeat(3,5.5rem)_repeat(2,4.5rem)_2.75rem] @min-[620px]:items-center @min-[620px]:gap-y-1'

/** Čip šablóny (čip ukážky: 13 px / 700, polomer pilulky; cieľ 44 px). */
const CIP =
  'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-card px-4 text-[13px] font-bold text-ink ramik-pola transition-colors duration-150 hover:bg-card-2'
/** „Vlastný názov“ – čiarkovaný rámik a text akcentom (ako „+ Pridať“). */
const CIP_VLASTNY =
  'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-dashed border-ramik-2 px-4 text-[13px] font-extrabold text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft'

const POLIA: readonly { pole: CiselnePoleMiestnosti; popis: string; jednotka: string }[] = [
  { pole: 'dlzka', popis: 'Dĺžka', jednotka: 'm' },
  { pole: 'sirka', popis: 'Šírka', jednotka: 'm' },
  { pole: 'vyska', popis: 'Výška', jednotka: 'm' },
  { pole: 'dvere', popis: 'Dvere', jednotka: 'ks' },
  { pole: 'okna', popis: 'Okná', jednotka: 'ks' },
]

const ROZMERY: readonly RozmerMiestnosti[] = ['dlzka', 'sirka', 'vyska']
const POPIS_ROZMERU: Record<RozmerMiestnosti, string> = { dlzka: 'Dĺžka', sirka: 'Šírka', vyska: 'Výška' }

/**
 * Tichý čin vo vete pod riadkom („Opraviť“): podčiarknutý, cieľ dotyku 44 px – riadok vety je vysoký ako cieľ (dve vety
 * pod sebou by sa inak cieľmi prekrývali – axe target-size).
 */
const CIN_VETY =
  'inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-ink-2 underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2 hover:text-ink'

/** Značka histórie písania do jedného poľa (rovnaká značka = jeden krok Vrátiť zmenu). */
const znackaPola = (kod: string, pole: string) => `miestnost:${kod}:${pole}`

/**
 * Súhrn miestností ako v ukážke („7 miestností · **68,4 m²** podlahy · **195 m²** stien“) – tichý text 13 px s tmavými
 * číslami. Pre hlavičku boxu (krok 2, pás konfigurátora); prázdny zoznam = nič.
 */
export function SuhrnMiestnosti({ miestnosti, vypocet, className }: { miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti; className?: string }) {
  const s = suhrnMiestnosti(miestnosti, vypocet)
  // tiché zvýraznenie zmeny (rozhodnutie 7): súhrn sa zmení pri písaní rozmeru alebo pridaní / odobratí miestnosti
  const ref = useZvyraznenie<HTMLSpanElement>('suhrn-miestnosti', `${s.pocet}|${s.podlaha}|${s.steny}`)
  if (miestnosti.length === 0) return null
  return (
    <span ref={ref} data-rz="suhrn-miestnosti" className={cx('-mx-1 rounded-md px-1 text-[13px] font-medium text-ink-2 num [&_strong]:font-bold [&_strong]:text-ink', className)}>
      {s.pocet} · <strong>{s.podlaha}</strong> podlahy · <strong>{s.steny}</strong> stien
    </span>
  )
}

/**
 * Zdieľaný editor miestností zákazky (docs/KONFIGURATOR-DYNAMICKY.md §6.4, ukážka `htmlMiestnosti`) – krok 2 aj pás
 * miestností konfigurátora:
 * - **tabuľka** Názov · Dĺžka · Šírka · Výška · Dvere · Okná · ✕; čísla po slovensky, písanie mení miestnosť hneď
 *   (prepočet plôch a konfigurátorov), opustenie poľa číslo naformátuje, Esc vráti hodnotu spred písania; pod riadkom
 *   tichý výpočet z enginu „podlaha … · steny … · strop … · obvod …“; výška bez vlastnej hodnoty = predvolená verzie;
 * - **„Pridať miestnosť“** otvorí čipy šablóny zo Správy a „Vlastný názov“ (focus do názvu); opakovaný názov dostane
 *   poradové číslo, kód prvý voľný `m1`, `m2` …; prázdny zoznam má čipy hneď s jednou vetou; po pridaní čipy ostanú
 *   otvorené (ďalšia miestnosť jedným klikom, kolo k19 B9), zavrie ich znova „Pridať miestnosť“;
 * - **✕** odoberie bez potvrdenia (oznam s Vrátiť robí volajúci), focus prejde na ďalší riadok;
 * - **vzorec** pod tabuľkou s konštantami verzie;
 * - **zbalený** stav: súhrn a štítky miestností; iba na čítanie bez pridania, ✕ a s poľami `readonly`.
 * Pod 620 px šírky editora (container query) sú polia s popisom pod sebou, nič nepreteká, ciele majú 44 px.
 * Kolo k23 a-B7: nezvyčajne veľký rozmer (dĺžka / šírka nad 15 m, výška nad 5 m – `HRANICE_ROZMERU`) dostane pod
 * riadkom tichú vetu „Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“; Opraviť je jedna zmena s Vrátiť (oznam pri
 * spodnej lište), nič neblokuje.
 * Kolo k24 a-B3 (R6): miestnosť s vlastným názvom (nie zo šablóny) má pod riadkom tichú voľbu „Ako s ňou majú počítať
 * štarty?“ – druhy zo šablón (`druhyMiestnosti`) a „nijako“, nič predoznačené; voľba = `miestnost.znacky` s Vrátiť.
 */
export function EditorMiestnosti({ miestnosti, vypocet, sablona, upravy, onZmena, zbalene = false, suhrn = true }: EditorMiestnostiProps) {
  const id = useId()
  // kódy, na ktoré odkazujú voľby konfigurátorov (v čase kliku) – kód odobratej miestnosti nová miestnosť nedostane
  const obchod = useObchodAkJe()
  const pouzite = () => (obchod ? kodyVoVolbach(obchod.stav().rozpocet) : new Set<string>())
  const koren = useRef<HTMLDivElement>(null)
  const [pridavanie, setPridavanie] = useState(false)
  // kam dať focus po prekreslení (prvok, z ktorého čin prišiel, zanikol alebo vznikol nový riadok)
  const fokusPo = useRef<{ selektor: string; oznacit: boolean } | null>(null)
  useEffect(() => {
    const ciel = fokusPo.current
    if (!ciel) return
    const prvok = koren.current?.querySelector<HTMLElement>(ciel.selektor)
    if (!prvok) return
    fokusPo.current = null
    // prvok s focusom (čip šablóny – nový riadok ho posunul nižšie) iba do výhľadu, inak focus (posunie sám)
    if (document.activeElement === prvok) prvok.scrollIntoView({ block: 'nearest' })
    else prvok.focus()
    if (ciel.oznacit && prvok instanceof HTMLInputElement) prvok.select()
  })

  if (zbalene) {
    return (
      <div ref={koren} data-rz="editor-miestnosti" data-zbalene="">
        {suhrn && (
          <p className="text-[13px] font-medium text-ink-2">
            {miestnosti.length > 0 ? <SuhrnMiestnosti miestnosti={miestnosti} vypocet={vypocet} /> : 'Zákazka zatiaľ nemá miestnosti.'}
          </p>
        )}
        {miestnosti.length > 0 && (
          <ul aria-label="Miestnosti" className={cx('flex flex-wrap gap-1.5', suhrn && 'mt-3')}>
            {miestnosti.map((m) => {
              const s = stitokMiestnosti(m, vypocet)
              return (
                <li
                  key={m.kod}
                  data-miestnost={m.kod}
                  className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-pas px-2.5 text-[12.5px] font-medium text-ink-2 ramik num"
                >
                  {s.nazov}{' '}
                  <strong className="font-bold text-ink">{s.podlaha ?? 'bez rozmeru'}</strong>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    )
  }

  const cipy = cipySablony(sablona)
  // druhy vlastnej miestnosti zo šablón firmy (kolo k24 a-B3) – voľba „Ako s ňou majú počítať štarty?“
  const druhy = druhyMiestnosti(sablona, (z) => nazovZnacky(z, sablona))
  const prazdny = miestnosti.length === 0
  const ukazCipy = upravy && (pridavanie || prazdny)

  // čipy ostanú otvorené aj po pridaní (kolo k19 B9): ďalšia miestnosť zo šablóny je jeden klik, focus ostáva na čipe
  // a čip ostane vo výhľade (na mobile ho nový riadok posunie pod spodnú lištu)
  const pridajZoSablony = (s: SablonaMiestnosti) => {
    onZmena([pridanieZoSablony(s, miestnosti, pouzite())])
    setPridavanie(true)
    fokusPo.current = { selektor: `[data-rz="cipy-miestnosti"] [data-sablona="${s.kod}"]`, oznacit: false }
  }
  const pridajVlastnu = () => {
    const op = pridanieVlastnej(miestnosti, pouzite())
    onZmena([op])
    setPridavanie(true)
    if (op.typ === 'miestnost.pridaj') fokusPo.current = { selektor: `[data-miestnost="${op.miestnost.kod}"] [data-pole="nazov"]`, oznacit: true }
  }
  const odober = (i: number) => {
    const m = miestnosti[i]
    if (!m) return
    // ✕ zanikne – focus na ✕ ďalšieho riadku, inak predošlého, inak na „Pridať miestnosť“
    const susedna = miestnosti[i + 1] ?? miestnosti[i - 1]
    fokusPo.current = { selektor: susedna ? `[data-miestnost="${susedna.kod}"] [data-rz="odobrat-miestnost"]` : '[data-rz="pridat-miestnost"]', oznacit: false }
    onZmena([odobratie(m.kod)])
  }

  return (
    <div ref={koren} data-rz="editor-miestnosti" className="@container">
      {prazdny ? (
        <p data-rz="bez-miestnosti" className="text-[13px] font-medium text-ink-2">
          {upravy ? 'Zatiaľ žiadne miestnosti. Pridajte ich jedným klikom – rozmery sa predvyplnia zo šablóny a dajú sa zmeniť.' : 'Zákazka nemá zadané miestnosti.'}
        </p>
      ) : (
        <>
          <div aria-hidden="true" className={cx(RIADOK, 'mt-3.5 hidden pb-2 stitok-stlpca text-ink-2 @min-[620px]:grid')}>
            <span>Názov</span>
            {POLIA.map((p) => (
              <span key={p.pole}>{p.popis}</span>
            ))}
            <span />
          </div>
          <ul aria-label="Miestnosti zákazky" className="mt-1 @min-[620px]:mt-0">
            {miestnosti.map((m, i) => (
              <RiadokMiestnosti key={m.kod} m={m} poradie={i + 1} vypocet={vypocet} upravy={upravy} onZmena={onZmena} onOdober={() => odober(i)} druhy={jeVlastnaMiestnost(m, sablona) ? druhy : []} />
            ))}
          </ul>
        </>
      )}
      {upravy && (
        <div className={cx('flex flex-wrap items-center gap-1.5', prazdny ? 'mt-3' : 'mt-2.5')}>
          {!prazdny && (
            <Button
              variant="secondary"
              data-rz="pridat-miestnost"
              aria-expanded={pridavanie}
              aria-controls={pridavanie ? `${id}-cipy` : undefined}
              onClick={() => setPridavanie((p) => !p)}
              className="mr-1"
            >
              <Icon name="plus" size={16} />
              Pridať miestnosť
            </Button>
          )}
          {ukazCipy && (
            <div id={`${id}-cipy`} role="group" aria-label="Pridať miestnosť" data-rz="cipy-miestnosti" className="contents">
              {cipy.map((s) => (
                <button key={s.id} type="button" className={CIP} data-sablona={s.kod} onClick={() => pridajZoSablony(s)}>
                  {s.nazov}
                </button>
              ))}
              <button type="button" className={CIP_VLASTNY} data-rz="vlastny-nazov" onClick={pridajVlastnu}>
                Vlastný názov
              </button>
            </div>
          )}
        </div>
      )}
      {!prazdny && (
        <p data-rz="vzorec-miestnosti" className="mt-3 text-xs font-medium text-ink-2">
          {textVzorca(vypocet)}
        </p>
      )}
    </div>
  )
}

type PropsRiadku = {
  m: Miestnost
  /** poradie od 1 (prístupný názov poľa názvu, náhradný názov) */
  poradie: number
  vypocet: VypocetMiestnosti
  upravy: boolean
  onZmena: (ops: Operacia[], znacka?: string) => void
  onOdober: () => void
  /** druhy pre vlastnú miestnosť (kolo k24 a-B3); miestnosť zo šablóny prázdne – voľba sa neukáže */
  druhy: readonly DruhMiestnosti[]
}

/** Riadok miestnosti: názov, päť čísel s jednotkou, ✕ a tichý výpočet z enginu pod nimi. */
function RiadokMiestnosti({ m, poradie, vypocet, upravy, onZmena, onOdober, druhy }: PropsRiadku) {
  const obchod = useObchodAkJe()
  const vypocetR = vypocetRiadku(m, vypocet)
  const nezvycajne = ROZMERY.flatMap((p) => nezvyclajnyRozmer(m, p) ?? [])
  const nazov = m.nazov.trim() || `${poradie}. miestnosť`
  // výpočet pod riadkom sa pri písaní rozmeru ticho zvýrazní (pole, do ktorého sa píše, je v inom prvku)
  const vypocetRef = useZvyraznenie<HTMLParagraphElement>(`vypocet:${m.kod}`, vypocetR ? vypocetR.map((c) => c.hodnota).join('|') : '')
  return (
    <li data-miestnost={m.kod} className={cx(RIADOK, 'border-t border-line-2 pb-1.5 pt-2.5 @min-[620px]:pt-1.5')}>
      <PoleNazvu m={m} poradie={poradie} upravy={upravy} onZmena={onZmena} />
      {POLIA.map((p) => (
        <PoleCisla key={p.pole} m={m} nazov={nazov} vypocet={vypocet} upravy={upravy} onZmena={onZmena} {...p} />
      ))}
      {upravy ? (
        <Button
          variant="secondary"
          size="icon"
          data-rz="odobrat-miestnost"
          aria-label={`Odobrať ${nazov}`}
          title="Odobrať miestnosť"
          onClick={onOdober}
          className="col-start-4 row-start-1 text-ink-2 hover:text-ink @min-[620px]:col-start-auto @min-[620px]:row-start-auto"
        >
          <Icon name="zavriet" size={16} />
        </Button>
      ) : (
        <span aria-hidden="true" className="hidden @min-[620px]:block" />
      )}
      {nezvycajne.map((n) => {
        const navrh = n.navrh
        return (
          <p key={n.pole} data-rz="nezvycajny-rozmer" data-rozmer={n.pole} className="col-span-full flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-ink-2 num">
            <span>
              {POPIS_ROZMERU[n.pole]} {vetaRozmeru(n)}
            </span>
            {upravy && navrh !== null && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  aria-label={`Opraviť na ${textRozmeruPola(navrh)} m (${POPIS_ROZMERU[n.pole]} – ${nazov})`}
                  onClick={() => {
                    onZmena([opravaRozmeru(m, { ...n, navrh })])
                    obchod?.ohlas(`Opravené: ${nazov} – ${POPIS_ROZMERU[n.pole].toLowerCase()} ${textRozmeruPola(navrh)} m`)
                    // Opraviť zanikne – focus späť do poľa rozmeru
                    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-miestnost="${m.kod}"] [data-pole="${n.pole}"]`)?.focus())
                  }}
                  className={CIN_VETY}
                >
                  Opraviť
                </button>
              </>
            )}
          </p>
        )
      })}
      <p ref={vypocetRef} data-rz="vypocet-miestnosti" className="col-span-full -mx-1 rounded-md px-1 text-xs font-medium text-ink-2 num [&_strong]:font-bold [&_strong]:text-ink">
        {vypocetR ? (
          vypocetR.map((c, i) => (
            <span key={c.nazov}>
              {i > 0 && ' · '}
              {c.nazov} <strong>{c.hodnota}</strong>
            </span>
          ))
        ) : (
          <span className="font-semibold text-warn-ink">Chýba dĺžka alebo šírka – miestnosť sa do plôch zatiaľ neráta.</span>
        )}
      </p>
      {upravy && druhy.length > 0 && <VolbaDruhu m={m} nazov={nazov} druhy={druhy} onZmena={onZmena} />}
    </li>
  )
}

/**
 * Tichá voľba druhu vlastnej miestnosti (kolo k24 a-B3, R6): „Ako s ňou majú počítať štarty?“ – čipy druhov zo šablón
 * miestností a „nijako“. Nič predoznačené (miestnosť bez značiek nemá zvolené nič), voľba je nepovinná a dá sa zmeniť;
 * uloží sa do `miestnost.znacky` ako jedna zmena s Vrátiť (oznam pri lište).
 */
function VolbaDruhu({ m, nazov, druhy, onZmena }: { m: Miestnost; nazov: string; druhy: readonly DruhMiestnosti[]; onZmena: (ops: Operacia[], znacka?: string) => void }) {
  const obchod = useObchodAkJe()
  const id = useId()
  // „nijako“ si pamätá iba obrazovka (bez značiek je to isté ako nič nezvolené – nič sa neukladá)
  const [nijako, setNijako] = useState(false)
  const zvoleny = zvolenyDruh(m, druhy)
  const vyber = (druh: DruhMiestnosti | null) => {
    setNijako(druh === null)
    const op = zmenaDruhu(m, druh)
    if (!op) return
    onZmena([op])
    obchod?.ohlas(oznamDruhu(nazov, druh))
  }
  return (
    <fieldset data-rz="druh-miestnosti" className="col-span-full flex flex-wrap items-center gap-x-1.5 gap-y-2 pb-1">
      <legend className="float-left mr-1.5 text-xs font-semibold text-ink-2">Ako s ňou majú počítať štarty?</legend>
      {druhy.map((x) => (
        <Volba key={x.kluc} name={`${id}-druh`} value={x.kluc} checked={zvoleny === x.kluc} onVyber={() => vyber(x)} rz="druh">
          {x.nazov}
        </Volba>
      ))}
      <Volba name={`${id}-druh`} value="" checked={zvoleny === null && nijako} onVyber={() => vyber(null)} rz="druh-nijako">
        nijako
      </Volba>
    </fieldset>
  )
}

/** Názov miestnosti: písanie mení názov hneď (jedna značka), opustenie orežie medzery; prázdny sa vráti. */
function PoleNazvu({ m, poradie, upravy, onZmena }: Pick<PropsRiadku, 'm' | 'poradie' | 'upravy' | 'onZmena'>) {
  const povodny = useRef<string | null>(null)
  const znacka = znackaPola(m.kod, 'nazov')
  return (
    <label className="col-span-3 min-w-0 @min-[620px]:col-span-1">
      <span className="sr-only">Názov {poradie}. miestnosti</span>
      <input
        type="text"
        data-pole="nazov"
        autoComplete="off"
        maxLength={200}
        readOnly={!upravy}
        value={m.nazov}
        onFocus={() => {
          povodny.current = m.nazov
        }}
        onChange={(e) => {
          const op = zmenaNazvu(m, e.currentTarget.value)
          if (op) onZmena([op], znacka)
        }}
        onBlur={() => {
          const op = upravy ? nazovPoOpusteni(m, povodny.current ?? m.nazov, poradie) : null
          povodny.current = null
          if (op) onZmena([op], znacka)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && upravy && povodny.current !== null && povodny.current !== m.nazov) {
            e.preventDefault()
            onZmena([{ typ: 'miestnost.uprav', kod: m.kod, zmeny: { nazov: povodny.current } }], znacka)
          }
        }}
        className={cx(TRIEDA_POLA, 'font-medium read-only:bg-card-2')}
      />
    </label>
  )
}

type PropsPola = Pick<PropsRiadku, 'm' | 'vypocet' | 'upravy' | 'onZmena'> & {
  nazov: string
  pole: CiselnePoleMiestnosti
  popis: string
  jednotka: string
}

/**
 * Číslo s jednotkou v rámiku (700, zarovnané vpravo). Počas písania drží text poľa a každá platná hodnota mení
 * miestnosť hneď (jedna značka = jeden krok Vrátiť zmenu); opustenie alebo Enter ukáže uloženú hodnotu naformátovanú,
 * Esc vráti hodnotu spred písania. Popis je nad poľom iba v úzkom editore (širší má hlavičku stĺpcov).
 */
function PoleCisla({ m, nazov, vypocet, upravy, onZmena, pole, popis, jednotka }: PropsPola) {
  const povodna = useRef<Miestnost | null>(null)
  const znacka = znackaPola(m.kod, pole)
  const kusy = pole === 'dvere' || pole === 'okna'

  return (
    <label className={cx('min-w-0', pole === 'dvere' && 'col-start-1 @min-[620px]:col-start-auto')}>
      <span className="mb-1 block text-xs font-semibold text-ink-2 @min-[620px]:sr-only">
        {popis}
        <span className="sr-only"> – {nazov}</span>
      </span>
      <span className="relative flex items-center">
        <CisloNazivo
          inputMode={kusy ? 'numeric' : 'decimal'}
          data-pole={pole}
          readOnly={!upravy}
          value={textPola(m, pole, vypocet)}
          onFocus={() => {
            povodna.current = m
          }}
          onZivo={(t) => {
            const op = zmenaCisla(m, pole, t)
            if (op) onZmena([op], znacka)
          }}
          onVrat={() => {
            const p = povodna.current
            if (p && p[pole] !== m[pole]) onZmena([{ typ: 'miestnost.uprav', kod: m.kod, zmeny: { [pole]: p[pole] } }], znacka)
          }}
          onBlur={() => {
            povodna.current = null
          }}
          className={cx(TRIEDA_POLA, 'pl-2 text-right font-bold num read-only:bg-card-2', kusy ? 'pr-8' : 'pr-7')}
        />
        <span aria-hidden="true" className="pointer-events-none absolute right-2.5 text-[13px] font-semibold text-ink-2">
          {jednotka}
        </span>
      </span>
    </label>
  )
}
