'use client'

import { useCallback, useEffect, useMemo, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Stranka } from '@/components/ram/Stranka'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import type { Polozka } from '@/lib/kalkulacia'
import { pct } from '@/lib/kalkulacia/format'
import { cielPosunu, kurzorPola, posunMriezky, preskocRiadky } from '@/lib/konfigurator/mriezka'
import { nazvyRegionovSekcii } from '@/lib/konfigurator/modul'
import { HLASKA_GENEROVANEHO, jeGenerovany } from '@/lib/konfigurator/riadok'
import { cisloKonfiguratora } from '@/lib/konfigurator/skladanie'
import { maVazbyNaVymery } from '@/lib/konfigurator/vymery'
import { vlozZoSchranky } from '@/lib/operacie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from './KonfiguratorKontext'
import { oznamCitacke } from './oznamenie'
import { SectionCard } from './SectionCard'
import { TRIEDA_NADPISU } from './Skladanie'
import { ModulBezSekcii, PridatSekciu, useSpravaSekcii } from './SpravaSekcii'
import { PasUkladaniaSamostatny } from '@/components/ram/PasUkladania'
import { StavUkladania, TichyStavUkladania } from './StavUkladania'
import { UpozorneniePrirazky } from './UpozorneniePrirazky'
import { VymeryBytu } from './VymeraChip'

/** Ako dlho ostane tichá hláška pri preskočenom generovanom riadku (potom zmizne; čítačka ju dostala hneď). */
const TRVANIE_HLASKY = 6000

