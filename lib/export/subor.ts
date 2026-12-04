/**
 * Názvy stiahnutých súborov: „Ponuka-Byt-Kovacova-3-1-v1.pdf“, „Rozpocet-Byt-Kovacova-3-1-v1.xlsx“,
 * „Ponuka-VZOR-s-klimatizaciami-v1-stavba-praca.pdf“.
 *
 * Jeden tvar pre rozpracovanú aj vydanú verziu (kolo k22 C11): názov zákazky a číslo verzie. Rozpočtár hľadá súbor
 * v priečinku podľa zákazky (klient, byt – tak ju pomenoval a tak ju vidí v Zákazkách), verzia „v1“ je tá istá ako
 * „Verzia 1“ v Údajoch a verziách. To isté PDF verzie 1 má rovnaké meno, či ho stiahne pred odoslaním, po ňom
 * (Ponuka → Stiahnuť) alebo z Vydaných ponúk – prehliadač druhé stiahnutie označí „(1)“, nevzniknú dva rôzne názvy toho
 * istého dokumentu. Číslo ponuky („Cenová ponuka 2026-005/1“) je v PDF; vydaná ponuka berie názov zákazky z času
 * odoslania (ako hlavička PDF).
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

/**
 * Podklady mena súboru: názov zákazky, číslo verzie, voliteľne kód modulu. `cisloPonuky` posielajú volajúci (podklady
 * ponuky) – do mena sa od kola k22 (C11) nedáva, je v PDF.
 */
export type PodkladyNazvu = { cisloPonuky?: string | null; zakazka: string; verzia: number; modul?: string }

function zaklad(p: PodkladyNazvu): string {
  return castNazvu(p.zakazka)
}

export function nazovSuboruPdf(p: PodkladyNazvu): string {
  return `Ponuka-${zaklad(p)}-v${p.verzia}${p.modul ? `-${castNazvu(p.modul, 40)}` : ''}.pdf`
}

export function nazovSuboruXlsx(p: PodkladyNazvu): string {
  return `Rozpocet-${zaklad(p)}-v${p.verzia}${p.modul ? `-${castNazvu(p.modul, 40)}` : ''}.xlsx`
}

export function nazovSuboruHarmonogramuPdf(zakazka: string): string {
  return `Harmonogram-${castNazvu(zakazka)}.pdf`
}

/** Hlavička Content-Disposition s ASCII názvom aj názvom podľa RFC 5987. */
export function prilohaSuboru(nazov: string): string {
  return `attachment; filename="${nazov.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nazov)}`
}
