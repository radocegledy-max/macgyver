'use client'

import { useMemo, useId } from 'react'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { cx } from '@/components/ui/cx'
import { eur, type Suma } from '@/lib/kalkulacia'
import { hodnotyVyskytu, jeViditelny } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, KonfigModulu, Parameter, VysledokGenerovania, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta } from '@/lib/konfigurator/dynamicky/akcie'
import { jeVec, parameterPodmienky, skupinaPohladu, sumaKlucov, textSpoluVeci, vetaOdvodenehoPoctu, type VetaOdvodenehoPoctu } from '@/lib/konfigurator/dynamicky/pohlad'
import { EsteSaHodi } from './EsteSaHodi'
import { KdeAKolko } from './KdeAKolko'
import { useDynamicky } from './KontextDynamicky'
import { ParameterVolby } from './ParameterVolby'
import { RiadokMaterialu, RiadokVlastnehoMaterialu } from './RiadokMaterialu'
import { VypocetSlovami } from './VypocetSlovami'

/** Kľúče riadkov výskytu veci a jeho vlastných položiek („+ Vlastná položka“ – vlastné dlaždice s `vyskyt`). */
function klucVyskytuVeci(konfig: KonfigModulu, gen: VysledokGenerovania, vyskyt: string): string[] {
  const vlastne = konfig.vlastneDlazdice.filter((x) => x.vyskyt === vyskyt).flatMap((x) => konfig.dlazdice[x.id]?.vyskyty.flatMap((y) => gen.vyskyty[y.id]?.riadky ?? []) ?? [])
  return [...(gen.vyskyty[vyskyt]?.riadky ?? []), ...vlastne]
}

/** Suma výskytu veci s jeho vlastnými položkami (engine `sucetRiadkov` nad skutočnými riadkami). */
export function useSumaVyskytuVeci(vyskyt: string): Suma {
  const { konfig, gen, ids, vm } = useDynamicky()
  return useMemo(() => sumaKlucov(klucVyskytuVeci(konfig, gen, vyskyt), ids, vm), [konfig, gen, ids, vm, vyskyt])
}

/** Suma zapnutej veci – všetky výskyty s vlastnými položkami (hlavička „2 ks · spolu 283,14 €“). */
export function useSumaVeci(dl: Dlazdica): Suma {
  const { konfig, gen, ids, vm } = useDynamicky()
  return useMemo(() => {
    const stav = konfig.dlazdice[dl.id]
    const vyskyty = stav?.zapnuta ? stav.vyskyty : []
    return sumaKlucov(
      vyskyty.flatMap((v) => klucVyskytuVeci(konfig, gen, v.id)),
      ids,
      vm,
    )
  }, [konfig, gen, ids, vm, dl.id])
}

/** Veta odvodeného počtu (Rozvody): „**4 pripojenia** – podľa toho, čo ste vybrali …“ a rozpis; blik pri zmene. */
export function VetaPoctu({ veta, kluc }: { veta: VetaOdvodenehoPoctu; kluc: string }) {
  const ref = useZvyraznenie<HTMLParagraphElement>(`vp:${kluc}`, `${veta.pocet}|${veta.rozpis ?? ''}`)
  return (
    <p ref={ref} className="-mx-1 rounded-md px-1 text-[13px] leading-normal text-ink-2 num" data-rz="veta-poctu">
      <VypocetSlovami casti={veta.casti} rz="veta-poctu-text" />
      {veta.rozpis && (
        <span className="mt-px block text-xs" data-rz="rozpis-poctu">
          {veta.rozpis}
        </span>
      )}
    </p>
  )
}

/**
 * Editor veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5, ukážka `htmlEditor`) – telo výskytu dlaždice, ktorá sa skladá
 * z riadkov s prepínačom (vec, Rozvody): „Kde a koľko“ (iba vec), voľby ako čipy (pod parametrom, od ktorého závisí
 * riadok so značkou, veta „4 pripojenia – …“), „Z čoho sa to skladá“ (riadky montáže – ľudský názov, položka
 * cenníka, „2 × [cena] štítok“, suma; vlastné položky výskytu), „Ešte sa hodí“ s „+ Vlastná položka“ a päta „Spolu za
 * 2 ks · 141,57 € za kus“. Čísla sú z generátora a enginu – komponent iba vykreslí.
 */