/** Počet riadkov vloženého textu (ako ich číta `vlozZoSchranky`: bez \r a koncových prázdnych riadkov). */
function pocetVlozenychRiadkov(text: string): number {
  return text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').length
}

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
 *
 * Dynamický konfigurátor (docs/KONFIGURATOR-DYNAMICKY.md §6.5): generované riadky sú iba na čítanie (bunky bez polí,
 * „Upraviť v konfigurátore“), pôvodné položky sa upravujú ako doteraz – tabuľka je jediné miesto, kde sa dajú upraviť
 * (rozhodnutie 3). Posun hore / dole a vloženie stĺpca generované riadky preskočia; pri preskočenom riadku je pod jeho
 * názvom chvíľu tichá hláška „Riadok vzniká z voľby konfigurátora – zmeňte voľbu.“ (čítačka ju dostane oznámením).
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

  // poradie prvého riadku každej sekcie v otvorených sekciách (`data-r`) a generované riadky podľa poradia (bez polí)
  const rozlozenie = useMemo(
    () =>
      (vysledokModulu?.sekcie ?? []).map((s) => ({
        sekcia: s,
        polozky: s.polozky.map((id) => podlaId.get(id)).filter((p): p is Polozka => p !== undefined),
      })),
    [vysledokModulu, podlaId],
  )
  const { prveRiadky, generovane } = useMemo(() => {
    const prve: number[] = []
    const gen = new Map<number, string>()
    let r = 0
    for (const { sekcia, polozky } of rozlozenie) {
      prve.push(r)
      if (!otvorene.has(sekcia.sekciaId)) continue
      for (const p of polozky) {
        if (jeGenerovany(p)) gen.set(r, p.id)
        r++
      }
    }
    return { prveRiadky: prve, generovane: gen }
  }, [rozlozenie, otvorene])

  // tichá hláška pri preskočenom generovanom riadku (id riadku, pod ktorého názvom je)
  const [hlaska, setHlaska] = useState<string | null>(null)
  useEffect(() => {
    if (hlaska === null) return
    const t = setTimeout(() => setHlaska(null), TRVANIE_HLASKY)
    return () => clearTimeout(t)
  }, [hlaska])
  const ukazHlasku = (polozkaId: string | null) => {
    setHlaska(polozkaId)
    if (polozkaId !== null) oznamCitacke(korenRef.current, HLASKA_GENEROVANEHO)
  }

  const naKlaves = (e: KeyboardEvent<HTMLDivElement>) => {
    const pole = bunkaMriezky(e.target)
    if (!pole || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const z = { riadok: Number(pole.dataset.r), stlpec: Number(pole.dataset.c) }
    const posun = posunMriezky(e.key, z, kurzorPola(pole, pole.dataset.uprava === '1'))
    if (!posun) return
    // hore / dole cez generované riadky (nemajú polia) na najbližší riadok s bunkou
    const smer = posun.riadok > z.riadok ? 1 : -1
    const preskok = posun.smer === 0 ? preskocRiadky(posun.riadok, smer, (r) => generovane.has(r)) : { riadok: posun.riadok, preskocene: 0 }
    const koren = korenRef.current
    const najdi = (r: number, c: number) => koren?.querySelector<HTMLInputElement>(`[data-r="${r}"][data-c="${c}"]`) ?? null
    const ciel = cielPosunu({ ...posun, riadok: preskok.riadok }, (r, c) => (najdi(r, c)?.offsetParent ?? null) !== null)
    e.preventDefault()
    ukazHlasku(preskok.preskocene > 0 ? (generovane.get(posun.riadok) ?? null) : null)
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
    // kľúče buniek toho istého stĺpca od tohto riadku nadol (viditeľné, v poradí riadkov); generované riadky sa
    // preskočia – hodnota ide do ďalšej bunky, ktorá sa písať dá
    const riadkov = pocetVlozenychRiadkov(text)
    const kluce: string[] = []
    let preskoceny: string | null = null
    for (let i = r; kluce.length < riadkov; i++) {
      const gen = generovane.get(i)
      if (gen !== undefined) {
        preskoceny ??= gen
        continue
      }
      const bunka = koren.querySelector<HTMLInputElement>(`[data-r="${i}"][data-c="${c}"]`)
      if (!bunka) break
      kluce.push(bunka.dataset.k as string)
    }
    const operacie = vlozZoSchranky(obchod.stav().rozpocet, kod, kluce, text)
    if (operacie === null) return // nie je to tabuľka – prehliadač vloží text normálne
    e.preventDefault()
    ukazHlasku(preskoceny)
    vykonaj(operacie)
  }

  if (!modul || !vysledokModulu) return null
  const sGenerovanymi = modul.polozky.some(jeGenerovany)

  return (
    <Stranka className="@container">
      <HlavickaRamu
        kontext={
          <OdkazSpat text="Späť na skladanie" onClick={() => prejdi({ pohlad: 'skladanie' })} rz="spat-na-skladanie" />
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
        <div className="flex min-w-0 items-start gap-3.5">
          <IkonaKonfiguratora cislo={katalog.cislo} velkost="lg" className="mt-0.5" />
          <div className="min-w-0">
            <h1 tabIndex={-1} data-rz="nadpis-kroku" className={TRIEDA_NADPISU}>
              {/* číslo tichou farbou ako v nastavení konfigurátora v Správe („05 Podlaha“) */}
              <span className="text-ink-2 num">{cisloKonfiguratora(katalog.cislo)}</span> {katalog.nazov}
            </h1>
            <p className="mt-1.5 text-base font-medium text-ink-2">
              {upravy ? (
                <>
                  Tabuľka všetkých riadkov konfigurátora – bunky upravíte priamo, Enter a šípky sa posúvajú.
                  {sGenerovanymi && ' Riadky z konfigurátora meníte voľbou v konfigurátore, tu im dopíšete výkres a poznámky.'}
                </>
              ) : (
                // iba na čítanie (Čitateľ, odoslaná verzia) – bez sľubu úprav (kolo k19 C8)
                'Tabuľka všetkých riadkov konfigurátora – Enter a šípky sa posúvajú po bunkách.'
              )}
            </p>
          </div>
        </div>
      </HlavickaRamu>
      <StavUkladania bezTichehoStavu />
      {interne && <UpozorneniePrirazky />}
      {maVazbyNaVymery(modul.polozky) && <VymeryBytu />}
      {/* nadpis zoznamu sekcií pre čítačky: hlavičky sekcií (h3) tak nasledujú h2 aj bez pásu výmer (axe heading-order) */}
      <h2 className="sr-only">Sekcie a položky</h2>
      {rozlozenie.length > 0 ? (
        <>
          {/* bez úprav (Čitateľ, odoslaná verzia): bunky tichou plochou bez rámika ako polia iba na čítanie inde – kolo k19 C8 */}
          <div className={cx('mt-6 flex flex-col gap-3.5', !upravy && '[&_input:read-only]:bg-card-2 [&_input:read-only]:shadow-none')} onKeyDown={naKlaves} onPaste={naVlozenie}>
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
                hlaskaPreRiadok={hlaska}
              />
            ))}
          </div>
          {upravy && <PridatSekciu sprava={sprava} className="mt-3" />}
        </>
      ) : (
        <ModulBezSekcii sprava={sprava} upravy={upravy} />
      )}
      {/* Tabuľka nemá spodnú lištu – stav ukladania a hláška obchodu pri spodku okna (kolo k23 a-A2, a-A3) */}
      <PasUkladaniaSamostatny className="mt-6" />
    </Stranka>
  )
}
