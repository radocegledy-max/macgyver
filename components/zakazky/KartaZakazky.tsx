'use client'

import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { MAKETA } from '@/lib/assety'
import { eur } from '@/lib/kalkulacia/format'
import type { KartaZakazky as Karta } from '@/lib/pohlady/zakazky'
import { Stitok } from './spolocne'
import { UpravaZakazky } from './UpravaZakazky'
import { VerzieZakazky } from './VerzieZakazky'

export type PanelKarty = 'verzie' | 'uprava' | null

export type KartaZakazkyProps = {
  karta: Karta
  upravy: boolean
  /** id verzie otvorenej v aplikácii (pri aktívnej zákazke) */
  otvorenaVerziaId: string | null
  panel: PanelKarty
  onPanel: (panel: PanelKarty) => void
  /** klik na kartu: aktivuje zákazku a otvorí rozcestník */
  onOtvor: () => void
  onArchivuj: () => void
  /** hláška po úprave (null = zrušené) */
  onUpravene: (sprava: string | null) => void
  zaneprazdnena: boolean
  /** prihlásený je Admin – v úprave zákazky vidí vypínač AI pre zákazku */
  admin?: boolean
}

/**
 * Karta zákazky (Main:270–282): náhľad makety, názov, „verzia N · klient · adresa“, Bez DPH, S DPH, Zisk a odznak
 * „N z M bez upozornení“. Klik aktivuje zákazku a otvorí rozcestník (`goHub`).
 *
 * Nad rámec dizajnu: karta je obal (tlačidlo v nej nesmie obsahovať ďalšie tlačidlá) a pod tlačidlom je riadok
 * s poslednou zmenou, štítkom „otvorená“ pri aktívnej zákazke a akciami Verzie / Upraviť / Archivovať; panel verzií
 * a úpravy klienta sa rozbalí pod ním. Rozloženie cez media queries (R25): `md` = @tab, `xl` = @desk.
 */
export function KartaZakazky({
  karta: k,
  upravy,
  otvorenaVerziaId,
  panel,
  onPanel,
  onOtvor,
  onArchivuj,
  onUpravene,
  zaneprazdnena,
  admin = false,
}: KartaZakazkyProps) {
  const prepni = (p: Exclude<PanelKarty, null>) => onPanel(panel === p ? null : p)
  return (
    <li data-pcard data-zakazka={k.id} className="rounded-3xl bg-card elev-card">
      <button
        type="button"
        onClick={onOtvor}
        disabled={zaneprazdnena}
        aria-current={k.aktivna ? 'true' : undefined}
        className="grid w-full gap-x-6 gap-y-4 rounded-3xl p-5 text-left disabled:cursor-progress md:grid-cols-3 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,0.8fr))_auto] xl:items-center xl:p-6"
      >
        <span className="flex items-center gap-4 md:col-span-3 xl:col-span-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- malý náhľad makety z public/assets (Main:272) */}
          <img src={MAKETA.obrazok} alt="" width={1168} height={880} decoding="async" className="h-16 w-auto shrink-0" />
          <span className="min-w-0">
            <span className="block font-display text-xl font-bold tracking-tight">{k.nazov}</span>
            <span className="mt-0.5 block text-sm text-ink-2">{k.popis}</span>
          </span>
        </span>
        <span>
          <span className="block text-xs text-ink-2">Bez DPH</span>
          <span className="block font-display text-lg font-bold num">{eur(k.bezDph)}</span>
        </span>
        <span>
          <span className="block text-xs text-ink-2">S DPH</span>
          <span className="block font-display text-lg font-bold num">{eur(k.sDph)}</span>
        </span>
        <span>
          <span className="block text-xs text-ink-2">Zisk</span>
          <span className="block font-display text-lg font-bold text-profit num">{eur(k.zisk)}</span>
        </span>
        {k.odznak ? (
          <span
            className={cx(
              'inline-flex h-8 items-center gap-1.5 justify-self-start rounded-full px-3 text-[13px] font-semibold md:col-span-3 xl:col-span-1',
              k.ton === 'warn' ? 'bg-warn-soft text-warn-ink' : 'bg-profit-soft text-profit',
            )}
          >
            <span aria-hidden="true" className={cx('size-1.5 rounded-full', k.ton === 'warn' ? 'bg-warn' : 'bg-current')} />
            {k.odznak}
          </span>
        ) : (
          <span className="hidden xl:block" />
        )}
      </button>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line px-3 py-1.5 md:px-4">
        <span className="flex min-w-0 basis-full flex-wrap items-center gap-2 px-1 pt-1.5 text-xs text-ink-3 md:basis-0 md:grow md:pt-0">
          {k.aktivna && <Stitok ton="skupina">otvorená</Stitok>}
          {k.odoslana && <Stitok ton="profit">odoslaná</Stitok>}
          {k.zmenene && <span>zmenené {k.zmenene}</span>}
        </span>
        <span className="-ml-1 flex flex-wrap gap-x-1 md:ml-0">
          <Button
            variant="ghost"
            size="tight"
            aria-expanded={panel === 'verzie'}
            aria-controls={panel === 'verzie' ? `zakazka-${k.id}-verzie` : undefined}
            aria-label={`Verzie (${k.pocetVerzii}) – ${k.nazov}`}
            onClick={() => prepni('verzie')}
          >
            Verzie <span className="num">({k.pocetVerzii})</span>
          </Button>
          {upravy && (
            <>
              <Button variant="ghost" size="tight" aria-expanded={panel === 'uprava'} aria-label={`Upraviť – ${k.nazov}`} onClick={() => prepni('uprava')}>
                Upraviť
              </Button>
              <Button variant="ghost" size="tight" disabled={zaneprazdnena} aria-label={`Archivovať – ${k.nazov}`} onClick={onArchivuj}>
                Archivovať
              </Button>
            </>
          )}
        </span>
      </div>
      {panel === 'verzie' && <VerzieZakazky karta={k} upravy={upravy} otvorenaVerziaId={otvorenaVerziaId} />}
      {panel === 'uprava' && upravy && (
        <UpravaZakazky
          karta={k}
          admin={admin}
          onHotovo={(sprava) => {
            onPanel(null)
            onUpravene(sprava)
          }}
        />
      )}
    </li>
  )
}
