'use client'

import { flushSync } from 'react-dom'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajKus, rozmiestniPodlaNavrhu, uberKus } from '@/lib/konfigurator/dynamicky/akcie'
import { kdeAKolko, type CipKusov } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, RiadokEditora } from './ParameterVolby'
import { selDlazdice } from './DlazdicaPrace'

/** Selektor čipu miestnosti v „Kde a koľko“ výskytu (focus po ubratí kusu, po Vrátiť). */
const selCipu = (vyskyt: string, kod: string | null) => `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(vyskyt)}"] [data-rz="kus-pridat"][data-kod="${CSS.escape(kod ?? '')}"]`

/**
 * „Kde a koľko“ veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5, ukážka `htmlKde`): čip za každú miestnosť zákazky
 * a „Inde“ je zároveň počítadlo – ťuknutie pridá jeden kus (`pridajKus`), čip s kusmi je zvýraznený („Kúpeľňa · 1“)
 * a má samostatné „−“ (`uberKus`, cieľ 44 px, názov s miestnosťou). Posledný ubratý kus odoberie výskyt alebo vypne
 * vec – oznam s Vrátiť, focus na hlavičku dlaždice. Pod čipmi veta, kusy z odobratých miestností a návrh na jeden
 * klik („Do každej miestnosti s oknom · 4“ – `rozmiestniPodlaNavrhu`). Čitateľ vidí čipy bez ovládania.
 */
export function KdeAKolko({ dl, vyskyt }: { dl: Dlazdica; vyskyt: Vyskyt }) {
  const { z, konfig, zmen, akcia, upravy, otvor } = useDynamicky()
  const p = kdeAKolko(z, dl, vyskyt)

  const pridaj = (c: CipKusov) => zmen(pridajKus(akcia, konfig, dl.id, vyskyt.id, c.kod))
  const uber = (c: CipKusov) => {
    const u = uberKus(akcia, konfig, dl.id, vyskyt.id, c.kod)
    if (u.odobrate === null) {
      flushSync(() => zmen(u.konfig))
      // „−“ zanikne s posledným kusom v miestnosti – focus na čip tej istej miestnosti
      if (c.pocet <= 1) document.querySelector<HTMLElement>(selCipu(vyskyt.id, c.kod))?.focus()
      return
    }
    const hlavicka = selDlazdice(dl.id)
    flushSync(() => {
      if (!zmen(u.konfig, { oznam: u.odobrate === 'dlazdica' ? `Odobraté: ${dl.nazov}` : `Odobraté: ${dl.nazov} – ${c.nazov}`, fokus: hlavicka })) return
      otvor(null)
    })
    document.querySelector<HTMLElement>(hlavicka)?.focus()
  }

  return (
    <RiadokEditora popis="Kde a koľko" skupina rz="kde-a-kolko">
      {p.cipy.map((c) => (
        <CipKusu key={c.kod ?? '-'} vyskyt={vyskyt.id} c={c} upravy={upravy} onPridaj={() => pridaj(c)} onUber={() => uber(c)} />
      ))}
      <p className="mt-0.5 basis-full text-[12.5px] text-ink-2 empty:hidden" data-rz="kde-veta">
        {upravy ? (p.cipy.length > 1 ? 'Ťuknutím na miestnosť pridáte jeden kus.' : `Zákazka nemá miestnosti – ťuknutím na „${p.cipy[0]?.nazov ?? 'Inde'}“ pridáte jeden kus.`) : null}
        {p.zOdobratych && (
          <>
            {upravy && ' '}
            <span data-rz="kusy-z-odobratych">{p.zOdobratych}</span>
          </>
        )}
      </p>
      {upravy && p.navrh && (
        <CipPrepinaca
          zapnuty={p.navrh.hotovo}
          onClick={() => {
            if (!p.navrh || p.navrh.hotovo) return
            zmen(rozmiestniPodlaNavrhu(akcia, konfig, dl.id, vyskyt.id))
          }}
          rz="navrh-vyskytu"
          className="max-md:whitespace-normal"
        >
          <Icon name={p.navrh.hotovo ? 'fajka' : 'plus'} size={14} />
          {p.navrh.text} · {p.navrh.pocet}
        </CipPrepinaca>
      )}
    </RiadokEditora>
  )
}

/** Čip miestnosti: tlačidlo „+1 kus“ (`aria-pressed` = v miestnosti je kus) a pri kusoch samostatné „−“. */
export function CipKusu({ vyskyt, c, upravy, onPridaj, onUber }: { vyskyt: string; c: CipKusov; upravy: boolean; onPridaj: () => void; onUber: () => void }) {
  const ma = c.pocet > 0
  const pocetRef = useZvyraznenie<HTMLSpanElement>(`kus:${vyskyt}:${c.kod ?? '-'}`, String(c.pocet))
  return (
    <span
      data-rz="cip-kusov"
      data-kod={c.kod ?? ''}
      data-pocet={c.pocet}
      className={cx(
        'inline-flex h-10 shrink-0 items-stretch rounded-full border text-[13px] font-bold transition-colors duration-150',
        ma ? 'border-accent bg-accent-soft text-accent-ink' : 'border-ramik bg-card text-ink',
        !ma && c.inde && 'border-dashed font-semibold text-ink-2',
        upravy && !ma && 'hover:border-accent',
      )}
    >
      <button
        type="button"
        aria-pressed={ma}
        disabled={!upravy}
        onClick={onPridaj}
        data-rz="kus-pridat"
        data-kod={c.kod ?? ''}
        className={cx(
          'relative inline-flex items-center whitespace-nowrap rounded-full px-[13px] after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-[""] disabled:cursor-default',
          ma && 'rounded-r-none pr-[9px]',
        )}
      >
        {c.nazov}
        {ma && (
          <span ref={pocetRef} className="-mr-0.5 rounded px-0.5 num" data-rz="pocet-kusov">
            {' '}·&nbsp;{c.pocet}
          </span>
        )}
        {/* prístupný názov = viditeľný text + čin („Kúpeľňa · 1 – pridať kus“), WCAG 2.5.3 */}
        <span className="sr-only"> – pridať kus</span>
      </button>
      {ma && upravy && (
        <button
          type="button"
          aria-label={`${c.nazov}: ubrať kus`}
          onClick={onUber}
          data-rz="kus-ubrat"
          className="relative grid w-10 place-items-center rounded-r-full border-l border-accent transition-colors duration-150 after:absolute after:-inset-x-0.5 after:-inset-y-[3px] after:content-[''] hover:bg-card"
        >
          <Icon name="minus" size={14} />
        </button>
      )}
    </span>
  )
}
