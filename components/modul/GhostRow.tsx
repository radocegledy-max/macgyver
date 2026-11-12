'use client'

import { zamietniNavrhVsade } from '@/components/asistent/zamietnutie'
import { AiTag } from '@/components/ui/AiTag'
import { navrhPolozky } from '@/lib/asistent/pohlad'
import { eur, fpr, NB } from '@/lib/kalkulacia'
import type { Navrh } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'

export { navrhPolozky }

export type GhostRowProps = {
  navrh: Navrh
  polozkaId: string
  /** MJ na zobrazenie („ks“, „m²“) */
  mj: string
}

/**
 * Duchový riadok návrhu AI (Main:521–534, rozbor §3.3.5): nákup / MJ a predaj / MJ stará → nová hodnota, rozdiel
 * predaja v € a odôvodnenie so zdrojom (`navrh.nazov`, pri návrhu ceny „Zdroj: …“), Prijať / Zamietnuť. Všetky čísla
 * sú z rozdielu, ktorý spočítal engine (`navrh.rozdiel`). Návrh bez hodnoty (rozdiel sa nedá spočítať) ukáže zástupné
 * texty a Prijať je neaktívne. Návrhy pridáva asistent cez `obchod.pridajNavrh`; prijatie = jedna dávka, jedno Späť,
 * zamietnutie aj na serveri (asistent si položku zapamätá a jej cenu znova nenavrhne). Bez práva meniť (rola Len
 * na čítanie, uzamknutá verzia) sú obe tlačidlá neaktívne.
 */
export function GhostRow({ navrh, polozkaId, mj }: GhostRowProps) {
  const obchod = useObchod()
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const zmena = navrh.rozdiel?.polozky.find((z) => z.id === polozkaId)
  const ok = navrh.chyba === null && zmena !== undefined && zmena.po !== null
  const cena = (pred: string | null | undefined, po: string | null | undefined) => (
    <>
      {pred ? fpr(pred) : '—'} → <span className="font-semibold">{ok && po ? `${fpr(po)}${NB}€/${mj}` : '[CENA]'}</span>
    </>
  )
  const rozdiel = zmena?.rozdiel.predaj
  return (
    <div data-ghost className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border-2 border-dashed border-ai bg-card px-3 py-2.5 text-sm">
      <AiTag />
      <span className="num">
        <span className="text-ink-2">nákup / MJ</span> {cena(zmena?.pred?.nakupMj, zmena?.po?.nakupMj)}
      </span>
      <span className="num">
        <span className="text-ink-2">predaj / MJ</span> {cena(zmena?.pred?.predajMj, zmena?.po?.predajMj)}
      </span>
      <span className="num">
        <span className="text-ink-2">rozdiel</span>{' '}
        <span className="font-semibold">{ok && rozdiel ? (rozdiel.startsWith('-') ? '' : '+') + eur(rozdiel) : '[ROZDIEL]'}</span>
      </span>
      <span className="min-w-0 flex-1 basis-56 text-[13px] text-ink-2">{ok ? navrh.nazov : navrh.chyba || '[ODÔVODNENIE A ZDROJ NÁVRHU]'}</span>
      <span className="flex gap-2">
        <button
          type="button"
          onClick={() => obchod.prijmiNavrh(navrh.id)}
          disabled={!ok || !upravy}
          className="h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
        >
          Prijať
        </button>
        <button
          type="button"
          onClick={() => zamietniNavrhVsade(obchod, navrh.id, polozkaId)}
          disabled={!upravy}
          className="h-11 rounded-xl bg-card-2 px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-50"
        >
          Zamietnuť
        </button>
      </span>
    </div>
  )
}

/** Duchový riadok položky z návrhov obchodu (ak nejaký čaká). */
export function GhostRowPolozky({ polozkaId, mj }: { polozkaId: string; mj: string }) {
  const navrh = useRozpocet((s) => navrhPolozky(s.navrhy, polozkaId))
  return navrh ? <GhostRow navrh={navrh} polozkaId={polozkaId} mj={mj} /> : null
}
