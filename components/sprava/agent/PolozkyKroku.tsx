'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, VyberPola } from '@/components/ui/Pole'
import { hladajVCenniku } from '@/lib/cennik'
import { eur, mjL, plural } from '@/lib/kalkulacia/format'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { koeficientZTextu } from '@/lib/sprava/vstupy'
import { nazovVymery, textKoeficientu } from '@/lib/zostavy'
import type { BeznaVymera, DruhPravidla } from '@/lib/zostavy/typy'
import { posunRiadok, zmenDruh } from '../konfiguratory/formularZostavy'
import { riadokZCennika, type RiadokPolozkyKroku } from './formular'

/** Najviac výsledkov hľadania naraz (ďalšie spresní hľadanie). */
const NAJVIAC_VYSLEDKOV = 8

const DRUHY: readonly { druh: DruhPravidla; text: string }[] = [
  { druh: 'cennik', text: 'Ako v cenníku' },
  { druh: 'pevne', text: 'Pevné množstvo' },
  { druh: 'vymera', text: 'Z výmery zákazky' },
]

export type PolozkyKrokuProps = {
  riadky: readonly RiadokPolozkyKroku[]
  onZmen: (riadky: RiadokPolozkyKroku[]) => void
  /** aktívne položky cenníka konfigurátora; null = načítava sa */
  cennik: readonly PolozkaKonfiguratora[] | null
  bezneVymery: readonly BeznaVymera[]
  /** hlášky pri poliach (`polozky.<i>.pravidlo.<pole>`, `polozky`) */
  chyby: Readonly<Record<string, string>>
  nazovKonfiguratora: string
}

/**
 * Položky kroku „Pridať položky“ – prvky editora zostáv (Správa → Konfigurátory → Zostavy): zoznam položiek v poradí,
 * pri každej množstvo (ako v cenníku / pevné množstvo / z výmery zákazky × koeficient), Hore / Dole, Odobrať; pod ním
 * pridanie položky z cenníka konfigurátora hľadaním. Všetko lokálne – uloží ho tlačidlo panela.
 */
