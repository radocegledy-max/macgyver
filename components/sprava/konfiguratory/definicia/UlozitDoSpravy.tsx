'use client'

import { useState } from 'react'
import { useDynamickyAkJe } from '@/components/modul/dynamicky/KontextDynamicky'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, mjL, NB, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { prirazkaZPredaja } from '@/lib/kalkulacia/konfigurator/ceny'
import type { DefiniciaKonfiguratora, SnimkaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import type { VysledokUlozeniaDoSpravy } from '@/lib/data/sprava/definicie'
import { RE_KLUC_POLOZKY } from '@/lib/operacie'
import { ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { textKratZParametra } from '@/lib/sprava/definicia/k17'
import { textDelitela, textDelitelaPlochy, textNaKus } from '@/lib/sprava/definicia/texty'
import { miestoDlazdice, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'

/** Cena / MJ s 2 – 4 desatinnými miestami („0,8777 €“ – ako cenník). */
const eurMj = (x: string) => `${fcislo(x, 2, 4)}${NB}€`

/** Čo veta vie zo zákazky: definícia revízie a snímka cien (jednotka čísla pravidla, vlastná prirážka položky). */
export type KontextVetyUlozenia = { definicia: DefiniciaKonfiguratora; ceny: Readonly<Record<string, SnimkaCeny>> }

/**
 * Číslo pravidla ľudsky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 9): „5 m na kus“ pri veci, „15 m“ pri dlaždici
 * áno / nie, „1 na každých 5 zásuviek“ pri deliteli; bez kontextu bez jednotky.
 */
function textPravidlaZoZakazky(v: Extract<VstupUlozeniaDoSpravy, { druh: 'pravidlo' }>, k: KontextVetyUlozenia | null): string {
  const dl = k ? miestoDlazdice(k.definicia, v.dlazdica)?.dlazdica : undefined
  const s = dl?.sucasti.find((x) => x.id === v.sucast)
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 12): „Podložka – jedno vystačí na 12 m²“, „Soklová lišta – rezerva 8 % a lišta
  // má 2,5 m“ (rezerva a dĺžka kusu pravidla „Počet z množstva“, plocha dlaždíc s deliteľom)
  const m = s?.mnozstvo
  const rezerva = v.rezerva ?? null
  if (k && s && m && (rezerva !== null || (m.druh === 'hlavne' && m.delitel !== undefined && v.delitel !== null) || (m.druh === 'kusyDlazdic' && m.textDelitela !== undefined && v.delitel !== null))) {
    const casti: string[] = []
    if (rezerva !== null) casti.push(`rezerva ${fcislo(rezerva, 0, 3)} %`)
    if (v.delitel !== null && m.druh === 'hlavne') {
      // pri násobku číslom (kolo k17 – žľab na trase) je deliteľ v jednotke toho čísla („žľab má 3 m“), nie v MJ dlaždice
      const par = m.zParametra !== undefined ? dl!.parametre.find((x) => x.id === m.zParametra) : undefined
      const jednotka = par?.typ === 'cislo' && par.jednotka ? par.jednotka : mjL(dl!.mj)
      casti.push(`${m.textDelitela?.trim() || 'jeden kus na'} ${fcislo(v.delitel, 0, 3)} ${jednotka}`)
    }
    if (v.delitel !== null && m.druh === 'kusyDlazdic') {
      const zdroj = vsetkyDlazdice(k.definicia).find((x) => x.dlazdica.id !== dl!.id && (x.dlazdica.znacky ?? []).includes(m.znacka))?.dlazdica
      casti.push(textDelitelaPlochy(v.delitel, mjL(zdroj?.mj ?? m.tvary[2]), m.textDelitela))
    }
    return `${s.nazov} – ${casti.join(' a ')}:`
  }
  // k17 (J-N2-1 = J-N5-3): „Rúry – 1,5 m na 1 m (dĺžka trasy):“ – číslo pravidla s násobkom parametrom
  const zParametra = v.krat !== null && dl && s ? textKratZParametra(dl, s, v.krat) : null
  if (zParametra) return zParametra
  if (v.krat !== null) {
    const mj = s?.mj ?? dl?.mj ?? null
    if (dl?.mnozstvo.druh === 'vypinac') return `${fcislo(v.krat, 0, 3)} ${mjL(mj ?? 'ks')}`
    return textNaKus(v.krat, mj)
  }
  const delitel = v.delitel ?? '1'
  const tvary = s?.mnozstvo.druh === 'kusyDlazdic' ? s.mnozstvo.tvary : null
  const n = d(delitel)
  return tvary ? `${textDelitela(delitel)} ${n.lte(1) ? tvary[0] : n.lt(5) ? tvary[1] : tvary[2]}` : textDelitela(delitel)
}

/**
 * Prepis ceny položky s vlastnou prirážkou (konfigurátor s predajom z cenníka, §10.1 bod 11): nákup ostane, zmení sa
 * prirážka položky – null, keď položka vlastnú prirážku nemá (cena sa uloží ako nová cena).
 */
function vetaVlastnejPrirazky(v: Extract<VstupUlozeniaDoSpravy, { druh: 'cena' }>, k: KontextVetyUlozenia | null): string | null {
  if (!k?.definicia.predajZCennika || !RE_KLUC_POLOZKY.test(v.kluc)) return null
  const snimka = k.ceny[v.kluc.slice(2)]
  if (!snimka || snimka.predaj === undefined || snimka.cennikovaCena !== null || snimka.nakupMj === null || !d(snimka.nakupMj).gt(0)) return null
  const nakup = v.nakupMj !== null && d(v.nakupMj).gt(0) ? v.nakupMj : snimka.nakupMj
  const nova = prirazkaZPredaja(v.predajMj, nakup)
  const teraz = prirazkaZPredaja(snimka.predaj, snimka.nakupMj)
  if (d(nova).isNeg()) return `Predaj ${eur(v.predajMj)} je nižší ako nákup ${eurMj(nakup)} – položka s vlastnou prirážkou by predávala so stratou.`
  if (d(nakup).eq(d(snimka.nakupMj)) && d(v.predajMj).eq(d(snimka.predaj))) return `Správa už má predaj ${eur(v.predajMj)} – vlastná prirážka položky ostane ${prirazkaVPoli(teraz)} %.`
  return `Predaj ${eur(v.predajMj)} sa uloží do cenníka: nákup ${v.nakupMj !== null && !d(nakup).eq(d(snimka.nakupMj)) ? 'bude' : 'ostane'} ${eurMj(nakup)} a vlastná prirážka položky bude ${prirazkaVPoli(nova)} % (teraz ${prirazkaVPoli(teraz)} %) – ďalšie zákazky ju dostanú.`
}

/** Veta v dialógu: čo sa do Správy uloží (bez id, ľudsky); `k` = údaje zákazky (jednotky, vlastná prirážka). */
export function vetaUlozenia(v: VstupUlozeniaDoSpravy, k: KontextVetyUlozenia | null = null): string {
  switch (v.druh) {
    case 'cena':
      return vetaVlastnejPrirazky(v, k) ?? `Cena ${eur(v.predajMj)} za jednotku sa uloží do cenníka ako nová cena – ďalšie zákazky ju dostanú.`
    case 'volba': {
      const detail = v.rozmer ? ` (${fcislo(v.rozmer.a, 0, 2)} × ${fcislo(v.rozmer.b, 0, 2)} cm)` : v.percento !== null ? ` (+${fcislo(v.percento, 0, 2)} %)` : v.vyska !== null ? ` (${fcislo(v.vyska, 2, 2)} m)` : ''
      const cena = v.predajMj !== null ? ` S cenou ${eur(v.predajMj)} za jednotku sa založí položka cenníka.` : ''
      // vlastná podlaha (05 – dlaždica s kartami): nová karta s položkou cenníka
      const dl = k ? miestoDlazdice(k.definicia, v.dlazdica)?.dlazdica : undefined
      if (dl?.kartyVolieb?.parameter === v.parameter) {
        const mj = mjL(dl.mj)
        return `„${v.nazov}“ pribudne v Správe ako nová karta – nové zákazky ju ponúknu medzi kartami.${v.predajMj !== null ? ` Založí sa položka cenníka „${v.nazov}“ s predajom ${eur(v.predajMj)} / ${mj}.` : ''}`
      }
      return `Voľba „${v.nazov}“${detail} pribudne v Správe – ďalšie zákazky ju ponúknu.${cena}`
    }
    case 'dlazdica': {
      const cena = v.predajMj !== null ? ` s cenou ${eur(v.predajMj)} za jednotku` : ''
      // vlastná položka veci (× počet kusov) – pribudne ako riadok veci, ponúkne sa v „Ešte sa hodí“
      if (v.zdroj === 'kusyVeci') return `Položka „${v.nazov}“${cena} pribudne v Správe pri tejto veci – ďalšie zákazky ju ponúknu v „Ešte sa hodí“.`
      return `Práca „${v.nazov}“${cena} pribudne v Správe ako dlaždica kroku – ďalšie zákazky ju ponúknu.`
    }
    case 'spotreba': {
      const co = [v.spotreba !== null ? `spotreba ${fcislo(v.spotreba, 0, 3)}` : null, v.balenie !== null ? `balenie ${fcislo(v.balenie, 0, 3)}` : null].filter(Boolean).join(' a ')
      const obe = v.spotreba !== null && v.balenie !== null
      return `${co.charAt(0).toUpperCase()}${co.slice(1)} sa ${obe ? 'uložia' : 'uloží'} do Správy ako predvolené – platí pre nové zákazky.`
    }
    // „5 m na kus“ / „1 na každých 5 zásuviek“ zo zákazky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 9)
    case 'pravidlo': {
      const t = textPravidlaZoZakazky(v, k)
      // 05: „Podložka – jedno vystačí na 12 m²: uloží sa do Správy …“ (04 ostáva „5 m na kus sa uloží …“)
      return t.endsWith(':') ? `${t} uloží sa do Správy, nové zákazky to budú rátať takto.` : `${t} sa uloží do Správy – nové zákazky to budú rátať takto.`
    }
  }
}

export type UlozitDoSpravyProps = {
  /** čo sa uloží (vlastná voľba, vlastná práca alebo prepis ceny zo zákazky) */
  vstup: VstupUlozeniaDoSpravy
  /** po uložení (napr. obnovenie cenníka v konfigurátore) */
  onUlozene?: (v: VysledokUlozeniaDoSpravy) => void
  className?: string
}

/**
 * „Uložiť do Správy“ v editore výskytu zákazky (docs/KONFIGURATOR-DYNAMICKY.md §7.4) – **iba Admin** (volajúci ho
 * Rozpočtárovi neukáže, server ho aj tak odmietne): tichý odkaz a malý dialóg s vetou, čo sa uloží, Zrušiť a Uložiť do
 * Správy. Po uložení oznam „Uložené do Správy – ponúkne sa v ďalších zákazkách.“ namiesto odkazu. Zákazka sa nemení –
 * jej voľba ostane vlastná.
 *
 * Zapojenie (slot B1 `ulozitDoSpravy?: (vstup) => ReactNode` v editore výskytu):
 * ```tsx
 * ulozitDoSpravy={jeAdmin ? (vstup) => <UlozitDoSpravy vstup={vstup} /> : undefined}
 * ```
 * Pri `druh: 'cena'` je `nakupMj` nákup prepisu; null = server ho dopočíta z predaja pri prirážke konfigurátora zákazky.
 */
export function UlozitDoSpravy({ vstup, onUlozene, className }: UlozitDoSpravyProps) {
  // v zákazke: definícia a snímka cien modulu (jednotka čísla pravidla, vlastná prirážka položky)
  const dyn = useDynamickyAkJe()
  const kontext: KontextVetyUlozenia | null = dyn ? { definicia: dyn.definicia, ceny: dyn.konfig.ceny } : null
  const [otvoreny, setOtvoreny] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [ulozene, setUlozene] = useState<string | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const uloz = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa do Správy…' })
    const v = await ulozVolbuDoSpravy(vstup)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setOtvoreny(false)
    setUlozene(v.sprava)
    onUlozene?.(v)
  }

  return (
    <span className={cx('inline-flex flex-wrap items-center gap-x-2', className)} data-rz="ulozit-do-spravy">
      {ulozene ? (
        <span role="status" className="text-[13px] font-semibold text-ink-2" data-rz="ulozene-do-spravy">
          {ulozene}
        </span>
      ) : (
        <Button variant="link" size="tight" aria-haspopup="dialog" onClick={() => setOtvoreny(true)} className="text-[13px]">
          Uložiť do Správy
        </Button>
      )}
      <Dialog
        otvoreny={otvoreny}
        onZavri={() => !pracuje && setOtvoreny(false)}
        nadpis="Uložiť do Správy"
        popis={vetaUlozenia(vstup, kontext)}
        rz="dialog-ulozit-do-spravy"
        paticka={
          <>
            <Button variant="quiet" size="md" onClick={() => setOtvoreny(false)}>
              Zrušiť
            </Button>
            <Button size="md" onClick={() => void uloz()} aria-disabled={pracuje || undefined} data-autofocus="" data-rz="potvrdit-ulozit-do-spravy">
              Uložiť do Správy
            </Button>
          </>
        }
      >
        <p className="text-sm font-medium text-ink-2">
          {vstup.druh === 'spotreba' || vstup.druh === 'pravidlo'
            ? 'Táto zákazka sa nemení – ráta ďalej tak, ako ste nastavili.'
            : vstup.druh === 'dlazdica' && vstup.zdroj === 'kusyVeci'
              ? 'Táto zákazka sa nemení – položka v nej ostane ako vlastná.'
              : vstup.druh === 'cena'
                ? 'Táto zákazka sa nemení – cena v nej ostane ako upravená.'
                : 'Táto zákazka sa nemení – voľba v nej ostane ako vlastná.'}
        </p>
        <RiadokStavu hlasenie={hlasenie} />
      </Dialog>
    </span>
  )
}
