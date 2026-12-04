import type { IconName } from '@/components/ui/Icon'
import type { SkupinaSpravy } from '@/lib/pohlady/sprava'

/** Ikona skupiny stromovej navigácie (Geppetto shop-nav-tree). */
export const IKONA_SKUPINY_SPRAVY: Record<SkupinaSpravy, IconName> = {
  cennik: 'zoznam',
  konfiguratory: 'vrstvy',
  firma: 'nastroj',
}

/** Kľúčové slová pre živé vyhľadávanie v bočnom menu (Geppetto SHOP_NAV_KEYWORDS). */
export const KLUCOVE_SLOVA_MENU: Readonly<Record<string, string>> = {
  dashboard: 'dashboard domov prehlad kpi suhrn',
  zakazky: 'zakazky ponuky rozpocty kalkulacie evidencia nastenka',
  projekty: 'projekty rozsiahle budovy stavby archiv heksov roh poliklinika lucenec dxf ifc vymery nacenenie milan',
  sprava: 'sprava ciselniky nastavenia administracia',
  cennik: 'cennik polozky ceny material praca nakup predaj import',
  dodavatelia: 'dodavatelia rabat nakupne ceny kontakty',
  ceny: 'ceny prirazky marza dph sadzby zisk',
  konfiguratory: 'konfiguratory moduly zostavy dlazdice kroky sablony',
  ciselniky: 'ciselniky jednotky miestnosti mj plochy',
  harmonogram: 'harmonogram profesie etapy nadvaznosti kalendar terminy stavbari elektrikari stolari',
  diktator: 'diktator terminovanie gantt plynuly kalendar projekty cislovanie ulohy nadvaznosti',
  firma: 'firma firmy dodavatel ponuky pdf logo ico dic icdph cislovanie texty',
  pouzivatelia: 'pouzivatelia ucty roly hesla pristupy kolegovia',
  agent: 'agent ai skripty zvyklosti kredit limity automatizacia',
  historia: 'historia zmien log audit kto kedy',
}

const KLUC_ULOZISKA = 'macgyver.nav.v1'

/** Odstránenie diakritiky a zmenšenie písmen pre okamžité filtrovanie menu (Geppetto shopNavFold). */
export function zlozHladanie(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Rozdelenie hľadaného výrazu na slová bez diakritiky. */
export function tokenyHladania(dopyt: string): string[] {
  return zlozHladanie(dopyt).split(/\s+/).filter(Boolean)
}

/** Každé hľadané slovo sa nachádza v texte položky alebo v jej kľúčových slovách. */
export function zhodaVHladani(text: string, tokeny: readonly string[]): boolean {
  if (tokeny.length === 0) return true
  const pole = zlozHladanie(text)
  return tokeny.every((t) => pole.includes(t))
}

/** Načítanie uloženého stavu zbalených/rozbalených skupín menu z localStorage. */
export function nacitajStavSkupin(): Record<string, boolean> {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return {}
    const surove = window.localStorage.getItem(KLUC_ULOZISKA)
    if (!surove) return {}
    const parsed = JSON.parse(surove) as { groups?: Record<string, boolean> } | null
    return parsed && typeof parsed.groups === 'object' && parsed.groups ? parsed.groups : {}
  } catch {
    return {}
  }
}

/** Uloženie stavu skupín stromového menu do localStorage. */
export function ulozStavSkupin(groups: Record<string, boolean>): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(KLUC_ULOZISKA, JSON.stringify({ groups }))
    }
  } catch {
    // ticho v súkromnom režime prehliadača
  }
}
