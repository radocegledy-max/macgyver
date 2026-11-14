'use client'

import { useCallback, useMemo, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Stranka } from '@/components/ram/Stranka'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import type { Polozka } from '@/lib/kalkulacia'
import { pct } from '@/lib/kalkulacia/format'
import { cielPosunu, kurzorPola, posunMriezky } from '@/lib/konfigurator/mriezka'
import { nazvyRegionovSekcii } from '@/lib/konfigurator/modul'
import { cisloKonfiguratora } from '@/lib/konfigurator/skladanie'
import { maVazbyNaVymery } from '@/lib/konfigurator/vymery'
import { vlozZoSchranky } from '@/lib/operacie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from './KonfiguratorKontext'
import { SectionCard } from './SectionCard'
import { TRIEDA_NADPISU } from './Skladanie'
import { ModulBezSekcii, PridatSekciu, useSpravaSekcii } from './SpravaSekcii'
import { StavUkladania, TichyStavUkladania } from './StavUkladania'
import { UpozorneniePrirazky } from './UpozorneniePrirazky'
import { VymeryBytu } from './VymeraChip'

/** Bunka mriežky z udalosti (input s `data-r` a `data-c`). */
function bunkaMriezky(ciel: EventTarget): HTMLInputElement | null {
  return ciel instanceof HTMLInputElement && ciel.dataset.r !== undefined && ciel.dataset.c !== undefined ? ciel : null
}

/**
 * Tabuľka konfigurátora (`?pohlad=tabulka`, Vzhľad B §4.4) – vedľajší pohľad mimo postupu, do ktorého sa ide z ponuky
 * ⋯ v riadku záložiek skladania („Upraviť v tabuľke“): v prvom riadku tiché „← Späť na skladanie“ a nástroje rámu,
 * nadpis = číslo a názov konfigurátora, potom doterajšia mriežka riadkov v boxoch – výmery bytu (iba pri väzbe na
 * výmeru), sekcie s hlavičkou stĺpcov a riadkami, detail riadku, „Pridať sekciu“. So zapnutými internými údajmi
 * prirážka konfigurátora (vedľajšie tlačidlo pri nadpise – dialóg prirážky) a náklad sekcií.
 *
 * Mriežka (Main:1602–1629): Enter / ↓ / ↑ o riadok, ← → na okraji textu o stĺpec (skryté stĺpce preskočí), F2 režim
 * úpravy, Esc zahodí; vloženie stĺpca zo schránky (TSV) = jeden krok histórie. Obal je kontajner (`@container`) –
 * stĺpec Nákup / MJ je v riadku od šírky 1 024 px, užšie v detaile riadku.
 */
