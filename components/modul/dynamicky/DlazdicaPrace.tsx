'use client'

import { useMemo, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon, ikonaDlazdice } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { eur, fcislo, parseNum } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { navrhMnozstva } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, VlastnaDlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import {
  jeZapnuta,
  jeZlozita,
  nastavKusy,
  nastavNakupPrepisu,
  nastavPrepisCeny,
  nastavVlastneMnozstvo,
  odstranVlastnuPracu,
  pridajVyskyt,
  prepniDlazdicu,
  prepniVlastneMnozstvo,
} from '@/lib/konfigurator/dynamicky/akcie'
import {
  cenaHlavicky,
  cenaPohladu,
  doPolaMnozstva,
  hlavickaDoplnku,
  hlavickaSkupiny,
  jednotkaPoctu,
  jePocetSNavrhom,
  kusy,
  oznamZapnutiaDlazdice,
  skladaSaZRiadkov,
  sucastiPohladu,
  textMnozstva,
  textZapnutej,
  textZapnutejVMj,
  udajePolozky,
  vetaBezMnozstva,
  vetaNavrhu,
  vetaVazby,
  vMjSuctu,
} from '@/lib/konfigurator/dynamicky/pohlad'
import { vetaNavrhuBezDruhu } from '@/lib/konfigurator/dynamicky/nepridane'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca } from './ParameterVolby'
import { ODKAZ_POLA, PoleCeny } from './PoleCeny'
import { PoleCisla } from './PoleCisla'
import { SkupinaMaterialu, StisenaSkupina, useSumaSkupiny } from './SkupinaMaterialu'
import { DlazdicaVeci } from './DlazdicaVeci'
import { SucastiVyskytu } from './SucastiVyskytu'
import { Rozpis, VyskytDlazdice } from './VyskytDlazdice'

/** Selektor hlavičky dlaždice (focus po Vrátiť, po odobratí výskytu). */
export const selDlazdice = (id: string) => `[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(id)}"]`

/** Box dlaždice (predloha `.dl`): biela plocha s rámikom 12 px; zapnutá = plocha `vybrany` a rámik 2 px akcentom. */
export const BOX_DLAZDICE = 'min-w-0 rounded-card bg-card ramik transition-[background-color,box-shadow] duration-150'
export const BOX_ZAPNUTEJ = 'bg-vybrany ramik-vybrany'
/** Stíšená skupina materiálu (práca zanikla): tichá plocha a čiarkovaný rámik (ukážka `.dl.stisena`). */
export const BOX_STISENEJ = 'border border-dashed border-ramik bg-pas shadow-none!'

/** Hlavička dlaždice: ikona 44 px, názov a cena, znak + / ✓ (predloha `.dl-hlava`). */
export function ObsahHlavicky({
  ikona,
  nazov,
  popis,
  zapnuta,
  bezCeny = false,
  priklad = false,
  stisena = false,
  popisRef,
}: {
  ikona: string
  nazov: string
  popis: string
  zapnuta: boolean
  bezCeny?: boolean
  /** cena z príkladu (kolo k17 – vypnutá vec, ktorej najlacnejší kus ráta s cenou „príklad“): štítok za cenou */
  priklad?: boolean
  /** stíšená skupina materiálu – tichá ikona, názov aj znak */
  stisena?: boolean
  /** zvýraznenie zmeny sumy „spolu …“ */
  popisRef?: Ref<HTMLSpanElement>
}) {
  const zap = zapnuta && !stisena
  return (
    <>
      <span
        aria-hidden="true"
        className={cx('grid size-11 place-items-center rounded-xl transition-colors duration-150', stisena ? 'bg-card text-ink-2' : zap ? 'bg-accent text-na-akcente' : 'bg-accent-soft text-accent-ink')}
      >
        <Icon name={ikonaDlazdice(ikona)} size={24} />
      </span>
      <span className="min-w-0">
        <span className={cx('block text-[15px] font-bold leading-tight', stisena ? 'text-ink-2' : 'text-ink')}>{nazov}</span>
        <span ref={popisRef} className="-mx-1 mt-[3px] block w-fit rounded-md px-1 text-[13px] text-ink-2 num" data-rz="cena-dlazdice">
          {bezCeny ? (
            <Chip tone="upozornenie">bez ceny</Chip>
          ) : priklad ? (
            <>
              {popis}{' '}
              <Chip tone="neutral" data-rz="stitok-prikladu">
                príklad
              </Chip>
            </>
          ) : (
            popis
          )}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cx(
          'grid size-[30px] place-items-center rounded-full border-[1.5px] transition-colors duration-150',
          stisena ? 'border-ramik text-ink-2' : zap ? 'border-accent bg-accent text-na-akcente' : 'border-ramik text-ink-2 group-hover:border-accent group-hover:text-accent',
        )}
      >
        <Icon name={zapnuta ? 'fajka' : 'plus'} size={16} />
      </span>
    </>
  )
}

