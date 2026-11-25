/**
 * Editor skriptu v Správe → Agent – čisté funkcie (testuje ich formular.test.ts): položky kroku ako riadky formulára
 * (rovnaké pravidlá množstva ako editor zostáv – `formularZostavy`), riadky → krok `polozky` s hláškami pri poliach,
 * posun a odstránenie kroku, polia prirážky a textov kroku a návrh názvu nového skriptu.
 */
import type { KrokSkriptu, PolozkaKroku } from '@/lib/agent/kroky'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { podielZPercent, pravidloMnozstvaSchema, zmenyKonfiguratoraSchema } from '@/lib/sprava/vstupy'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import { posunRiadok, riadokZCennika as riadokZostavyZCennika, vstupPolozky, type RiadokFormulara } from '../konfiguratory/formularZostavy'
import { chybyTextov, novyKluc, podielVPoli, vstupTextov, type PoliaTextov } from '../konfiguratory/formular'

/** Riadok položky kroku – rovnaký tvar ako riadok zostavy (predvolene / skupina sa v skripte nepoužívajú). */
export type RiadokPolozkyKroku = RiadokFormulara

/** Čo editor vie o položke cenníka (z cenníka konfigurátora alebo z podkladov) – MJ, sekcia, archivovaná. */
export type InfoPolozky = { nazov: string; mj: string; aktivna: boolean; modulKod: string | null; sekcia?: string; predvolenaVazba?: string | null }

/** Riadok z položky kroku (`info` = položka v cenníku; chýba → názov zo snímky skriptu). */
export function riadokZKroku(p: PolozkaKroku, modul: string, info: InfoPolozky | undefined): RiadokPolozkyKroku {
  const pr = p.pravidlo
  return {
    katalogPolozkaId: p.katalogPolozkaId,
    nazov: info?.nazov || p.nazov,
    mj: info?.mj ?? '',
    sekcia: info?.sekcia ?? '',
    aktivna: info?.aktivna ?? true,
    vInom: info !== undefined && info.modulKod !== modul,
    predvolenaVazba: info?.predvolenaVazba ?? null,
    druh: pr.druh,
    mnozstvo: pr.druh === 'pevne' ? fcislo(pr.mnozstvo, 0, 3) : '',
    kod: pr.druh === 'vymera' ? pr.kod : '',
    koeficient: pr.druh === 'vymera' && fcislo(pr.koeficient, 0, 4) !== '1' ? fcislo(pr.koeficient, 0, 4) : '',
    predvolene: true,
    skupina: '',
  }
}

/** Nový riadok z položky cenníka konfigurátora (množstvo „ako v cenníku“). */
export function riadokZCennika(p: PolozkaKonfiguratora): RiadokPolozkyKroku {
  return riadokZostavyZCennika(p)
}

export type VysledokPoloziek = { ok: true; polozky: PolozkaKroku[] } | { ok: false; chyby: Record<string, string> }

/**
 * Riadky → položky kroku (pravidlo množstva v kanonickom tvare cez tú istú schému ako zostava). Hlášky podľa cesty
 * `polozky.<i>.pravidlo.<pole>`; prázdny zoznam → `polozky`.
 */
export function polozkyZRiadkov(riadky: readonly RiadokPolozkyKroku[]): VysledokPoloziek {
  if (riadky.length === 0) return { ok: false, chyby: { polozky: 'Pridajte aspoň jednu položku z cenníka.' } }
  const chyby: Record<string, string> = {}
  const polozky: PolozkaKroku[] = []
  riadky.forEach((r, i) => {
    const v = pravidloMnozstvaSchema.safeParse(vstupPolozky(r).pravidlo)
    if (!v.success) {
      for (const issue of v.error.issues) chyby[`polozky.${i}.pravidlo.${issue.path.map(String).join('.')}`] ??= issue.message
      return
    }
    polozky.push({ katalogPolozkaId: r.katalogPolozkaId, nazov: r.nazov, pravidlo: v.data as PravidloMnozstva })
  })
  return Object.keys(chyby).length > 0 ? { ok: false, chyby } : { ok: true, polozky }
}

/** Posun kroku (Hore / Dole); mimo okraja bez zmeny. */
export function posunKrok(kroky: readonly KrokSkriptu[], index: number, smer: -1 | 1): KrokSkriptu[] {
  return posunRiadok(kroky, index, smer)
}

/** Kroky bez kroku `index`. */
export function bezKroku(kroky: readonly KrokSkriptu[], index: number): KrokSkriptu[] {
  return kroky.filter((_, i) => i !== index)
}

