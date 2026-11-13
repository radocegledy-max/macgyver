/**
 * Formulár zostavy v Správe (čisté funkcie – testuje ich formularZostavy.test.ts): zostava → polia (čísla ako
 * v poliach, „1,5“), polia → vstup `upravZostavu` (rovnaká schéma ako na serveri), hlášky pri poliach podľa cesty
 * a „neuložené zmeny“.
 */
import { fcislo } from '@/lib/kalkulacia/format'
import type { PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { zmenyZostavySchema, type VstupPolozkyZostavy, type VstupZmienZostavy } from '@/lib/sprava/vstupy'
import type { DruhPravidla, PolozkaZostavy } from '@/lib/zostavy/typy'

export type RiadokFormulara = {
  katalogPolozkaId: string
  nazov: string
  mj: string
  sekcia: string
  /** položka cenníka nie je archivovaná */
  aktivna: boolean
  /** položka je (už) v cenníku iného konfigurátora */
  vInom: boolean
  /** predvolená väzba položky cenníka (návrh kódu pri „z výmery“) */
  predvolenaVazba: string | null
  druh: DruhPravidla
  /** pevné množstvo ako v poli */
  mnozstvo: string
  /** kód výmery */
  kod: string
  /** koeficient ako v poli; prázdny = 1 */
  koeficient: string
  predvolene: boolean
  skupina: string
}

export type FormularZostavy = { nazov: string; popis: string; aktivna: boolean; polozky: RiadokFormulara[] }

/** Riadok formulára z položky zostavy. */
export function riadokZPolozky(p: PolozkaZostavy, modulKod: string, cennik: ReadonlyMap<string, PolozkaKonfiguratora>): RiadokFormulara {
  const pr = p.pravidlo
  return {
    katalogPolozkaId: p.katalogPolozkaId,
    nazov: p.nazov,
    mj: p.mj,
    sekcia: p.sekcia,
    aktivna: p.aktivna,
    vInom: p.modulKod !== modulKod,
    predvolenaVazba: cennik.get(p.katalogPolozkaId)?.predvolenaVazba ?? null,
    druh: pr.druh,
    mnozstvo: pr.druh === 'pevne' ? fcislo(pr.mnozstvo, 0, 3) : '',
    kod: pr.druh === 'vymera' ? pr.kod : '',
    koeficient: pr.druh === 'vymera' && fcislo(pr.koeficient, 0, 4) !== '1' ? fcislo(pr.koeficient, 0, 4) : '',
    predvolene: p.predvolene,
    skupina: p.skupina,
  }
}

/** Nový riadok z položky cenníka (pravidlo „ako v cenníku“, predvolene vybraná, bez skupiny). */
export function riadokZCennika(p: PolozkaKonfiguratora): RiadokFormulara {
  return {
    katalogPolozkaId: p.id,
    nazov: p.nazov,
    mj: p.mj,
    sekcia: p.sekcia,
    aktivna: true,
    vInom: false,
    predvolenaVazba: p.predvolenaVazba,
    druh: 'cennik',
    mnozstvo: '',
    kod: '',
    koeficient: '',
    predvolene: true,
    skupina: '',
  }
}

export function formularZoZostavy(z: Zostava, cennik: ReadonlyMap<string, PolozkaKonfiguratora>): FormularZostavy {
  return { nazov: z.nazov, popis: z.popis, aktivna: z.aktivna, polozky: z.polozky.map((p) => riadokZPolozky(p, z.modulKod, cennik)) }
}

/** Zmena druhu pravidla: pri „z výmery“ bez kódu sa navrhne predvolená väzba položky, pri „pevné“ bez čísla 1. */
export function zmenDruh(r: RiadokFormulara, druh: DruhPravidla): RiadokFormulara {
  if (druh === 'vymera') return { ...r, druh, kod: r.kod || (r.predvolenaVazba ?? '') }
  if (druh === 'pevne') return { ...r, druh, mnozstvo: r.mnozstvo || '1' }
  return { ...r, druh }
}

export function vstupPolozky(r: RiadokFormulara): VstupPolozkyZostavy {
  const pravidlo: VstupPolozkyZostavy['pravidlo'] =
    r.druh === 'pevne' ? { druh: 'pevne', mnozstvo: r.mnozstvo } : r.druh === 'vymera' ? { druh: 'vymera', kod: r.kod, koeficient: r.koeficient } : { druh: 'cennik' }
  return { katalogPolozkaId: r.katalogPolozkaId, pravidlo, predvolene: r.predvolene, skupina: r.skupina }
}

/** Vstup `upravZostavu` z formulára (všetky polia – server zapíše iba skutočné zmeny). */
export function vstupFormulara(f: FormularZostavy): VstupZmienZostavy {
  return { nazov: f.nazov, popis: f.popis, aktivna: f.aktivna, polozky: f.polozky.map(vstupPolozky) }
}

/** Neuložené zmeny: vstup sa líši od vstupu uloženej zostavy. */
export function zmenenyFormular(povodny: FormularZostavy, f: FormularZostavy): boolean {
  return JSON.stringify(vstupFormulara(povodny)) !== JSON.stringify(vstupFormulara(f))
}

/**
 * Hlášky pri poliach z tej istej schémy ako na serveri: kľúč = cesta (`nazov`, `polozky.2.pravidlo.mnozstvo`), prvá
 * hláška každého poľa. Bez chýb → prázdny objekt.
 */
export function chybyFormulara(f: FormularZostavy): Record<string, string> {
  const v = zmenyZostavySchema.safeParse(vstupFormulara(f))
  if (v.success) return {}
  const out: Record<string, string> = {}
  for (const i of v.error.issues) {
    const kluc = i.path.map(String).join('.')
    if (!(kluc in out)) out[kluc] = i.message
  }
  return out
}

/** Posun položky v zozname (Hore / Dole); mimo okraja → bez zmeny. */
export function posunRiadok<T>(zoznam: readonly T[], index: number, smer: -1 | 1): T[] {
  const ciel = index + smer
  if (index < 0 || index >= zoznam.length || ciel < 0 || ciel >= zoznam.length) return [...zoznam]
  const out = [...zoznam]
  ;[out[index], out[ciel]] = [out[ciel] as T, out[index] as T]
  return out
}