export const HLAVICKA = 'group grid min-h-[76px] w-full grid-cols-[44px_minmax(0,1fr)_30px] items-center gap-3 rounded-[11px] p-3.5 text-left'

/**
 * Dlaždica práce (docs/KONFIGURATOR-DYNAMICKY.md §6.2, predloha `htmlDl`): hlavička je prepínacie tlačidlo
 * (`aria-pressed`) – zapne dlaždicu s predvoleným výskytom (zložitú rozbalí a rozbalí jej výskyt) alebo ju vypne
 * (výskyty si pamätá). Zapnutá zložitá dlaždica (parametre, miestnosti, rozmer, opakovanie) je cez celý riadok
 * mriežky s výskytmi a „+ Pridať ďalšiu …“; jednoduchá má počítadlo kusov, ručné alebo odvodené množstvo, súčasti
 * a pätu „4 ks × [cena] … 240,00 €“. Čitateľ vidí iba zapnuté dlaždice bez ovládania.
 */
export function DlazdicaPrace({ dl, vlastna }: { dl: Dlazdica; vlastna: VlastnaDlazdica | null }) {
  if (dl.mnozstvo.druh === 'zPrace') return <DlazdicaSkupiny dl={dl} />
  // vec (kusy po miestnostiach) a dlaždica bez hlavného riadku (Rozvody) – riadky s prepínačom, „Kde a koľko“
  if (vlastna === null && skladaSaZRiadkov(dl)) return <DlazdicaVeci dl={dl} />
  return <DlazdicaPraceZakladna dl={dl} vlastna={vlastna} />
}

/**
 * Dlaždica skupiny materiálu (docs/KONFIGURATOR-MATERIAL.md §6, ukážka `htmlSk`): hlavička „Materiál na obklad stien ·
 * 38,2 m² · 120 × 60 · asi 412 €“ s + / ✓ (klik pridá skupinu s odporúčaným variantom, druhý ju odoberie – oznam
 * s Vrátiť, bez otázky); zapnutá je cez celý riadok mriežky s riadkami materiálu, zapnutá so zaniknutou prácou je
 * stíšená („neráta sa“, Odobrať).
 */
function DlazdicaSkupiny({ dl }: { dl: Dlazdica }) {
  const { z, konfig, zmen, akcia, upravy, gen, prace, modul, vm } = useDynamicky()
  const zapnuta = jeZapnuta(konfig, dl.id)
  const vyskyt = zapnuta ? konfig.dlazdice[dl.id]?.vyskyty[0] : undefined
  const vysledok = vyskyt ? gen.vyskyty[vyskyt.id] : undefined
  const suma = useSumaSkupiny(dl)
  // odhad vypnutej skupiny generuje hypotetické voľby – iba pri zmene volieb, prác alebo sumy
  const hlavicka = useMemo(
    () => (prace ? hlavickaSkupiny(z, dl, prace, zapnuta ? (suma ?? { presne: '0', zaokruhlene: '0' }) : null) : { text: '', stisena: false }),
    [z, dl, prace, zapnuta, suma],
  )
  const stisena = zapnuta && (hlavicka.stisena || vysledok?.praca?.existuje === false)
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`dl:${dl.id}`, hlavicka.text)

  const prepni = () => {
    const p = prepniDlazdicu(akcia, konfig, dl.id)
    const fokus = `[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(dl.id)}"]`
    // prvá skupina v module s pôvodnými položkami: oznam povie, že pôvodné ostali (kolo k19 A1); vec, ktorá už je medzi
    // pôvodnými položkami, povie, že je v ponuke dvakrát (kolo k24 a-B2)
    const prva = p.zapnuta ? oznamZapnutiaDlazdice(z, dl, modul.polozky, vm) : null
    zmen(p.konfig, p.zapnuta ? (prva ? { oznam: prva, fokus } : undefined) : { oznam: `Odobraté: ${dl.nazov}`, fokus })
  }

  return (
    <div
      data-rz="dlazdica"
      data-dlazdica={dl.id}
      data-zapnuta={zapnuta || undefined}
      data-stisena={stisena || undefined}
      className={cx(BOX_DLAZDICE, zapnuta && (stisena ? BOX_STISENEJ : BOX_ZAPNUTEJ), zapnuta && 'col-span-full')}
    >
      {upravy ? (
        <button
          type="button"
          aria-pressed={zapnuta}
          onClick={prepni}
          title={zapnuta ? 'Odobrať celý materiál k tejto práci' : 'Pridať materiál k tejto práci'}
          data-rz="hlavicka-dlazdice"
          data-dlazdica={dl.id}
          className={HLAVICKA}
        >
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={hlavicka.text} zapnuta={zapnuta} stisena={stisena} popisRef={sumaRef} />
        </button>
      ) : (
        <div className={HLAVICKA} data-rz="hlavicka-dlazdice" data-dlazdica={dl.id}>
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={hlavicka.text} zapnuta={zapnuta} stisena={stisena} />
        </div>
      )}
      {zapnuta && vyskyt && (
        <div className="mx-3.5 flex flex-col gap-3 border-t border-line pb-3.5 pt-3 max-md:mx-3" data-rz="telo-dlazdice">
          {stisena || !vysledok ? <StisenaSkupina dl={dl} vyskyt={vyskyt} /> : <SkupinaMaterialu dl={dl} vyskyt={vyskyt} vysledok={vysledok} />}
        </div>
      )}
    </div>
  )
}

