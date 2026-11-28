'use client'

import { useMemo, useId } from 'react'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { cx } from '@/components/ui/cx'
import { eur, type Suma } from '@/lib/kalkulacia'
import { hodnotyVyskytu, jeVecVMriezke, jeViditelny, parameterPodlaPlochy } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, Parameter, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, zmenPodlaPlochy } from '@/lib/konfigurator/dynamicky/akcie'
import {
  bezCenyKlucov,
  jeVec,
  kluceVyskytuVeci,
  parameterPodmienky,
  skupinaPohladu,
  sumaKlucov,
  textSpoluVeci,
  vetaOdvodenehoPoctu,
  vetaPodlaPlochy,
  vetaVazby,
  type VetaOdvodenehoPoctu,
  type VetaPodlaPlochy,
} from '@/lib/konfigurator/dynamicky/pohlad'
import { EsteSaHodi } from './EsteSaHodi'
import { KamPojde } from './KamPojde'
import { KdeAKolko } from './KdeAKolko'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, ParameterVolby } from './ParameterVolby'
import { PoznamkyVyskytu } from './PoznamkyVyskytu'
import { RiadokMaterialu, RiadokVlastnehoMaterialu } from './RiadokMaterialu'
import { VypocetSlovami } from './VypocetSlovami'

/**
 * Suma výskytu veci s jeho vlastnými položkami (engine `sucetRiadkov` nad skutočnými riadkami; pri zlúčených riadkoch
 * nad ich časťami – `sumy` kontextu).
 */
export function useSumaVyskytuVeci(vyskyt: string): Suma {
  const { konfig, gen, sumy } = useDynamicky()
  return useMemo(() => sumaKlucov(kluceVyskytuVeci(konfig, gen, vyskyt), sumy.ids, sumy.vm), [konfig, gen, sumy, vyskyt])
}

/** Výskyt veci má všetky riadky bez ceny (riadok výskytu „bez ceny“ namiesto „0,00 €“ – kolo k17). */
export function useBezCenyVyskytuVeci(vyskyt: string): boolean {
  const { konfig, gen, sumy } = useDynamicky()
  return useMemo(() => bezCenyKlucov(kluceVyskytuVeci(konfig, gen, vyskyt), sumy.ids, sumy.vm), [konfig, gen, sumy, vyskyt])
}

/** Zapnutá vec má všetky riadky bez ceny (hlavička „bez ceny“ namiesto „1 ks · spolu 0,00 €“ – kolo k17). */
export function useBezCenyVeci(dl: Dlazdica): boolean {
  const { konfig, gen, sumy } = useDynamicky()
  return useMemo(() => {
    const stav = konfig.dlazdice[dl.id]
    const vyskyty = stav?.zapnuta ? stav.vyskyty : []
    return bezCenyKlucov(
      vyskyty.flatMap((v) => kluceVyskytuVeci(konfig, gen, v.id)),
      sumy.ids,
      sumy.vm,
    )
  }, [konfig, gen, sumy, dl.id])
}

