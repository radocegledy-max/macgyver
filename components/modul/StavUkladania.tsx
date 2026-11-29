'use client'

import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { TlacidloNovejVerzie, useNovaVerzia } from '@/components/zakazky/NovaVerzia'
import { TEXTY } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'

const BOX = 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm font-medium'
const AKCIA = 'ml-auto inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-semibold underline underline-offset-2'

/**
 * Stav ukladania a hlášky obchodu (ANALYZA R28, R42 – dizajn ich nemá): nenápadný riadok `role="status"` pod lištou.
 * Ukladá sa / uložené tichým textom; chyba (`error-soft`) so „Skúsiť znova“; konflikt („… medzitým zmenil {kto}
 * {kedy} …“), uzamknutá verzia a iba na čítanie vo farbách `warn-soft`. Texty sú z obchodu (lib/store/texty).
 * Odoslaná posledná verzia má v páse „Vytvoriť novú verziu“ – ten istý čin ako Ponuka (kolo k20 B4, `useNovaVerzia`).
 *
 * `bezVerzie`: obrazovka má o odoslanej / staršej verzii vlastný pruh s ďalším krokom (Ponuka) – stav „zamknute“
 * a „stara“ sa tu potom nekreslí, aby tá istá veta nebola dvakrát.
 *
 * `bezTichehoStavu`: tichý text „Ukladá sa / uložené“ ukazuje obrazovka inde (`TichyStavUkladania` – Skladanie ho má
 * v riadku nad nadpisom, aby sa obsah po prvej zmene neposunul); tu ostanú iba hlášky, chyby a konflikty.
 */
export function StavUkladania({ bezVerzie = false, bezTichehoStavu = false }: { bezVerzie?: boolean; bezTichehoStavu?: boolean } = {}) {
  const obchod = useObchod()
  const ukladanie = useRozpocet((s) => s.ukladanie)
  const hlaska = useRozpocet((s) => s.hlaska)
  const zmenene = useRozpocet((s) => s.historia.spat + s.historia.znova > 0)
  const nova = useNovaVerzia()
  // Čitateľ v odoslanej verzii novú verziu vytvoriť nemôže – veta bez „Zmeny urobte v novej verzii“ (kolo k21 C5)
  const lenCitanie = useUdajeShellu().zakazka?.lenCitanie === true
  const sprava = ukladanie.stav === 'zamknute' && lenCitanie ? TEXTY.zamknuteCitanie : ukladanie.sprava

  let obsah = null
  if (hlaska) {
    obsah = (
      <p className={`${BOX} ${hlaska.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-warn-soft text-warn-ink'}`}>
        <span className="min-w-0 flex-1">{hlaska.text}</span>
        <button type="button" onClick={() => obchod.zavriHlasku()} className={AKCIA}>
          Zavrieť
        </button>
      </p>
    )
  } else if (ukladanie.stav === 'chyba') {
    obsah = (
      <p className={`${BOX} bg-error-soft text-error`}>
        <span className="min-w-0 flex-1">{ukladanie.sprava}</span>
        <button type="button" onClick={() => obchod.zopakujUlozenie()} className={AKCIA}>
          {TEXTY.skusitZnova}
        </button>
      </p>
    )
  } else if (bezVerzie && (ukladanie.stav === 'zamknute' || ukladanie.stav === 'stara')) {
    obsah = null
  } else if (ukladanie.stav === 'zamknute' && nova.ponuknut) {
    // odoslaná verzia: ten istý čin ako v Ponuke (kolo k20 B4)
    obsah = (
      <p className={`${BOX} bg-warn-soft text-warn-ink`}>
        <span className="min-w-0 flex-[1_1_320px]">{ukladanie.sprava}</span>
        <TlacidloNovejVerzie nova={nova} />
      </p>
    )
  } else if (ukladanie.stav === 'konflikt' || ukladanie.stav === 'zamknute' || ukladanie.stav === 'stara' || ukladanie.stav === 'iba-citanie') {
    obsah = <p className={`${BOX} bg-warn-soft text-warn-ink`}>{sprava}</p>
  } else if (!bezTichehoStavu && (ukladanie.stav === 'uklada' || zmenene)) {
    obsah = <p className="mt-2 px-1 text-right text-[13px] text-ink-3">{ukladanie.sprava}</p>
  }

  return (
    <div role="status" data-rz="ukladanie" data-stav={ukladanie.stav}>
      {obsah}
      {/* výsledok „Vytvoriť novú verziu“ – v tom istom riadku stavu (nie vnorený role="status") */}
      {!bezVerzie && nova.hlasenie && (
        <p className={nova.hlasenie.druh === 'chyba' ? `${BOX} bg-error-soft text-error` : 'mt-2 px-1 text-sm font-medium text-ink-2'}>{nova.hlasenie.text}</p>
      )}
    </div>
  )
}

/**
 * Tichý stav ukladania v jednom riadku („Ukladá sa…“ / „Všetky zmeny sú uložené.“) – až po prvej zmene, inak
 * prázdny; chyby a konflikty ukáže `StavUkladania`. Na úzkej obrazovke iba „Uložené“ (veta ostáva pre čítačku).
 */
export function TichyStavUkladania({ className }: { className?: string }) {
  const ukladanie = useRozpocet((s) => s.ukladanie)
  const zmenene = useRozpocet((s) => s.historia.spat + s.historia.znova > 0)
  const ukaz = ukladanie.stav === 'uklada' || (ukladanie.stav === 'ulozene' && zmenene)
  return (
    <p role="status" data-rz="tichy-stav-ukladania" data-stav={ukladanie.stav} className={className}>
      {ukaz ? ukladanie.sprava : ''}
    </p>
  )
}