function DlazdicaPraceZakladna({ dl, vlastna }: { dl: Dlazdica; vlastna: VlastnaDlazdica | null }) {
  const { z, konfig, zmen, akcia, upravy, suhrny, gen, otvor, ulozitDoSpravy, kod, data, material, modul, vm } = useDynamicky()
  const zapnuta = jeZapnuta(konfig, dl.id)
  const zlozita = jeZlozita(dl)
  const vyskyty = zapnuta ? (konfig.dlazdice[dl.id]?.vyskyty ?? []) : []
  const suma = suhrny.dlazdice[dl.id] ?? { presne: '0', zaokruhlene: '0' }
  // počet s návrhom (05 – prechodové lišty): zapnutá „4 ks · 122,10 €“, pri nule „zatiaľ 0 ks“
  const prvy = vyskyty[0] ? gen.vyskyty[vyskyty[0].id] : undefined
  const doplnok = zapnuta && vlastna === null && jePocetSNavrhom(dl) ? hlavickaDoplnku(z, dl, prvy, suma) : null
  // súčty v MJ (kolo k17 U12 – réžia „4 hod · 140,00 €“): jednoduchá dlaždica v MJ súčtu ukáže množstvo pred sumou
  const vMj = zapnuta && !zlozita && prvy ? textZapnutejVMj(z.definicia, dl, prvy.mnozstvo, suma) : null
  const hlavicka = zapnuta ? (doplnok ?? { text: vMj ?? textZapnutej(suma, vyskyty.length, dl.opakovanie !== null), bezCeny: false }) : cenaHlavicky(z, dl, vlastna)
  // väzba na obsah zákazky, ktorá neplatí (U11): tichá veta v tele zapnutej dlaždice
  const vazba = zapnuta && vlastna === null ? vetaVazby(z, dl) : null
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`dl:${dl.id}`, zapnuta ? suma.zaokruhlene : '')

  const prepni = () => {
    const p = prepniDlazdicu(akcia, konfig, dl.id)
    // prvá dlaždica v module s pôvodnými položkami: oznam povie, že pôvodné ostali (kolo k19 A1); vec, ktorá už je medzi
    // pôvodnými položkami (istá zhoda podľa položky cenníka), povie, že je v ponuke dvakrát (kolo k24 a-B2)
    const prva = p.zapnuta ? oznamZapnutiaDlazdice(z, dl, modul.polozky, vm) : null
    let ok = false
    flushSync(() => {
      ok = zmen(p.konfig, prva ? { oznam: prva, fokus: `[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(dl.id)}"]` } : undefined)
      if (!ok) return
      if (p.zapnuta && zlozita && p.vyskyt) otvor(p.vyskyt)
    })
    // ručné množstvo bez predvolenej hodnoty (Doprava – 0 km): po pridaní focus do prázdneho poľa
    if (ok && p.zapnuta && p.vyskyt && dl.mnozstvo.druh === 'rucne' && d(dl.mnozstvo.predvolene).isZero()) {
      document.querySelector<HTMLInputElement>(`[data-k="mnozstvo:${CSS.escape(p.vyskyt)}"]`)?.focus()
    }
  }

  return (
    <div data-rz="dlazdica" data-dlazdica={dl.id} data-zapnuta={zapnuta || undefined} className={cx(BOX_DLAZDICE, zapnuta && BOX_ZAPNUTEJ, zapnuta && zlozita && 'col-span-full')}>
      {upravy ? (
        <button type="button" aria-pressed={zapnuta} onClick={prepni} data-rz="hlavicka-dlazdice" data-dlazdica={dl.id} className={HLAVICKA}>
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={hlavicka.text} zapnuta={zapnuta} bezCeny={hlavicka.bezCeny} popisRef={sumaRef} />
        </button>
      ) : (
        <div className={HLAVICKA} data-rz="hlavicka-dlazdice" data-dlazdica={dl.id}>
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={hlavicka.text} zapnuta={zapnuta} bezCeny={hlavicka.bezCeny} />
        </div>
      )}
      {zapnuta && (
        <div className="mx-3.5 flex flex-col gap-3 border-t border-line pb-3.5 pt-3 max-md:mx-3" data-rz="telo-dlazdice">
          {vazba && (
            <p className="text-[13px] text-ink-2" data-rz="veta-vazby">
              {vazba}
            </p>
          )}
          {zlozita ? (
            <>
              <div className="flex flex-col gap-2">
                {vyskyty.map((v) => {
                  const r = gen.vyskyty[v.id]
                  return r ? <VyskytDlazdice key={v.id} dl={dl} vyskyt={v} vysledok={r} /> : null
                })}
              </div>
              {upravy && dl.opakovanie && (
                <Button
                  variant="pridat"
                  size="sm"
                  className="self-start"
                  data-rz="pridat-vyskyt"
                  onClick={() => {
                    const p = pridajVyskyt(akcia, konfig, dl.id)
                    flushSync(() => {
                      if (zmen(p.konfig) && p.vyskyt) otvor(p.vyskyt)
                    })
                    if (p.vyskyt) document.querySelector(`[data-rz="vyskyt"][data-vyskyt="${CSS.escape(p.vyskyt)}"]`)?.scrollIntoView({ block: 'nearest' })
                  }}
                >
                  <Icon name="plus" size={16} />
                  Pridať {dl.opakovanie.pridatText}
                </Button>
              )}
            </>
          ) : (
            vyskyty[0] && gen.vyskyty[vyskyty[0].id] && <JednoduchaDlazdica dl={dl} vyskyt={vyskyty[0]} vysledok={gen.vyskyty[vyskyty[0].id] as VysledokVyskytu} />
          )}
          {upravy && vlastna && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {ulozitDoSpravy?.({
                druh: 'dlazdica',
                modul: kod,
                verziaId: data.verziaId,
                vlastnaDlazdica: vlastna.id,
                krok: vlastna.krok,
                nazov: vlastna.nazov,
                mj: vlastna.mj,
                zdroj: vlastna.mnozstvo,
                katalog: vlastna.katalog,
                predajMj: konfig.prepisyCien[vlastna.id]?.predajMj ?? null,
                nakupMj: konfig.prepisyCien[vlastna.id]?.nakupMj ?? null,
              })}
              <button
                type="button"
                className={ODKAZ_POLA}
                data-rz="odstranit-vlastnu-pracu"
                onClick={() => zmen(odstranVlastnuPracu(konfig, dl.id), { oznam: material ? 'Materiál odstránený zo zoznamu' : 'Práca odstránená zo zoznamu' })}
              >
                {material ? 'Odstrániť zo zoznamu' : 'Odstrániť prácu zo zoznamu'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Telo jednoduchej dlaždice (predloha `htmlJednoducha`). */
function JednoduchaDlazdica({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, zmen, upravy, interne, modul, suhrny, ulozitDoSpravy, kod, data } = useDynamicky()
  const zdroj = dl.mnozstvo.druh
  const suma = suhrny.vyskyty[vyskyt.id]?.zaokruhlene ?? '0'
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`ds:${vyskyt.id}`, suma)
  const cena = cenaPohladu(z, vysledok.cena, vysledok.mj)
  const sucasti = sucastiPohladu(z, vysledok.sucasti)
  const n = kusy(vysledok)
  const navrh = dl.navrhMnozstva ? navrhMnozstva(dl.navrhMnozstva, z.miestnosti) : null
  const bezDruhu = useMemo(() => (zdroj === 'kusy' ? vetaNavrhuBezDruhu(z.miestnosti, z.sablony, dl.navrhMnozstva) : null), [zdroj, z.miestnosti, z.sablony, dl.navrhMnozstva])
  const krok = (smer: 1 | -1, text: string) => {
    const t = parseNum(text) ?? n
    zmen(nastavKusy(konfig, dl.id, vyskyt.id, cislo(d(t).plus(smer))))
  }
  const prepis = konfig.prepisyCien[cena.kluc]
  // MJ súčtu (kolo k17 U12 – réžia v hodinách): „O hodinu menej“, pole „Hodiny – …“; inak „O kus menej“ ako doteraz
  const hodiny = vMjSuctu(z.definicia, dl.mj)
  const menej = hodiny ? 'O hodinu menej' : 'O kus menej'
  const viac = hodiny ? 'O hodinu viac' : 'O kus viac'
  // ručné množstvo, ktoré ešte nikto nezadal a predvolené je 0 (Doprava): prázdne pole s vetou – riadok nevznikne
  const bezMnozstva = zdroj === 'rucne' && vyskyt.vlastne === null && d(vysledok.mnozstvo).isZero()
  // počet miestností ako návrh (05 – prechodové lišty): počítadlo od 0 nad vlastným množstvom, veta návrhu, položka
  const sNavrhom = jePocetSNavrhom(dl)
  return (
    <>
      {sNavrhom && <PocetSNavrhom dl={dl} vyskyt={vyskyt} vysledok={vysledok} />}
      {zdroj === 'kusy' && (
        <div className="flex flex-wrap items-center gap-2" data-rz="pocitadlo">
          {upravy ? (
            <>
              <button
                type="button"
                aria-label={`${menej} – ${dl.nazov}`}
                disabled={d(n).lte(1)}
                onClick={() => krok(-1, n)}
                className="grid size-11 place-items-center rounded-xl bg-card text-ink ramik-pola transition-colors duration-150 hover:text-accent disabled:cursor-default disabled:opacity-40 disabled:hover:text-ink"
                data-rz="kus-menej"
              >
                <Icon name="minus" size={18} />
              </button>
              <PoleCisla
                hodnota={fcislo(n, 0, 3)}
                onPotvrd={(text) => {
                  const q = parseNum(text)
                  if (q !== null && vRozsahu(q, 'mnozstvo') && !d(q).eq(n)) zmen(nastavKusy(konfig, dl.id, vyskyt.id, q))
                }}
                onSipka={(smer, text) => krok(smer, text)}
                nazov={hodiny ? `Hodiny – ${dl.nazov}` : `Množstvo (${jednotkaPoctu(n, vysledok.mj)}) – ${dl.nazov}`}
                sirka="w-[44px]"
                stred
                kluc={`kusy:${vyskyt.id}`}
                rz="kusy"
              />
              <button
                type="button"
                aria-label={`${viac} – ${dl.nazov}`}
                onClick={() => krok(1, n)}
                className="grid size-11 place-items-center rounded-xl bg-card text-ink ramik-pola transition-colors duration-150 hover:text-accent"
                data-rz="kus-viac"
              >
                <Icon name="plus" size={18} />
              </button>
              <span className="text-[13px] font-semibold text-ink-2">{jednotkaPoctu(n, vysledok.mj)}</span>
            </>
          ) : (
            <span className="font-bold num">{textMnozstva(n, vysledok.mj)}</span>
          )}
          {upravy && navrh !== null && dl.navrhMnozstva && (
            <CipPrepinaca zapnuty={d(n).eq(navrh)} onClick={() => zmen(nastavKusy(konfig, dl.id, vyskyt.id, String(Math.max(1, navrh))))} rz="navrh-mnozstva">
              {dl.navrhMnozstva.text}: {navrh}
            </CipPrepinaca>
          )}
          {/* ručná miestnosť bez druhu, ktorú návrh podľa značky neráta (kolo k22 B1) – ktoré miestnosti počet obsahuje */}
          {upravy && navrh !== null && bezDruhu && (
            <p className="basis-full text-[12.5px] text-ink-2" data-rz="navrh-bez-druhu">
              {bezDruhu}
            </p>
          )}
        </div>
      )}
      {!sNavrhom && (zdroj === 'rucne' || (zdroj === 'odvodene' && vyskyt.vlastne !== null)) && (
        <div className="flex flex-wrap items-center gap-2">
          <PoleCisla
            hodnota={bezMnozstva ? '' : doPolaMnozstva(vyskyt.vlastne ?? vysledok.mnozstvo)}
            upozornenie={bezMnozstva}
            placeholder={bezMnozstva ? 'doplňte' : undefined}
            onPotvrd={(t) => {
              const q = parseNum(t)
              if (q !== null && vRozsahu(q, 'mnozstvo')) zmen(nastavVlastneMnozstvo(konfig, dl.id, vyskyt.id, q))
            }}
            jednotka={vysledok.mj}
            nazov={`Množstvo – ${dl.nazov}`}
            sirka="w-[110px]"
            kluc={`mnozstvo:${vyskyt.id}`}
            disabled={!upravy}
            rz="rucne-mnozstvo"
          />
          {zdroj === 'odvodene' && upravy && (
            <button type="button" className={ODKAZ_POLA} onClick={() => zmen(prepniVlastneMnozstvo(konfig, dl.id, vyskyt.id, vysledok.mnozstvo))}>
              ručne · vrátiť na výpočet
            </button>
          )}
          {bezMnozstva && (
            <span className="text-[13px] font-semibold text-warn-ink" data-rz="veta-bez-mnozstva">
              {vetaBezMnozstva(vysledok.mj)}
            </span>
          )}
        </div>
      )}
      {!sNavrhom && zdroj === 'odvodene' && vyskyt.vlastne === null && (
        <>
          <Rozpis dl={dl} vysledok={vysledok} />
          {upravy && (
            <div>
              <CipPrepinaca
                zapnuty={false}
                ticho
                onClick={() => {
                  flushSync(() => zmen(prepniVlastneMnozstvo(konfig, dl.id, vyskyt.id, vysledok.mnozstvo)))
                  document.querySelector<HTMLInputElement>(`[data-k="mnozstvo:${CSS.escape(vyskyt.id)}"]`)?.focus()
                }}
                rz="kde-vlastne"
              >
                Vlastné množstvo
              </CipPrepinaca>
            </div>
          )}
        </>
      )}
      {sucasti.length > 0 && <SucastiVyskytu dl={dl} vyskyt={vyskyt} sucasti={sucasti} />}
      {sNavrhom && <PolozkaDlazdice katalog={vysledok.cena.katalog} nazov={cena.snimka?.nazov} />}
      {!(sNavrhom && d(vysledok.mnozstvo).isZero()) && (
      <div className="flex flex-wrap items-center justify-between gap-2.5" data-rz="pata-dlazdice">
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-[12.5px] text-ink-2 num">
          {textMnozstva(vysledok.mnozstvo, vysledok.mj)} <span aria-hidden="true">×</span>
          <PoleCeny
            cena={cena}
            nazov={`Cena za ${cena.mj} – ${dl.nazov}`}
            kluc={`cena:${vyskyt.id}`}
            upravy={upravy}
            interne={interne}
            kompaktne
            onCena={(c) => zmen(nastavPrepisCeny(konfig, cena.kluc, c, { snimka: cena.snimka, prirazka: modul.prirazka }))}
            onNakup={(c) => {
              if (cena.predajMj !== null) zmen(nastavNakupPrepisu(konfig, cena.kluc, c, cena.predajMj, { snimka: cena.snimka, prirazka: modul.prirazka }))
            }}
            ulozenie={ulozitDoSpravy && prepis ? ulozitDoSpravy({ druh: 'cena', modul: kod, verziaId: data.verziaId, kluc: cena.kluc, predajMj: prepis.predajMj, nakupMj: prepis.nakupMj }) : null}
          />
        </span>
        <span ref={sumaRef} className="-mr-1 ml-auto whitespace-nowrap rounded-md px-1 text-[19px] font-extrabold tracking-[-0.01em] num" data-rz="suma-dlazdice">
          {eur(suma)}
        </span>
      </div>
      )}
    </>
  )
}

/** Riadok položky cenníka pod počtom („Lišta prechodová · EGGER“) – údaje položky ako na karte. */
function PolozkaDlazdice({ katalog, nazov }: { katalog: string | null; nazov: string | undefined }) {
  const { data } = useDynamicky()
  const polozka = katalog === null ? undefined : data.konfigurator.polozkyDefinicie[katalog]
  const meno = nazov ?? polozka?.nazov
  if (!meno) return null
  const udaje = udajePolozky(polozka)
  return (
    <p className="text-[13px] text-ink-2" data-rz="polozka-doplnku">
      <b className="font-bold text-ink">{meno}</b>
      {udaje && <> · {udaje}</>}
    </p>
  )
}

/**
 * Počítadlo s živým návrhom (docs/KONFIGURATOR-PODLAHA.md §5 – prechodové lišty, `odvodene.pocetMiestnosti`): − číslo +
 * od 0 nad vlastným množstvom výskytu (`nastavVlastneMnozstvo`, písanie nestratí focus), bez zmeny veta „Návrh: 2 –
 * o jednu menej než miestností s novou podlahou“ (pri jednej miestnosti veta z definície), po zmene „upravené · návrh 2 ·
 * podľa návrhu“ (`prepniVlastneMnozstvo` – vráti návrh). Čísla z jadra (`VysledokVyskytu.navrh`).
 */
function PocetSNavrhom({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { konfig, zmen, upravy, definicia } = useDynamicky()
  const n = kusy(vysledok)
  const veta = vetaNavrhu(definicia, dl, vysledok)
  const vetaRef = useZvyraznenie<HTMLParagraphElement>(`vn:${vyskyt.id}`, veta?.text ?? '')
  const nastav = (q: string) => {
    if (!d(q).isInteger() || d(q).isNeg() || !vRozsahu(q, 'mnozstvo')) return
    zmen(nastavVlastneMnozstvo(konfig, dl.id, vyskyt.id, q))
  }
  const krok = (smer: 1 | -1, text: string) => {
    const t = parseNum(text) ?? n
    nastav(cislo(d(t).plus(smer)))
  }
  const tlacidlo = 'grid size-11 place-items-center rounded-xl bg-card text-ink ramik-pola transition-colors duration-150 hover:text-accent disabled:cursor-default disabled:opacity-40 disabled:hover:text-ink'
  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-2" data-rz="pocitadlo">
        {upravy ? (
          <>
            <button type="button" aria-label={`O kus menej – ${dl.nazov}`} disabled={d(n).lte(0)} onClick={() => krok(-1, n)} className={tlacidlo} data-rz="kus-menej">
              <Icon name="minus" size={18} />
            </button>
            <PoleCisla
              hodnota={fcislo(n, 0, 3)}
              onPotvrd={(text) => {
                const q = parseNum(text)
                if (q !== null && !d(q).eq(n)) nastav(q)
              }}
              onSipka={(smer, text) => krok(smer, text)}
              nazov={`Počet (${jednotkaPoctu(n, vysledok.mj)}) – ${dl.nazov}`}
              sirka="w-[44px]"
              stred
              inputMode="numeric"
              upravene={vyskyt.vlastne !== null}
              kluc={`kusy:${vyskyt.id}`}
              rz="kusy"
            />
            <button type="button" aria-label={`O kus viac – ${dl.nazov}`} onClick={() => krok(1, n)} className={tlacidlo} data-rz="kus-viac">
              <Icon name="plus" size={18} />
            </button>
            <span className="text-[13px] font-semibold text-ink-2">{jednotkaPoctu(n, vysledok.mj)}</span>
          </>
        ) : (
          <span className="font-bold num">{textMnozstva(n, vysledok.mj)}</span>
        )}
      </div>
      {veta &&
        (veta.upravene ? (
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-ink-2 num" data-rz="veta-navrhu">
            <Chip tone="neutral">upravené</Chip>
            <span>{veta.text}</span>
            {upravy && (
              <button type="button" className={ODKAZ_POLA} onClick={() => zmen(prepniVlastneMnozstvo(konfig, dl.id, vyskyt.id, vysledok.mnozstvo))} data-rz="podla-navrhu">
                podľa návrhu<span className="sr-only"> – {dl.nazov}</span>
              </button>
            )}
          </span>
        ) : (
          <p ref={vetaRef} className="-mx-1 rounded-md px-1 text-[13px] text-ink-2 num" data-rz="veta-navrhu">
            {veta.text}
          </p>
        ))}
    </div>
  )
}