/** Suma zapnutej veci – všetky výskyty s vlastnými položkami (hlavička „2 ks · spolu 283,14 €“). */
export function useSumaVeci(dl: Dlazdica): Suma {
  const { konfig, gen, sumy } = useDynamicky()
  return useMemo(() => {
    const stav = konfig.dlazdice[dl.id]
    const vyskyty = stav?.zapnuta ? stav.vyskyty : []
    return sumaKlucov(
      vyskyty.flatMap((v) => kluceVyskytuVeci(konfig, gen, v.id)),
      sumy.ids,
      sumy.vm,
    )
  }, [konfig, gen, sumy, dl.id])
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
  const { z, konfig, gen, upravy, data, definicia, zmen, akcia } = useDynamicky()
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
    // dopočítaný riadok s deliteľom má vetu v riadku („7 ks – 1 na každé [4] zásuvky“ – `RiadokMaterialu`)
    if (sv.uplatnena === false || sv.zDlazdic?.delitel) return []
    const veta = vetaOdvodenehoPoctu(definicia, dl, sv)
    return veta ? [{ parameter: parameterPodmienky(dl.sucasti.find((x) => x.id === sv.id)?.podmienka), veta, sucast: sv.id }] : []
  })
  const vetaPri = (p: Parameter) => vety.find((v) => v.parameter === p.id)
  const bezParametra = vety.filter((v) => v.parameter === null || !viditelne.some((p) => p.id === v.parameter))
  const riadky = s.riadky.length + vlastne.length > 0
  // voľba podľa plochy miestnosti (kolo k17 U7): veta pod parametrom a čip „Zmeniť na …“
  const podlaPlochy = useMemo(() => (jeVec(dl) ? vetaPodlaPlochy(z, dl, vyskyt) : null), [z, dl, vyskyt])
  const parameterPlochy = podlaPlochy ? parameterPodlaPlochy(dl) : null
  // väzba na obsah zákazky, ktorá neplatí (U11)
  const vazba = vetaVazby(z, dl)

  return (
    <>
      {/* vec v mriežke (04): kusy po miestnostiach sú v mriežke nad editorom – „Kde a koľko“ sa nekreslí */}
      {vazba && (
        <p className="text-[13px] text-ink-2" data-rz="veta-vazby">
          {vazba}
        </p>
      )}
      {jeVec(dl) && !jeVecVMriezke(definicia, dl.id) && <KdeAKolko dl={dl} vyskyt={vyskyt} />}
      {/* dlaždica bez hlavného riadku z miestností (N5 O-1 – tapety): výber miestností s plochou */}
      {!jeVec(dl) && dl.mnozstvo.druh === 'miestnosti' && <KamPojde dl={dl} vyskyt={vyskyt} nazovVolby={dl.nazov} popis="Miestnosti" veta="Ťuknite na miestnosti, ktoré sa majú rátať." />}
      {viditelne.map((p) => {
        const v = vetaPri(p)
        const plocha =
          podlaPlochy && parameterPlochy?.id === p.id ? (
            <VetaPlochy
              veta={podlaPlochy}
              kluc={vyskyt.id}
              onZmenit={() => zmen(zmenPodlaPlochy(akcia, konfig, dl.id, vyskyt.id), { oznam: `${dl.nazov}: ${podlaPlochy.zmenit?.text.replace(/^Zmeniť na /, '') ?? ''}` })}
            />
          ) : null
        return (
          <ParameterVolby
            key={p.id}
            dl={dl}
            vyskyt={vyskyt}
            hodnoty={hodnoty}
            parameter={p}
            farba={null}
            poznamkaPod={
              v || plocha ? (
                <>
                  {v && <VetaPoctu veta={v.veta} kluc={`${vyskyt.id}:${v.sucast}`} />}
                  {plocha}
                </>
              ) : undefined
            }
          />
        )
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
      {/* tiché vety pri veci (kolo k17 U22, N5 O-2) – aj s odkazom na iný konfigurátor */}
      <PoznamkyVyskytu dl={dl} vyskyt={vyskyt} />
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

/**
 * Veta pod parametrom s voľbou podľa plochy (kolo k17 U7): „Podľa plochy: Obývačka 21,84 m² – do 2,5 kW.“ alebo
 * „Obývačka má 32,00 m² – zvyčajne sa tam dáva do 3,5 kW.“ s tichým čipom „Zmeniť na do 3,5 kW“ (jedna dávka, Vrátiť).
 * Rozpočtár, ktorý chce iný výkon zámerne, čip ignoruje – nič neblokuje.
 */
function VetaPlochy({ veta, kluc, onZmenit }: { veta: VetaPodlaPlochy; kluc: string; onZmenit: () => void }) {
  const { upravy } = useDynamicky()
  const ref = useZvyraznenie<HTMLParagraphElement>(`vpp:${kluc}`, veta.text)
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-rz="veta-podla-plochy">
      <p ref={ref} className="-mx-1 rounded-md px-1 text-[13px] text-ink-2 num">
        {veta.text}
      </p>
      {veta.zmenit && upravy && (
        <CipPrepinaca zapnuty={false} ticho onClick={onZmenit} rz="zmenit-podla-plochy">
          {veta.zmenit.text}
          <span className="sr-only"> – {veta.zmenit.nazovPristupny}</span>
        </CipPrepinaca>
      )}
    </div>
  )
}
