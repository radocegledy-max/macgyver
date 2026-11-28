/**
 * Definícia konfigurátora 08 Kovovýroba (docs/KONFIGURATOR-VYROBKY.md §5) – kovové výrobky na mieru: háčiky a vešiaky,
 * zrkadlo, kovový rám zrkadla a zábradlie. Háčiky, zrkadlo a rám sú typy firmy (predvolená voľba z cenníka), zábradlie
 * má odhad za bm (príklad); všetko sa dá naceniť aj sumou podľa výkresu. Typ materiálu firmy („PÁSOVINA HR. 2“) ide do
 * ponuky z položky (`udajeDoRiadku`), text výskytu prepisuje iba popis (povrch).
 *
 * Rám je samostatná vec (nie súčasť zrkadla) – vo vzore je v inej miestnosti a štart ho pridáva zvlášť. Na položky
 * cenníka sa odkazuje názvom (`k.kat('…')`); čisté dáta bez DB.
 */
import type { DefiniciaKonfiguratora, RychlyStart, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { ako, dlzka, JE_KUS, krok, kus, popis, sekciaModulu, TEXTY_VYROBKOV, vec, vKus, vOdhad, vs, zDlzky } from './vyrobky'

export const KOD_MODULU_08 = 'kovovyroba'

/** Sekcia položiek firmy (Excel hárok Kovovýroba). */
export const SEKCIA_08 = 'Kovovýroba'

export const POLOZKY_08 = { haciky: 'HÁČIKY', zrkadlo: 'Zrkadlo', ram: 'RÁM PRE ZRKADLO' } as const

export const PRIKLADY_08 = { zabradlie: 'Zábradlie oceľové na mieru, prášková farba' } as const

/** 1 nová položka s cenou „príklad“ (§9.1) pri prirážke modulu 10 %. */
export const NOVE_POLOZKY_08: readonly NovaPolozkaModulu[] = [
  { nazov: PRIKLADY_08.zabradlie, mj: 'bm', sekcia: SEKCIA_08, cena: { druh: 'priklad', nakup: '150', predaj: '165' }, udaje: { popis: 'oceľ, prášková farba' } },
]

const KUPELNA: VyberMiestnosti = { druh: 'prvaSoZnackou', znacka: 'kupelna' }

/** Definícia 08 s odkazmi na cenník podľa `k`. */
export function definiciaKovovyroba(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const P = POLOZKY_08
  const sekcia = sekciaModulu(k, [P.haciky, P.zrkadlo, P.ram], SEKCIA_08)
  const kat = (nazov: string) => k.kat(nazov)

  const haciky = vec({
    id: 'haciky',
    nazov: 'Háčiky a vešiaky',
    ikona: 'vesiak',
    miesto: [{ znacka: 'chodba' }, { znacka: 'kupelna' }],
    opakovanie: 'ďalšie háčiky s iným nastavením',
    tvary: ['háčik', 'háčiky', 'háčikov'],
    parametre: [ako([vKus('haciky', P.haciky)], 'haciky', 'napr. Vešiak podľa výkresu'), popis('Povrch', 'napr. čierna prášková farba RAL 9005')],
    sucasti: [kus('Háčiky', sekcia, { haciky: kat(P.haciky) }, null)],
    frazy: ['vesiak', 'vesiaky', 'hacik'],
  })
  const zrkadlo = vec({
    id: 'zrkadlo',
    nazov: 'Zrkadlo',
    ikona: 'zrkadlo',
    miesto: [{ znacka: 'kupelna' }, { znacka: 'chodba' }],
    opakovanie: 'ďalšie zrkadlo',
    parametre: [ako([vKus('zrkadlo', P.zrkadlo)], 'zrkadlo', 'napr. Zrkadlo podľa výkresu'), popis('Povrch', 'napr. fazeta 10 mm')],
    sucasti: [kus('Zrkadlo', sekcia, { zrkadlo: kat(P.zrkadlo) }, null)],
    poznamky: [{ text: 'Zrkadlo na mieru podľa m² je v Stavbe – materiál – rátajte ho iba na jednom mieste.', odkaz: { modul: 'stavba-material', text: 'Otvoriť' } }],
  })
  const ram = vec({
    id: 'ram',
    nazov: 'Kovový rám zrkadla',
    ikona: 'zrkadlo',
    miesto: [{ znacka: 'kupelna' }],
    opakovanie: 'ďalší rám',
    parametre: [ako([vKus('ram', P.ram)], 'ram', 'napr. Rám podľa výkresu'), popis('Povrch', 'napr. prášková farba RAL 1035')],
    sucasti: [kus('Rám zrkadla', sekcia, { ram: kat(P.ram) }, null)],
  })
  // byt nemá značku pre schody ani balkón okrem `vonkajsia` – inak „Inde“
  const zabradlie = vec({
    id: 'zabradlie',
    nazov: 'Zábradlie',
    ikona: 'zabradlie',
    miesto: [{ znacka: 'vonkajsia' }],
    opakovanie: 'ďalšie zábradlie',
    parametre: [
      ako([vOdhad()], 'odhad', 'napr. Zábradlie podľa výkresu'),
      dlzka('Dĺžka zábradlia', '3', 'dĺžka madla'),
      popis('Povrch', 'napr. prášková farba RAL 9005'),
    ],
    sucasti: [kus('Zábradlie', sekcia, {}, JE_KUS), zDlzky('zabradlie', 'Zábradlie', sekcia, kat(PRIKLADY_08.zabradlie))],
    frazy: ['zabradlie'],
  })

  return {
    format: 1,
    modulKod: KOD_MODULU_08,
    texty: { ...TEXTY_VYROBKOV },
    kroky: [krok({ id: 'vyrobky', nazov: 'Kovové výrobky', otazka: 'Čo sa vyrobí z kovu?', sekcia, dlazdice: [haciky, zrkadlo, ram, zabradlie], vlastnaPraca: true })],
    rychleStarty: RYCHLE_STARTY_08,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§9.5)
// ---------------------------------------------------------------------------------------------------------------

export const RYCHLE_STARTY_08: RychlyStart[] = [
  {
    id: 'haciky',
    nazov: 'Háčiky do chodby a kúpeľne',
    ikona: 'vesiak',
    vyskyty: [vs('haciky', { miestnosti: { druh: 'soZnackou', znacky: ['chodba', 'kupelna'] }, mnozstvo: { druh: 'pevne', hodnota: '3' } })],
    bezMiesta: 'Zákazka nemá chodbu ani kúpeľňu.',
  },
  {
    id: 'zrkadlo',
    nazov: 'Zrkadlo s kovovým rámom do kúpeľne',
    ikona: 'zrkadlo',
    vyskyty: [vs('zrkadlo', { miestnosti: KUPELNA }), vs('ram', { miestnosti: KUPELNA })],
    bezMiesta: 'Zákazka nemá kúpeľňu.',
  },
]
