'use client'

import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { Badge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { useRoll } from '@/lib/anim/useRoll'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokModulu, VysledokSekcie } from '@/lib/kalkulacia'
import { eur, pct, plural } from '@/lib/kalkulacia'
import { stitokBezCeny } from '@/lib/konfigurator/riadok'
import { ItemRow, MRIEZKA_HLAVICKY } from './ItemRow'
import { useKonfigurator } from './KonfiguratorKontext'
import { OvladanieSekcie, type SpravaSekcii } from './SpravaSekcii'

export type SectionCardProps = {
  sekcia: VysledokSekcie
  /** prístupný názov regiónu – názov sekcie, pri rovnakých názvoch v module s poradovým číslom (`nazvyRegionovSekcii`) */
  nazovRegionu: string
  /** položky sekcie v poradí (id → položka a výsledok enginu) */
  polozky: readonly Polozka[]
  vysledokModulu: VysledokModulu
  /** poradové čísla položiek v module (id → 1 …) */
  cisla: ReadonlyMap<string, number>
  /** `data-r` prvého riadku sekcie (poradie v otvorených sekciách) */
  prvyRiadok: number
  /** poradie sekcie od 1 („01“) */
  poradie: number
  prirazkaModulu: Cislo
  vymery: VyhodnoteneVymery
  nazovVymery: (kod: string) => string
  /** ručná správa sekcií (R57): ⋯ s Premenovať / Odstrániť sekciu, pole názvu, potvrdenie */
  sprava: SpravaSekcii
}

/** Suma, ktorá sa pri zmene pretočí (280 ms) a zasvieti farbou skupiny (Main:1095–1111). */
function RolovanaSuma({ hodnota, className }: { hodnota: Cislo; className: string }) {
  const ref = useRoll<HTMLSpanElement>(hodnota, eur)
  return (
    <span ref={ref} className={className}>
      {eur(hodnota)}
    </span>
  )
}

/**
 * Zbaliteľná sekcia (Main:467–575): hlavička s počtom položiek, štítkom „N bez ceny“, podielom na module (od 768 px),
 * nákladom (od 1 024 px) a predajom; telo s hlavičkou stĺpcov, riadkami a „Pridať položku“ (R23) s tlačidlom ⋯ na
 * premenovanie a odstránenie sekcie (R57; hlavička ostáva podľa dizajnu). Prázdna sekcia hlavičku stĺpcov nemá. Sumy
 * sekcie sa pri zmene pretočia, rozbalenie klikom má animáciu (opacity, y −8 → 0, 220 ms).
 */
export function SectionCard({
  sekcia,
  nazovRegionu,
  polozky,
  vysledokModulu,
  cisla,
  prvyRiadok,
  poradie,
  prirazkaModulu,
  vymery,
  nazovVymery,
  sprava,
}: SectionCardProps) {
  const { otvorene, prepniSekciu, animujRozbalenie, upravy, pridajPolozku } = useKonfigurator()
  const ref = useRef<HTMLElement>(null)
  const otvorena = otvorene.has(sekcia.sekciaId)

  const prepni = () => {
    let otvorit = false
    flushSync(() => {
      otvorit = prepniSekciu(sekcia.sekciaId)
    })
    const telo = ref.current?.querySelector('[data-secbody]')
    if (otvorit && telo) animujRozbalenie(telo)
  }

  return (
    <section ref={ref} data-rise data-sec={sekcia.sekciaId} className="rounded-3xl bg-card elev-card" aria-label={nazovRegionu}>
      <h3 className="m-0">
        <button
          type="button"
          onClick={prepni}
          aria-expanded={otvorena}
          className="flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl px-4 py-3 text-left @tab:px-5"
        >
          <Icon name="chevron" className={cx('shrink-0 text-ink-3', otvorena && 'rotate-90')} />
          <span className="font-display text-sm font-bold text-ink-3 num">{String(poradie).padStart(2, '0')}</span>
          {/* min-w-0 + zalomenie: dlhý ručne zadaný názov (R57) nepretečie pri 390 px; bežné názvy sa nezmenia */}
          <span className="min-w-0 font-display text-[17px] font-bold tracking-tight wrap-break-word">{sekcia.nazov}</span>
          <span className="text-[13px] text-ink-2">{plural(sekcia.pocetPoloziek, 'položka', 'položky', 'položiek')}</span>
          {sekcia.bezCeny > 0 && (
            <Badge tone="warn" dot="accent">
              {stitokBezCeny(sekcia.bezCeny)}
            </Badge>
          )}
          <span className="ml-auto flex items-center gap-5 text-right">
            <span className="hidden text-[13px] text-ink-2 num @tab:block">{pct(sekcia.podiel)} modulu</span>
            <span className="hidden @lap:block">
              <span className="block text-[11px] leading-4 text-ink-3">náklad</span>
              <RolovanaSuma hodnota={sekcia.naklad.zaokruhlene} className="block text-sm font-medium leading-5 num" />
            </span>
            <span>
              <span className="block text-[11px] leading-4 text-ink-3">predaj</span>
              <RolovanaSuma hodnota={sekcia.predaj.zaokruhlene} className="block font-display text-base font-bold leading-5 num" />
            </span>
          </span>
        </button>
      </h3>
      {otvorena && (
        <div data-secbody className="px-2 pb-3 @tab:px-3">
          {polozky.length > 0 && (
            <div aria-hidden="true" className={MRIEZKA_HLAVICKY}>
              <span>#</span>
              <span>Položka</span>
              <span className="text-right">Množstvo</span>
              <span>MJ</span>
              <span className="hidden text-right @desk:block">Nákup / MJ</span>
              <span className="text-right">Predaj / MJ</span>
              <span className="text-right">Spolu</span>
              <span></span>
            </div>
          )}
          {polozky.map((p, i) => {
            const v = vysledokModulu.polozky[p.id]
            return v ? (
              <ItemRow
                key={p.id}
                polozka={p}
                vysledok={v}
                cislo={cisla.get(p.id) ?? 0}
                riadok={prvyRiadok + i}
                prirazkaModulu={prirazkaModulu}
                vymery={vymery}
                nazovVymery={nazovVymery}
              />
            ) : null
          })}
          {upravy && (
            <OvladanieSekcie
              sekciaId={sekcia.sekciaId}
              nazov={sekcia.nazov}
              nazovRegionu={nazovRegionu}
              pocetPoloziek={polozky.length}
              sprava={sprava}
            >
              {/* R23: dizajn riadok nemá – tvar tlačidla „vrátiť väzbu“ (bg-card-2, farba skupiny), vpravo ⋯ sekcie (R57) */}
              <button
                type="button"
                data-rz="pridat-polozku"
                onClick={() => pridajPolozku(sekcia.sekciaId)}
                className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-card-2 px-3 text-[13px] font-semibold text-(--g-ink)"
              >
                <Icon name="plus" size={14} />
                Pridať položku
              </button>
            </OvladanieSekcie>
          )}
        </div>
      )}
    </section>
  )
}
