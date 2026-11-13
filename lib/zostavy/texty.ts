/**
 * Texty zostáv pre obrazovky (Správa, panel zostavy v konfigurátore): pravidlo množstva slovami, čip zdroja množstva
 * a upozornenia riadku. Čísla formátuje lib/kalkulacia (sk-SK).
 */
import { fcislo, fq, mjL, NB, plural } from '@/lib/kalkulacia/format'
import { nasobiPocet, type DovodVynechania, type NavrhZostavy, type RiadokZostavy, type UpozornenieRiadku, type ZdrojMnozstva } from './zostava'
import type { PravidloMnozstva } from './typy'

/** Koeficient na zobrazenie („1,1“, „0,85“). */
export function textKoeficientu(koeficient: string): string {
  return fcislo(koeficient, 0, 4)
}

/** Pravidlo množstva slovami: „ako v cenníku“, „2 ks“, „z výmery Plocha stien“, „z výmery Podlaha – laminát × 1,1“. */
export function textPravidla(pravidlo: PravidloMnozstva, mj: string, nazovVymery: (kod: string) => string): string {
  if (pravidlo.druh === 'cennik') return 'ako v cenníku'
  if (pravidlo.druh === 'pevne') return `${fq(pravidlo.mnozstvo, mj)}${NB}${mjL(mj)}`
  const k = textKoeficientu(pravidlo.koeficient)
  return `z výmery ${nazovVymery(pravidlo.kod)}${k === '1' ? '' : ` × ${k}`}`
}

/**
 * Čip zdroja množstva pri riadku panela: väzba „z výmery Plocha stien 182,40 m²“ (bez hodnoty „—“), koeficient
 * „Podlahy 54,20 m² × 1,1“; pevné a cenníkové množstvo a výpočet z výmery, ktorá chýba, čip nemajú (null – povie to
 * upozornenie riadku).
 */
export function textZdroja(zdroj: ZdrojMnozstva): string | null {
  if (zdroj.druh !== 'vymera' || (!zdroj.naviazana && zdroj.hodnota === null)) return null
  const hodnota = zdroj.hodnota === null ? '—' : `${fq(zdroj.hodnota, zdroj.mj)}${NB}${mjL(zdroj.mj)}`
  if (zdroj.naviazana) return `z výmery ${zdroj.nazov} ${hodnota}`
  return `${zdroj.nazov} ${hodnota} × ${textKoeficientu(zdroj.koeficient)}`
}

/** Upozornenie riadku jednou vetou (tichý riadok pod položkou v paneli). */
export function textUpozornenia(u: UpozornenieRiadku, r: Pick<RiadokZostavy, 'zdroj' | 'pocetVPonuke' | 'polozka'>): string {
  switch (u) {
    case 'chybaVymera': {
      const nazov = r.zdroj.druh === 'vymera' ? r.zdroj.nazov : 'výmera'
      return r.zdroj.druh === 'vymera' && r.zdroj.naviazana
        ? `Výmera ${nazov} nemá hodnotu – množstvo sa doplní s výmerou.`
        : `Zákazka nemá výmeru ${nazov} – zadajte množstvo alebo doplňte výmeru.`
    }
    case 'nesuladMj':
      return `Výmera ${r.zdroj.druh === 'vymera' ? `${r.zdroj.nazov} ` : ''}je v inej jednotke ako položka (${mjL(r.polozka.mj)}) – zadajte množstvo.`
    case 'bezCeny':
      return 'Položka v cenníku nemá cenu – doplníte ju v konfigurátore.'
    case 'uzVPonuke':
      return `Už je v ponuke${r.pocetVPonuke > 1 ? ` (${r.pocetVPonuke}×)` : ''} – zaškrtnutím pribudne ďalší riadok.`
  }
}

/** Prečo sa položka zostavy vynechá. */
export function textVynechania(dovod: DovodVynechania): string {
  return dovod === 'archivovana' ? 'v cenníku je archivovaná' : 'v cenníku tohto konfigurátora už nie je'
}

/** „Pridať do ponuky (3 položky)“. */
export function textPridania(pocet: number): string {
  return pocet === 0 ? 'Pridať do ponuky' : `Pridať do ponuky (${plural(pocet, 'položka', 'položky', 'položiek')})`
}

/** Pri riadku, ktorého množstvo násobí počet zostáv: „1 ks × 5 zostáv“. */
export function textNasobku(naJednu: string, mj: string, pocet: number): string {
  return `${fq(naJednu, mj)}${NB}${mjL(mj)} × ${plural(pocet, 'zostava', 'zostavy', 'zostáv')}`
}

/** Veta pri poli Počet: čo počet násobí; ak má zostava aj položky z výmery, povie, že tie sa nenásobia. */
export function textPoctu(navrh: Pick<NavrhZostavy, 'riadky'>): string {
  return navrh.riadky.some((r) => !nasobiPocet(r))
    ? 'Násobí pevné množstvá a množstvá z cenníka, položky z výmery nie – výmera je za celú zákazku.'
    : 'Násobí množstvá všetkých položiek zostavy.'
}
