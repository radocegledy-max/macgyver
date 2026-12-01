'use client'

import { useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajPodlaPrepojeniaKroku } from '@/lib/konfigurator/dynamicky/akcie'
import { nazovVolbyKarty, pasPrepojenia } from '@/lib/konfigurator/dynamicky/pohlad'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator'
import { useDynamicky } from './KontextDynamicky'
import { selBloku } from './EditorKarty'

/** „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * Pás návrhu z iného konfigurátora (docs/KONFIGURATOR-PODLAHA.md §5 `PasPrepojenia`, vzhľad `Odporucania` a pásu
 * zvyčajných počtov 04): „V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba
 * a Chodba (53,24 m²).“ a jedno vedľajšie tlačidlo („Laminát do tých istých miestností“) – `pridajPodlaPrepojenia` jadra
 * jednou zmenou, oznam „Laminát HOME Classic: Obývačka, Spálňa, Detská izba a Chodba“ s Vrátiť, otvorí sa blok pridanej
 * podlahy. Hovorí iba o miestnostiach, ktoré ešte podlahu nemajú; keď ju majú všetky (alebo iný konfigurátor nič
 * nenavrhuje), pás nie je. Iba pri úpravách. Pod 768 px pri viac ako 3 miestnostiach veta s počtom („… v 6 miestnostiach
 * (59,64 m²).“ – `PasPrepojeniaPohlad.kratko`, fáza C k24), celá veta ostáva čítačke.
 */
export function PasPrepojenia({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, akcia, upravy, otvor, definicia } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasPrepojenia(z, krok) : null), [upravy, z, krok])
  const vetaRef = useZvyraznenie<HTMLSpanElement>(`pp:${krok.id}`, pas?.veta ?? '')
  if (!pas) return null
  const pridaj = () => {
    // pás za krok (kolo k17 U4): všetky dlaždice kroku s návrhom jednou zmenou (jedno Vrátiť)
    const r = pridajPodlaPrepojeniaKroku(akcia, konfig, krok.id)
    if (r.pridane.length === 0) return
    const mena = new Map(akcia.miestnosti.map((m) => [m.kod, m.nazov]))
    const inde = definicia.texty.inde ?? 'Inde'
    const oznam = r.pridane
      .flatMap((x) => {
        const dl = najdiDlazdicu(definicia, x.dlazdica)
        return x.pridane.map((p) => {
          const v = r.konfig.dlazdice[x.dlazdica]?.vyskyty.find((y) => y.id === p.vyskyt)
          const nazov = dl && v ? (dl.kartyVolieb ? nazovVolbyKarty(r.konfig, dl, v) : dl.nazov) : p.volba
          // vec: kusy po miestnostiach („Obývačka 2×, WC“), „Inde“ s počtom
          const kde = p.rozmiestnenie
            ? [
                ...p.kody.map((k) => {
                  const n = Number(p.rozmiestnenie?.miestnosti[k] ?? '1')
                  return `${mena.get(k) ?? k}${n > 1 ? `\u00a0${n}×` : ''}`
                }),
                ...(Number(p.rozmiestnenie.inde) > 0 ? [`${inde}${Number(p.rozmiestnenie.inde) > 1 ? `\u00a0${p.rozmiestnenie.inde}×` : ''}`] : []),
              ]
            : p.kody.map((k) => mena.get(k) ?? k)
          return kde.length > 0 ? `${nazov}: ${zoznam(kde)}` : nazov
        })
      })
      .join('; ')
    const posledny = r.pridane.at(-1)?.pridane.at(-1)?.vyskyt ?? null
    flushSync(() => {
      if (zmen(r.konfig, { oznam, fokus: '[data-rz="nadpis-kroku"]' })) otvor(posledny)
    })
    // pás zmizol – focus na hlavičku otvoreného bloku (nestratí sa na body)
    if (posledny) document.querySelector<HTMLElement>(`${selBloku(posledny)} [data-rz="riadok-vyskytu"]`)?.focus({ preventScroll: true })
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-prepojenia" data-dlazdica={pas.dlazdica}>
      <Icon name="prepoj" size={18} />
      {/* pod 768 px pri viac ako 3 miestnostiach veta s počtom (fáza C k24 – prvá karta 05 nad spodnou lištou); celá ostáva čítačke */}
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1 num">
        <span data-rz="veta-prepojenia" className={pas.kratko ? 'max-md:sr-only' : undefined}>
          {pas.veta}
        </span>
        {pas.kratko && (
          <span aria-hidden="true" className="md:hidden" data-rz="veta-prepojenia-kratko">
            {pas.kratko}
          </span>
        )}
      </span>
      <Button variant="secondary" size="sm" className="max-md:whitespace-normal max-md:text-left" onClick={pridaj} data-rz="pridat-prepojenie">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
      </Button>
    </div>
  )
}
