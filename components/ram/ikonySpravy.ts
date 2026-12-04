import type { IconName } from '@/components/ui/Icon'

/** Ikona každej obrazovky Správy v bočnom paneli aj v Apple Settings rozcestníku (čistý modul bez klienta). */
export const IKONA_SPRAVY: Readonly<Record<string, IconName>> = {
  cennik: 'zoznam',
  dodavatelia: 'kontajner',
  ceny: 'ceruzka',
  konfiguratory: 'vrstvy',
  ciselniky: 'dlazba',
  harmonogram: 'kalendar',
  diktator: 'kalendar',
  firma: 'domov',
  pouzivatelia: 'pouzivatel',
  agent: 'asistent',
  historia: 'kalendar',
}