export function PolozkyKroku({ riadky, onZmen, cennik, bezneVymery, chyby, nazovKonfiguratora }: PolozkyKrokuProps) {
  const id = useId()
  const [dotaz, setDotaz] = useState('')
  const [oznam, setOznam] = useState('')
  const zoznamRef = useRef<HTMLUListElement>(null)
  const vKroku = useMemo(() => new Set(riadky.map((p) => p.katalogPolozkaId)), [riadky])
  const vysledky = useMemo(() => (cennik ? hladajVCenniku(cennik, dotaz).filter((p) => !vKroku.has(p.id)) : []), [cennik, dotaz, vKroku])
  const cennikPodlaId = useMemo(() => new Map((cennik ?? []).map((p) => [p.id, p])), [cennik])
  const nazovKodu = (k: string) => nazovVymery(k, [], bezneVymery)

  const zmenRiadok = (i: number, z: (r: RiadokPolozkyKroku) => RiadokPolozkyKroku) => onZmen(riadky.map((r, j) => (j === i ? z(r) : r)))
  const pridaj = (p: PolozkaKonfiguratora) => {
    onZmen([...riadky, riadokZCennika(p)])
    setOznam(`Pridaná položka ${p.nazov}. V kroku je ${plural(riadky.length + 1, 'položka', 'položky', 'položiek')}.`)
  }
  const odober = (i: number) => {
    const r = riadky[i]
    flushSync(() => onZmen(riadky.filter((_, j) => j !== i)))
    setOznam(`Odobratá položka ${r?.nazov ?? ''}.`)
    const tlacidla = zoznamRef.current?.querySelectorAll<HTMLElement>('[data-rz="odobrat-z-kroku"]')
    const ciel = tlacidla?.[Math.min(i, (tlacidla?.length ?? 1) - 1)] ?? document.getElementById(`${id}-hladat`)
    ciel?.focus()
  }
  const posun = (i: number, smer: -1 | 1) => {
    const r = riadky[i]
    flushSync(() => onZmen(posunRiadok(riadky, i, smer)))
    const ciel = Math.max(0, Math.min(riadky.length - 1, i + smer))
    setOznam(`${r?.nazov ?? ''} je na ${ciel + 1}. mieste z ${riadky.length}.`)
    zoznamRef.current?.querySelectorAll<HTMLElement>('[data-poradie-kroku]')[ciel]?.querySelector<HTMLElement>(`[data-smer="${smer === -1 ? 'hore' : 'dole'}"]`)?.focus()
  }

  return (
    <div data-rz="polozky-kroku">
      <section aria-labelledby={`${id}-p`}>
        <h3 id={`${id}-p`} className="text-[15px] font-extrabold text-ink">
          Položky ({riadky.length})
        </h3>
        <p className="mt-0.5 text-[13px] font-medium text-ink-2">Skript ich pridá v tomto poradí. Položku, ktorá už v zákazke je, preskočí.</p>
        {riadky.length === 0 ? (
          <p className={cx('mt-2 text-sm font-medium', chyby.polozky ? 'text-error' : 'text-ink-2')}>{chyby.polozky ?? 'Krok zatiaľ nemá položky – pridajte ich z cenníka nižšie.'}</p>
        ) : (
          <ul ref={zoznamRef} className="mt-2 flex flex-col rounded-card border border-line bg-card" aria-label="Položky kroku">
            {riadky.map((r, i) => (
              <RiadokPolozky
                key={r.katalogPolozkaId}
                r={r}
                index={i}
                pocet={riadky.length}
                chyby={chyby}
                nazovKodu={nazovKodu}
                bezneVymery={bezneVymery}
                cena={cennikPodlaId.get(r.katalogPolozkaId) ?? null}
                datalist={`${id}-vymery`}
                onZmen={(z) => zmenRiadok(i, z)}
                onOdober={() => odober(i)}
                onPosun={(smer) => posun(i, smer)}
              />
            ))}
          </ul>
        )}
        <datalist id={`${id}-vymery`}>
          {bezneVymery.map((b) => (
            <option key={b.kod} value={b.kod} label={b.nazov} />
          ))}
        </datalist>
        <p role="status" className="sr-only">
          {oznam}
        </p>
      </section>

      <section aria-labelledby={`${id}-c`} className="mt-6" data-rz="pridat-do-kroku">
        <h3 id={`${id}-c`} className="text-[15px] font-extrabold text-ink">
          Pridať položku z cenníka
        </h3>
        <label className="relative mt-2 block">
          <span className="sr-only">Hľadať v cenníku konfigurátora {nazovKonfiguratora}</span>
          <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
          <input
            id={`${id}-hladat`}
            type="search"
            value={dotaz}
            onChange={(e) => setDotaz(e.currentTarget.value)}
            placeholder="Názov, kód alebo výrobca"
            autoComplete="off"
            className={cx(TRIEDA_POLA, 'pl-11')}
          />
        </label>
        {cennik === null ? (
          <p role="status" className="mt-2 px-1 text-[13px] font-medium text-ink-2">
            Načítava sa cenník…
          </p>
        ) : vysledky.length === 0 ? (
          <p className="mt-2 px-1 text-[13px] font-medium text-ink-2">{cennik.length === 0 ? 'Cenník konfigurátora je prázdny.' : dotaz.trim() ? 'V cenníku konfigurátora nič také nie je.' : 'Všetky položky cenníka už v kroku sú.'}</p>
        ) : (
          <ul className="mt-2 flex flex-col rounded-card border border-line bg-card" aria-label="Položky cenníka">
            {vysledky.slice(0, NAJVIAC_VYSLEDKOV).map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-t border-line-2 py-2 pl-4 pr-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold [overflow-wrap:anywhere]">{p.nazov}</span>
                  <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere] num">
                    {[p.sekcia || 'nezaradené', mjL(p.mj), p.predajMj === null ? 'bez ceny' : `${eur(p.predajMj)} / ${mjL(p.mj)}`].join(' · ')}
                  </span>
                </span>
                <Button variant="pridat" size="sm" onClick={() => pridaj(p)} className="shrink-0">
                  + Pridať<span className="sr-only"> {p.nazov}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {vysledky.length > NAJVIAC_VYSLEDKOV && <p className="mt-1 px-1 text-[13px] font-medium text-ink-2">… a ďalších {vysledky.length - NAJVIAC_VYSLEDKOV} – spresnite hľadanie.</p>}
      </section>
    </div>
  )
}

function RiadokPolozky({
  r,
  index,
  pocet,
  chyby,
  nazovKodu,
  bezneVymery,
  cena,
  datalist,
  onZmen,
  onOdober,
  onPosun,
}: {
  r: RiadokPolozkyKroku
  index: number
  pocet: number
  chyby: Readonly<Record<string, string>>
  nazovKodu: (kod: string) => string
  bezneVymery: readonly BeznaVymera[]
  cena: PolozkaKonfiguratora | null
  datalist: string
  onZmen: (z: (r: RiadokPolozkyKroku) => RiadokPolozkyKroku) => void
  onOdober: () => void
  onPosun: (smer: -1 | 1) => void
}) {
  const id = useId()
  const cesta = (pole: string) => chyby[`polozky.${index}.pravidlo.${pole}`] ?? null
  const k = koeficientZTextu(r.koeficient)
  const znamy = bezneVymery.some((b) => b.kod === r.kod.trim())
  return (
    <li className="border-t border-line-2 py-3 pl-4 pr-2 first:border-t-0" data-polozka-kroku={r.nazov}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="pt-2 text-[15px] font-bold text-ink [overflow-wrap:anywhere]">{r.nazov}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink-2 num">
            <span className="[overflow-wrap:anywhere]">
              {[r.sekcia || null, r.mj ? mjL(r.mj) : null, cena ? (cena.predajMj === null ? 'bez ceny' : `${eur(cena.predajMj)} / ${mjL(r.mj)}`) : null].filter(Boolean).join(' · ')}
            </span>
            {!r.aktivna && <Chip tone="upozornenie">archivovaná – preskočí sa</Chip>}
            {r.aktivna && r.vInom && <Chip tone="upozornenie">v inom konfigurátore – preskočí sa</Chip>}
          </p>
        </div>
        <span className="flex shrink-0" data-poradie-kroku={r.katalogPolozkaId}>
          <button
            type="button"
            data-smer="hore"
            aria-label={`Posunúť ${r.nazov} vyššie`}
            aria-disabled={index === 0 || undefined}
            onClick={() => index > 0 && onPosun(-1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="-rotate-90" />
          </button>
          <button
            type="button"
            data-smer="dole"
            aria-label={`Posunúť ${r.nazov} nižšie`}
            aria-disabled={index === pocet - 1 || undefined}
            onClick={() => index < pocet - 1 && onPosun(1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="rotate-90" />
          </button>
          <button type="button" data-rz="odobrat-z-kroku" aria-label={`Odobrať ${r.nazov} z kroku`} onClick={onOdober} className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2">
            <Icon name="zavriet" size={16} />
          </button>
        </span>
      </div>

      <VyberPola
        popis="Množstvo"
        id={`${id}-druh`}
        value={r.druh}
        onChange={(e) => {
          const druh = e.currentTarget.value as DruhPravidla
          onZmen((x) => zmenDruh(x, druh))
        }}
        className="mt-2 pr-2"
      >
        {DRUHY.map((d) => (
          <option key={d.druh} value={d.druh}>
            {d.text}
          </option>
        ))}
      </VyberPola>
      {r.druh === 'pevne' && (
        <Pole
          popis="Pevné množstvo"
          inputMode="decimal"
          value={r.mnozstvo}
          onChange={(e) => {
            const mnozstvo = e.currentTarget.value
            onZmen((x) => ({ ...x, mnozstvo }))
          }}
          jednotka={r.mj ? mjL(r.mj) : undefined}
          chyba={cesta('mnozstvo')}
          className="mt-2 max-w-48"
        />
      )}
      {r.druh === 'vymera' && (
        <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-2 pr-2">
          <Pole
            popis="Kód výmery"
            list={datalist}
            value={r.kod}
            spellCheck={false}
            onChange={(e) => {
              const kod = e.currentTarget.value
              onZmen((x) => ({ ...x, kod }))
            }}
            chyba={cesta('kod')}
            placeholder="napr. steny"
            className="min-w-0 flex-1 basis-40"
          />
          <Pole
            popis="Koeficient"
            inputMode="decimal"
            value={r.koeficient}
            onChange={(e) => {
              const koeficient = e.currentTarget.value
              onZmen((x) => ({ ...x, koeficient }))
            }}
            chyba={cesta('koeficient')}
            placeholder="1"
            className="w-28 shrink-0"
          />
        </div>
      )}
      <p className="mt-1 pr-2 text-[13px] font-medium text-ink-2" data-rz="popis-pravidla">
        {r.druh === 'cennik' &&
          (r.predvolenaVazba
            ? `Ako „Pridať“ v konfigurátore: z výmery ${nazovKodu(r.predvolenaVazba)}, ak ju zákazka má, inak predvolené množstvo z cenníka.`
            : 'Ako „Pridať“ v konfigurátore: predvolené množstvo z cenníka (inak 1).')}
        {r.druh === 'pevne' && 'Vždy toto množstvo – v zákazke sa dá zmeniť.'}
        {r.druh === 'vymera' &&
          r.kod.trim() !== '' &&
          (k === null || k === '1'
            ? `${znamy ? nazovKodu(r.kod.trim()) : `Výmera „${r.kod.trim()}“`} – množstvo sa naviaže na výmeru a zmení sa s ňou.`
            : `${znamy ? nazovKodu(r.kod.trim()) : `Výmera „${r.kod.trim()}“`} × ${textKoeficientu(k)} – vloží sa vypočítané číslo, so zmenou výmery sa neprepočíta.`)}
        {r.druh === 'vymera' && r.kod.trim() === '' && 'Kód výmery zákazky, napríklad „steny“; koeficient 1,1 = rezerva 10 %.'}
      </p>
    </li>
  )
}
