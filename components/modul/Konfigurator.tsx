'use client'

import { useCallback, useMemo, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Pripravuje } from '@/components/shell/Pripravuje'
import { cx } from '@/components/ui/cx'
import type { Polozka } from '@/lib/kalkulacia'
import { cielPosunu, kurzorPola, posunMriezky } from '@/lib/konfigurator/mriezka'
import { nazvyRegionovSekcii } from '@/lib/konfigurator/modul'
import { maVazbyNaVymery } from '@/lib/konfigurator/vymery'
import { vlozZoSchranky } from '@/lib/operacie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { PohladKonfigurator } from './vyber/PohladKonfigurator'
import { MarkupControl } from './MarkupControl'
import { NotesCard } from './NotesCard'
import { PaymentsTimeline } from './PaymentsTimeline'
import { useKonfigurator } from './KonfiguratorKontext'
import { SectionCard } from './SectionCard'
import { ModulBezSekcii, PridatSekciu, useSpravaSekcii } from './SpravaSekcii'
import { StavUkladania } from './StavUkladania'
import { TermCard } from './TermCard'
import { UndoButton } from './UndoButton'
import { UpozorneniePrirazky } from './UpozorneniePrirazky'
import { ViewToggle } from './ViewToggle'
import { VymeryBytu } from './VymeraChip'

export type KonfiguratorProps = {
  /**
   * Náhľad pre klienta (ClientPreview) – vykreslí ho iný komponent zo serverom zostaveného objektu bez nákupných cien,
   * prirážok a zisku (R40). Kým nie je, ukáže sa zástupný blok.
   */
  nahladPreKlienta?: ReactNode
}

const bezOdberu = () => () => {}

/** Bunka mriežky z udalosti (input s `data-r` a `data-c`). */
function bunkaMriezky(ciel: EventTarget): HTMLInputElement | null {
  return ciel instanceof HTMLInputElement && ciel.dataset.r !== undefined && ciel.dataset.c !== undefined ? ciel : null
}

/**
 * Konfigurátor modulu – všetko pod hlavičkou (R49 – rovnaký pre všetkých 18 modulov): lišta s prirážkou, pohľadom
 * (Konfigurátor · Tabuľka · Pre klienta, KONCEPT-2 §3) a Späť; stav ukladania; potom zvolený pohľad – výber
 * z cenníka (`PohladKonfigurator`, predvolený), mriežka (`Tabulka`, vzor „1 · Stavba – práca“, Main:408–622) alebo
 * náhľad pre klienta. Musí byť vnútri `KonfiguratorProvider`.
 */
export function Konfigurator({ nahladPreKlienta }: KonfiguratorProps) {
  const { kod, pohlad, korenRef } = useKonfigurator()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const maVysledok = useVysledok((v) => v.moduly[kod] !== undefined)
  // po hydratácii (testy čakajú na `data-pripravene`, kým začnú klikať)
  const pripravene = useSyncExternalStore(bezOdberu, () => true, () => false)

  if (!modul || !maVysledok) return null

  return (
    <div ref={korenRef} data-rz="konfigurator" data-modul={kod} data-pohlad={pohlad} data-pripravene={pripravene || undefined}>
      {/* v Konfigurátore od 1 280 px je prepínač a Späť v riadku s „Rozcestník“ (ListaHore), prirážka v súhrne */}
      <div
        data-rise
        className={cx(
          'mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl bg-card p-3 elev-card @tab:px-5',
          pohlad === 'konfigurator' && '@desk:hidden',
        )}
      >
        {/* v Konfigurátore je prirážka od 1 280 px v súhrne vpravo */}
        <div className={pohlad === 'konfigurator' ? 'contents @desk:hidden' : 'contents'}>
          <MarkupControl />
        </div>
        <ViewToggle />
        <UndoButton />
      </div>
      <StavUkladania />
      {pohlad !== 'klient' && <UpozorneniePrirazky />}

      {pohlad === 'konfigurator' ? (
        <PohladKonfigurator />
      ) : pohlad === 'tabulka' ? (
        <Tabulka />
      ) : (
        (nahladPreKlienta ?? (
          // miesto náhľadu pre klienta (Main:627) – ClientPreview vykreslí iná vetva
          <div data-rise data-rz="nahlad-pre-klienta" className="mx-auto mt-6 max-w-[940px]">
            <Pripravuje className="@tab:p-10">
              <h2 className="font-display text-[26px] font-extrabold tracking-tight">{modul.nazov}</h2>
            </Pripravuje>
          </div>
        ))
      )}
    </div>
  )
}

/**
 * Prepínač pohľadu a Späť v riadku s tlačidlom „Rozcestník“ – iba v pohľade Konfigurátor od 1 280 px (lišta modulu tam
 * nemá prirážku, tá je v súhrne); hlavička modulu ostáva podľa dizajnu a cenník je bez posúvania vidno vyššie.
 * V Tabuľke a v Pre klienta ostáva lišta pod hlavičkou ako v dizajne.
 */
export function ListaHore() {
  const { pohlad } = useKonfigurator()
  if (pohlad !== 'konfigurator') return null
  return (
    <div data-rz="lista-hore" className="ml-auto hidden items-center gap-1 rounded-2xl bg-card p-1 elev-card @desk:flex">
      <ViewToggle />
      <UndoButton />
    </div>
  )
}

/**
 * Pohľad Tabuľka – dnešná mriežka (Main:408–622): výmery bytu (iba v module s väzbou na výmeru, R50), sekcie
 * s riadkami a „Pridať sekciu“, prázdny modul s tichou vetou (R57), poznámky, termín a platobné podmienky.
 *
 * Mriežka (Main:1602–1629): Enter / ↓ / ↑ o riadok, ← → na okraji textu o stĺpec (skryté stĺpce preskočí), F2 režim
 * úpravy, Esc zahodí; vloženie stĺpca zo schránky (TSV) = jeden krok histórie.
 */
function Tabulka() {
  const obchod = useObchod()
  const { kod, otvorene, korenRef, vykonaj, upravy } = useKonfigurator()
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
  const sekcie = rozlozenie.map(({ sekcia, polozky }, i) => (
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
  ))

  return (
    <>
      {maVazbyNaVymery(modul.polozky) && <VymeryBytu />}
      {/* nadpis zoznamu sekcií pre čítačky: hlavičky sekcií (h3) tak nasledujú h2 aj bez pásu výmer (R50, axe heading-order) */}
      <h2 className="sr-only">Položky</h2>
      {sekcie.length > 0 ? (
        <>
          <div className="mt-7 flex flex-col gap-3" onKeyDown={naKlaves} onPaste={naVlozenie}>
            {sekcie}
          </div>
          {upravy && <PridatSekciu sprava={sprava} className="mt-3" />}
        </>
      ) : (
        <ModulBezSekcii sprava={sprava} upravy={upravy} />
      )}
      <div className="mt-7 grid gap-4 @lap:grid-cols-3">
        <NotesCard />
        <TermCard />
        <PaymentsTimeline />
      </div>
    </>
  )
}