export function TabulkaKonfiguratora() {
  const obchod = useObchod()
  const { kod, katalog, otvorene, korenRef, vykonaj, upravy, prejdi, interne, nastavPrirazku } = useKonfigurator()
  const sprava = useSpravaSekcii()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const vymery = useRozpocet((s) => s.rozpocet.vymery)
  const vysledokModulu = useVysledok((v) => v.moduly[kod])
  const vyhodnoteneVymery = useVysledok((v) => v.vymery)

  const nazovVymery = useCallback((k: string) => vymery.find((v) => v.kod === k)?.nazov ?? k, [vymery])
  const podlaId = useMemo(() => new Map<string, Polozka>((modul?.polozky ?? []).map((p) => [p.id, p])), [modul])
  const cisla = useMemo(() => new Map((vysledokModulu?.poradiePoloziek ?? []).map((id, i) => [id, i + 1])), [vysledokModulu])
  const nazvyRegionov = useMemo(() => nazvyRegionovSekcii(vysledokModulu?.sekcie ?? []), [vysledokModulu])

  const naKlaves = (e: KeyboardEvent<HTMLDivElement>) => {
    const pole = bunkaMriezky(e.target)
    if (!pole || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const posun = posunMriezky(e.key, { riadok: Number(pole.dataset.r), stlpec: Number(pole.dataset.c) }, kurzorPola(pole, pole.dataset.uprava === '1'))
    if (!posun) return
    const koren = korenRef.current
    const najdi = (r: number, c: number) => koren?.querySelector<HTMLInputElement>(`[data-r="${r}"][data-c="${c}"]`) ?? null
    const ciel = cielPosunu(posun, (r, c) => (najdi(r, c)?.offsetParent ?? null) !== null)
    e.preventDefault()
    if (ciel) najdi(ciel.riadok, ciel.stlpec)?.focus()
  }

  const naVlozenie = (e: ClipboardEvent<HTMLDivElement>) => {
    const pole = bunkaMriezky(e.target)
    if (!pole || pole.readOnly) return
    const text = e.clipboardData.getData('text')
    const koren = korenRef.current
    if (!koren) return
    const r = Number(pole.dataset.r)
    const c = pole.dataset.c as string
    // kľúče buniek toho istého stĺpca od tohto riadku nadol (viditeľné, v poradí riadkov)
    const kluce: string[] = []
    for (let i = r; ; i++) {
      const bunka = koren.querySelector<HTMLInputElement>(`[data-r="${i}"][data-c="${c}"]`)
      if (!bunka) break
      kluce.push(bunka.dataset.k as string)
    }
    const operacie = vlozZoSchranky(obchod.stav().rozpocet, kod, kluce, text)
    if (operacie === null) return // nie je to tabuľka – prehliadač vloží text normálne
    e.preventDefault()
    vykonaj(operacie)
  }

  if (!modul || !vysledokModulu) return null

  // poradie prvého riadku každej sekcie v otvorených sekciách (`data-r`)
  const rozlozenie = vysledokModulu.sekcie.map((s) => ({
    sekcia: s,
    polozky: s.polozky.map((id) => podlaId.get(id)).filter((p): p is Polozka => p !== undefined),
  }))
  const prveRiadky = rozlozenie.map((_, i) =>
    rozlozenie.slice(0, i).reduce((sucet, x) => sucet + (otvorene.has(x.sekcia.sekciaId) ? x.polozky.length : 0), 0),
  )

  return (
    <Stranka className="@container">
      <HlavickaRamu
        kontext={
          <button
            type="button"
            data-rz="spat-na-skladanie"
            onClick={() => prejdi({ pohlad: 'skladanie' })}
            className="-ml-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-[13px] font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            <Icon name="spat" size={16} />
            Späť na skladanie
          </button>
        }
        akcie={
          <>
            <TichyStavUkladania className="hidden text-[13px] text-ink-3 md:block" />
            {interne && (
              <button
                type="button"
                aria-haspopup="dialog"
                data-rz="prirazka-tabulky"
                onClick={() => nastavPrirazku(true)}
                className={buttonClass({ variant: 'secondary', className: 'num' })}
              >
                Prirážka konfigurátora <span className="ml-1 font-extrabold text-accent-ink">{pct(modul.prirazka)}</span>
              </button>
            )}
          </>
        }
      >
        <div className="min-w-0">
          <h1 tabIndex={-1} data-rz="nadpis-kroku" className={TRIEDA_NADPISU}>
            {cisloKonfiguratora(katalog.cislo)} {katalog.nazov}
          </h1>
          <p className="mt-1.5 text-base font-medium text-ink-2">Tabuľka všetkých riadkov konfigurátora – bunky upravíte priamo, Enter a šípky sa posúvajú.</p>
        </div>
      </HlavickaRamu>
      <StavUkladania bezTichehoStavu />
      {interne && <UpozorneniePrirazky />}
      {maVazbyNaVymery(modul.polozky) && <VymeryBytu />}
      {/* nadpis zoznamu sekcií pre čítačky: hlavičky sekcií (h3) tak nasledujú h2 aj bez pásu výmer (axe heading-order) */}
      <h2 className="sr-only">Sekcie a položky</h2>
      {rozlozenie.length > 0 ? (
        <>
          <div className="mt-6 flex flex-col gap-3.5" onKeyDown={naKlaves} onPaste={naVlozenie}>
            {rozlozenie.map(({ sekcia, polozky }, i) => (
              <SectionCard
                key={sekcia.sekciaId}
                sekcia={sekcia}
                nazovRegionu={nazvyRegionov.get(sekcia.sekciaId) ?? sekcia.nazov}
                polozky={polozky}
                vysledokModulu={vysledokModulu}
                cisla={cisla}
                prvyRiadok={prveRiadky[i] ?? 0}
                poradie={i + 1}
                prirazkaModulu={modul.prirazka}
                vymery={vyhodnoteneVymery}
                nazovVymery={nazovVymery}
                sprava={sprava}
              />
            ))}
          </div>
          {upravy && <PridatSekciu sprava={sprava} className="mt-3" />}
        </>
      ) : (
        <ModulBezSekcii sprava={sprava} upravy={upravy} />
      )}
    </Stranka>
  )
}