export function EditorVeci({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, gen, upravy, data, definicia } = useDynamicky()
  const id = useId()
  const polozky = data.konfigurator.polozkyDefinicie
  const s = useMemo(() => skupinaPohladu(z, dl, vyskyt, vysledok, { polozky }), [z, dl, vyskyt, vysledok, polozky])
  const hodnoty = hodnotyVyskytu(konfig, dl, vyskyt)
  const viditelne = dl.parametre.filter((p) => jeViditelny(p, hodnoty))
  const vlastne = konfig.vlastneDlazdice.filter((x) => x.vyskyt === vyskyt.id && (upravy || jeZapnuta(konfig, x.id)))
  const suma = useSumaVyskytuVeci(vyskyt.id)
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`vs:${vyskyt.id}`, suma.zaokruhlene)
  const spolu = useMemo(() => textSpoluVeci(z, dl, vyskyt, vysledok), [z, dl, vyskyt, vysledok])
  const spoluRef = useZvyraznenie<HTMLSpanElement>(`vk:${vyskyt.id}`, spolu)

  // veta odvodeného počtu pri parametri, od ktorého riadok so značkou závisí („Ako počítať“), inak nad riadkami
  const vety: { parameter: string | null; veta: VetaOdvodenehoPoctu; sucast: string }[] = vysledok.sucasti.flatMap((sv) => {
    if (sv.uplatnena === false) return []
    const veta = vetaOdvodenehoPoctu(definicia, dl, sv)
    return veta ? [{ parameter: parameterPodmienky(dl.sucasti.find((x) => x.id === sv.id)?.podmienka), veta, sucast: sv.id }] : []
  })
  const vetaPri = (p: Parameter) => vety.find((v) => v.parameter === p.id)
  const bezParametra = vety.filter((v) => v.parameter === null || !viditelne.some((p) => p.id === v.parameter))
  const riadky = s.riadky.length + vlastne.length > 0

  return (
    <>
      {jeVec(dl) && <KdeAKolko dl={dl} vyskyt={vyskyt} />}
      {viditelne.map((p) => {
        const v = vetaPri(p)
        return <ParameterVolby key={p.id} dl={dl} vyskyt={vyskyt} hodnoty={hodnoty} parameter={p} farba={null} poznamkaPod={v ? <VetaPoctu veta={v.veta} kluc={`${vyskyt.id}:${v.sucast}`} /> : undefined} />
      })}
      {bezParametra.map((v) => (
        <VetaPoctu key={v.sucast} veta={v.veta} kluc={`${vyskyt.id}:${v.sucast}`} />
      ))}
      {riadky && (
        <section aria-labelledby={`${id}-sk`} className="flex flex-col" data-rz="z-coho-sa-sklada">
          <h3 id={`${id}-sk`} className="flex items-center gap-2.5 stitok-stlpca text-ink-2 after:h-px after:flex-1 after:bg-line after:content-['']">
            Z čoho sa to skladá
          </h3>
          <div className="@container flex flex-col pt-1" data-rz="riadky-materialu">
            {s.riadky.map((r) => (
              <RiadokMaterialu key={r.id} dl={dl} vyskyt={vyskyt} r={r} rozlozenie="montaz" nerata="Neráta sa." />
            ))}
            {vlastne.map((v) => {
              const vy = konfig.dlazdice[v.id]?.vyskyty[0]
              return <RiadokVlastnehoMaterialu key={v.id} v={v} vysledok={vy ? gen.vyskyty[vy.id] : undefined} rozlozenie="montaz" popis={(definicia.texty.vlastnaPraca ?? 'vlastná položka').toLowerCase()} nerata="Neráta sa." />
            })}
          </div>
        </section>
      )}
      {upravy && (
        <div className={cx('flex flex-col gap-2', riadky && 'border-t border-dashed border-line pt-3')}>
          <EsteSaHodi dl={dl} vyskyt={vyskyt} krok={vysledok.krok} cipy={s.esteSaHodi} />
        </div>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1 border-t border-dashed border-line pt-2.5" data-rz="pata-veci">
        <span ref={spoluRef} className="-mx-1 rounded-md px-1 text-[13px] text-ink-2 num" data-rz="spolu-veci">
          {spolu}
        </span>
        <span ref={sumaRef} className="-mr-1 rounded-md px-1 text-[19px] font-extrabold tracking-[-0.01em] num" data-rz="spolu-vyskytu">
          {eur(suma.zaokruhlene)}
        </span>
      </div>
    </>
  )
}