/** Krok `index` nahradený novým (úprava), alebo pridaný na koniec (`index` = null). */
export function sKrokom(kroky: readonly KrokSkriptu[], krok: KrokSkriptu, index: number | null): KrokSkriptu[] {
  return index === null ? [...kroky, krok] : kroky.map((k, i) => (i === index ? krok : k))
}

// ---------------------------------------------------------------------------------------------------------------
// Prirážka a texty kroku
// ---------------------------------------------------------------------------------------------------------------

/** Prirážka kroku v poli („25“, „12,5“). */
export function prirazkaDoPola(x: string): string {
  return prirazkaVPoli(x)
}

/** Prirážka z poľa v % → podiel („25“ → „0.25“); neplatná → hláška. */
export function prirazkaZPola(t: string): { ok: true; prirazka: string } | { ok: false; chyba: string } {
  const v = podielZPercent(t, 1000)
  if (v.ok && v.hodnota !== null) return { ok: true, prirazka: v.hodnota }
  return { ok: false, chyba: 'Zadajte prirážku v percentách od 0 do 1 000, napríklad „25“.' }
}

/** Ktoré texty krok mení (zaškrtnuté časti) a ich polia. */
export type PoliaTextovKroku = PoliaTextov & { menitPoznamky: boolean; menitTermin: boolean; menitPlatby: boolean }

export function poliaTextovKroku(k: Extract<KrokSkriptu, { druh: 'texty' }> | null): PoliaTextovKroku {
  return {
    menitPoznamky: k?.poznamky !== undefined,
    menitTermin: k?.termin !== undefined,
    menitPlatby: k?.platby !== undefined,
    poznamky: (k?.poznamky ?? []).map((text) => ({ kluc: novyKluc(), text })),
    termin: k?.termin?.text ?? '',
    platby: (k?.platby ?? []).map((p) => ({ kluc: novyKluc(), podiel: podielVPoli(p.podiel), udalost: p.udalost })),
  }
}

export type VysledokTextov = { ok: true; krok: Extract<KrokSkriptu, { druh: 'texty' }> } | { ok: false; chyby: Record<string, string> }

/** Polia textov → krok `texty` (iba zaškrtnuté časti; tá istá schéma ako predvolené texty konfigurátora). */
export function krokTextov(modul: string, f: PoliaTextovKroku): VysledokTextov {
  if (!f.menitPoznamky && !f.menitTermin && !f.menitPlatby) return { ok: false, chyby: { casti: 'Vyberte, čo má krok nastaviť – poznámky, termín alebo splátky.' } }
  const chyby = Object.fromEntries(
    Object.entries(chybyTextov(f)).filter(([k]) => (k.startsWith('poznamky') && f.menitPoznamky) || (k === 'termin' && f.menitTermin) || (k.startsWith('platby') && f.menitPlatby)),
  )
  if (Object.keys(chyby).length > 0) return { ok: false, chyby }
  const vstup = vstupTextov(f)
  const v = zmenyKonfiguratoraSchema.safeParse({
    ...(f.menitPoznamky ? { predvolenePoznamky: vstup.predvolenePoznamky } : {}),
    ...(f.menitTermin ? { predvolenyTermin: vstup.predvolenyTermin } : {}),
    ...(f.menitPlatby ? { predvolenePlatby: vstup.predvolenePlatby } : {}),
  })
  if (!v.success) return { ok: false, chyby: { casti: v.error.issues[0]?.message ?? 'Texty nie sú platné.' } }
  return {
    ok: true,
    krok: {
      druh: 'texty',
      modul,
      ...(f.menitPoznamky ? { poznamky: v.data.predvolenePoznamky ?? [] } : {}),
      ...(f.menitTermin && v.data.predvolenyTermin ? { termin: v.data.predvolenyTermin } : {}),
      ...(f.menitPlatby ? { platby: v.data.predvolenePlatby ?? [] } : {}),
    },
  }
}

/** Kódy konfigurátorov kroku v poradí čísel (`poradie` = kódy v poradí konfigurátorov). */
export function zoradKody(kody: readonly string[], poradie: readonly string[]): string[] {
  return poradie.filter((k) => kody.includes(k))
}

/** Rovnaké kroky (neuložené zmeny konceptu). */
export function rovnakeKroky(a: readonly KrokSkriptu[], b: readonly KrokSkriptu[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Prirážka je kladná (krok „prirážka“ s 0 % je povolený – ale povie sa). */
export function jeNulova(prirazka: string): boolean {
  return d(prirazka).isZero()
}
