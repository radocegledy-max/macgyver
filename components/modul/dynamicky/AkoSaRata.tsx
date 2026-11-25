'use client'

import { parseNum, type Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import type { Dlazdica, PrepisSpotreby, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavAko } from '@/lib/konfigurator/dynamicky/akcie'
import type { AkoPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'
import { ODKAZ_POLA } from './PoleCeny'
import { PoleCisla } from './PoleCisla'

/** Text poľa → kladné číslo na presnosť množstva, inak null (neplatný text nezapíše nič). */
function kladneZPola(text: string): Cislo | null {
  const c = parseNum(text)
  return c !== null && vRozsahu(c, 'mnozstvo') && d(c).gt(0) ? c : null
}

const doPola = (x: Cislo) => fcislo(x, 0, 3)
const rovnake = (a: Cislo | undefined, b: Cislo | undefined) => (a === undefined ? b === undefined : b !== undefined && d(a).eq(d(b)))

/**
 * „Ako sa to ráta“ riadku materiálu (docs/KONFIGURATOR-MATERIAL.md §6, ukážka `htmlAko`): spotreba a veľkosť balenia
 * pre zvolený variant platia **naživo** (`PoleCisla` – jedno písanie = jeden krok Vrátiť), veta o predvolených
 * hodnotách v Správe, „Uložiť aj do Správy“ (slot iba pre Admina, pri upravených hodnotách) a „vrátiť predvolené
 * hodnoty“. Hodnota rovnaká ako predvolená sa neukladá. Vrstvy a strany sa menia iba v Správe (rozhodnutie k bodu 5).
 */
export function AkoSaRata({ id, dl, vyskyt, sucast, nazov, ako }: { id: string; dl: Dlazdica; vyskyt: Vyskyt; sucast: string; nazov: string; ako: AkoPohladu }) {
  const { konfig, zmen, upravy, ulozitDoSpravy, kod, data } = useDynamicky()
  const { katalog } = useKonfigurator()
  const stav: PrepisSpotreby = vyskyt.sucasti[sucast]?.ako?.[ako.kluc] ?? {}

  /** Nový prepis: zmenené pole s hodnotou (predvolená = bez prepisu), druhé pole ostáva. */
  const uloz = (pole: 'spotreba' | 'balenie', hodnota: Cislo) => {
    const novy: PrepisSpotreby = { ...stav }
    const predvolena = pole === 'spotreba' ? ako.predvolene.spotreba : ako.predvolene.balenie
    if (predvolena !== null && d(hodnota).eq(d(predvolena))) delete novy[pole]
    else novy[pole] = hodnota
    if (rovnake(novy.spotreba, stav.spotreba) && rovnake(novy.balenie, stav.balenie)) return
    zmen(nastavAko(konfig, dl.id, vyskyt.id, sucast, ako.kluc, novy))
  }

  return (
    <div id={id} className="flex flex-col gap-2.5 rounded-[10px] border border-dashed border-ramik bg-pas p-3" data-rz="ako-sa-to-rata">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
        <div>
          <span className="mb-1 block text-xs font-semibold text-ink-2">Spotreba</span>
          <PoleCisla
            hodnota={doPola(ako.spotreba)}
            onPotvrd={(text) => {
              const c = kladneZPola(text)
              if (c !== null) uloz('spotreba', c)
            }}
            jednotka={ako.jednotkaSpotreby}
            nazov={`Spotreba (${ako.jednotkaSpotreby}) – ${nazov}`}
            sirka="w-[56px]"
            disabled={!upravy}
            rz="ako-spotreba"
          />
        </div>
        {ako.jednotkaBalenia !== null && ako.balenie !== null && (
          <div>
            <span className="mb-1 block text-xs font-semibold text-ink-2">Balenie</span>
            <PoleCisla
              hodnota={doPola(ako.balenie)}
              onPotvrd={(text) => {
                const c = kladneZPola(text)
                if (c !== null) uloz('balenie', c)
              }}
              jednotka={ako.jednotkaBalenia}
              nazov={`Balenie (${ako.jednotkaBalenia}) – ${nazov}`}
              sirka="w-[56px]"
              disabled={!upravy}
              rz="ako-balenie"
            />
          </div>
        )}
      </div>
      <p className="text-[12.5px] leading-normal text-ink-2">Platí pre túto zákazku. Predvolené hodnoty sú v Správe → Konfigurátory → {katalog.nazov}.</p>
      {upravy && ako.upravene && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {ulozitDoSpravy?.({
            druh: 'spotreba',
            modul: kod,
            verziaId: data.verziaId,
            dlazdica: dl.id,
            sucast,
            variant: ako.variant,
            spotreba: stav.spotreba ?? null,
            balenie: stav.balenie ?? null,
          })}
          <button
            type="button"
            className={ODKAZ_POLA}
            data-rz="ako-predvolene"
            onClick={() => zmen(nastavAko(konfig, dl.id, vyskyt.id, sucast, ako.kluc, null), { oznam: `Predvolené hodnoty: ${nazov}`, fokus: `#${CSS.escape(id)}` })}
          >
            vrátiť predvolené hodnoty
          </button>
        </div>
      )}
    </div>
  )
}
