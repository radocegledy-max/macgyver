'use client'

import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokModulu, VysledokSekcie } from '@/lib/kalkulacia'
import { eur, plural } from '@/lib/kalkulacia'
import { chybaNakup, jeGenerovany, stitokBezCeny, stitokBezNakupu } from '@/lib/konfigurator/riadok'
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
  /** id generovaného riadku s tichou hláškou (klávesnica alebo vloženie ho preskočili); null = žiadna */
  hlaskaPreRiadok?: string | null
}

function Suma({ hodnota, className }: { hodnota: Cislo; className: string }) {
  return <span className={className}>{eur(hodnota)}</span>
}

/**
 * Zbaliteľná sekcia Tabuľky v boxe (Vzhľad B: rámik 1 px, polomer 12 px): hlavička s počtom položiek, štítkom „N bez
 * ceny“ (riadky s cenou bez nákupu zvlášť „N bez nákupu“ – kolo k23 a-A1), predajom a – so zapnutými internými údajmi – nákladom; telo s hlavičkou stĺpcov (plocha `hlavicka`, štítky
 * 11 px / 800), riadkami oddelenými linkou `line-2` a pätou „Pridať položku“ (R23) s tlačidlom ⋯ na premenovanie
 * a odstránenie sekcie (R57). Prázdna sekcia hlavičku stĺpcov nemá. Bez animácií.
 *
 * Sekcia s generovanými riadkami dynamického konfigurátora (vznikla z kroku) sa nepremenúva ani neodstraňuje – riadky
 * kroku by inak pribúdali do novej sekcie pôvodného názvu a odstránenie by zmazalo riadky volieb (strážca ho odmietne).
 * „Pridať položku“ (pôvodná položka) v nej ostáva.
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
  hlaskaPreRiadok = null,
}: SectionCardProps) {
  const { otvorene, prepniSekciu, upravy, pridajPolozku, interne } = useKonfigurator()
  const otvorena = otvorene.has(sekcia.sekciaId)
  // riadky s cenou bez nákupu nie sú „bez ceny“ (kolo k23 a-A1) – štítok sekcie ich ráta zvlášť
  const bezNakupu = polozky.filter((p) => {
    const v = vysledokModulu.polozky[p.id]
    return v !== undefined && chybaNakup(v)
  }).length

  return (
    <section data-sec={sekcia.sekciaId} className="overflow-hidden rounded-card border border-line bg-card" aria-label={nazovRegionu}>
      <h3 className="m-0">
        <button
          type="button"
          onClick={() => prepniSekciu(sekcia.sekciaId)}
          aria-expanded={otvorena}
          className="flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors duration-150 hover:bg-pas @tab:px-5"
        >
          <Icon name="chevron" className={cx('shrink-0 text-ink-2', otvorena && 'rotate-90')} />
          <span className="text-[13px] font-extrabold text-ink-2 num">{String(poradie).padStart(2, '0')}</span>
          {/* min-w-0 + zalomenie: dlhý ručne zadaný názov (R57) nepretečie pri 390 px */}
          <span className="min-w-0 text-[16px] font-extrabold wrap-break-word">{sekcia.nazov}</span>
          <span className="text-[13px] text-ink-2">{plural(sekcia.pocetPoloziek, 'položka', 'položky', 'položiek')}</span>
          {sekcia.bezCeny - bezNakupu > 0 && <Chip tone="upozornenie">{stitokBezCeny(sekcia.bezCeny - bezNakupu)}</Chip>}
          {bezNakupu > 0 && <Chip tone="upozornenie">{stitokBezNakupu(bezNakupu)}</Chip>}
          <span className="ml-auto flex items-center gap-6 text-right">
            {interne && (
              <span className="hidden @tab:block">
                <span className="block stitok-stlpca text-ink-2">náklad</span>
                <Suma hodnota={sekcia.naklad.zaokruhlene} className="block text-[14px] font-semibold leading-5 num" />
              </span>
            )}
            <span>
              <span className="block stitok-stlpca text-ink-2">predaj</span>
              <Suma hodnota={sekcia.predaj.zaokruhlene} className="block text-[15px] font-extrabold leading-5 num" />
            </span>
          </span>
        </button>
      </h3>
      {otvorena && (
        <div data-secbody>
          {polozky.length > 0 && (
            <div aria-hidden="true" className={MRIEZKA_HLAVICKY}>
              <span>#</span>
              <span>Položka</span>
              <span className="text-right">Množstvo</span>
              <span>MJ</span>
              <span className="hidden text-right @lap:block">Nákup / MJ</span>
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
                hlaska={hlaskaPreRiadok === p.id}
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
              bezAkcii={polozky.some(jeGenerovany)}
            >
              {/* R23: tiché tlačidlo cez šírku riadku, vpravo ⋯ sekcie (R57) */}
              <button
                type="button"
                data-rz="pridat-polozku"
                onClick={() => pridajPolozku(sekcia.sekciaId)}
                className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 text-[13px] font-bold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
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
