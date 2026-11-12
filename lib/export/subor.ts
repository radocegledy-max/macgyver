/**
 * Názvy stiahnutých súborov: „Ponuka-CP-2026-001-v2.pdf“, „Ponuka-VZOR-s-klimatizaciami-v1-stavba-praca.pdf“.
 */

/** Text do názvu súboru: bez diakritiky, iba písmená, číslice a pomlčky, najviac `max` znakov. */
export function castNazvu(text: string, max = 60): string {
  const cast = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
  return cast || 'ponuka'
}

export type PodkladyNazvu = { cisloPonuky: string | null; zakazka: string; verzia: number; modul?: string }

function zaklad(p: PodkladyNazvu): string {
  return castNazvu(p.cisloPonuky?.trim() || p.zakazka)
}

export function nazovSuboruPdf(p: PodkladyNazvu): string {
  return `Ponuka-${zaklad(p)}-v${p.verzia}${p.modul ? `-${castNazvu(p.modul, 40)}` : ''}.pdf`
}

export function nazovSuboruXlsx(p: PodkladyNazvu): string {
  return `Rozpocet-${zaklad(p)}-v${p.verzia}${p.modul ? `-${castNazvu(p.modul, 40)}` : ''}.xlsx`
}

/** Hlavička Content-Disposition s ASCII názvom aj názvom podľa RFC 5987. */
export function prilohaSuboru(nazov: string): string {
  return `attachment; filename="${nazov.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nazov)}`
}
