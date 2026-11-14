/**
 * Výpočet modulu: súčty sekcií a modulu (náklad, predaj, zisk, prirážka = zisk / náklad, marža = zisk / predaj),
 * počty bez ceny / bez množstva / mimo súčtu, DPH, splátky, upozornenia a stav dlaždice.
 *
 * Modul sa sčíta z nezaokrúhlených riadkov (nie zo zaokrúhlených sekcií – tak by Stavba vyšla 7 411,33 €).
 */
import type { Desatinne } from './desatinne'
import { d, NULA, podiel, suma } from './desatinne'
import { vypocitajDph, vypocitajSplatky } from './dph'
import { NB, plural } from './format'
import { skontrolujModul } from './kontroly'
import { vypocet } from './polozka'
import type {
  Cislo,
  Modul,
  Suma,
  StavModulu,
  Upozornenie,
  VyhodnoteneVymery,
  VysledokModulu,
  VysledokPolozky,
  VysledokSekcie,
} from './typy'

export type KontextModulu = {
  /** vyhodnotené výmery zákazky (`vyhodnotVymery`); bez výmer `null` */
  vymery: VyhodnoteneVymery | null
  /** použitá sadzba DPH (pri prenesení daňovej povinnosti „0“, pozri `efektivnaSadzba`) */
  sadzbaDph: Cislo
  /** minimálna prirážka z Nastavení; null alebo neuvedené = nekontroluje sa */
  minimalnaPrirazka?: Cislo | null
}

type Zbernik = {
  n: Desatinne
  p: Desatinne
  ids: string[]
  bezCeny: number
  bezMnozstva: number
  mimoSuctu: number
}

const novyZbernik = (): Zbernik => ({ n: NULA, p: NULA, ids: [], bezCeny: 0, bezMnozstva: 0, mimoSuctu: 0 })

function pripocitaj(z: Zbernik, v: VysledokPolozky, riadok: { nakup: Desatinne; predaj: Desatinne } | null): void {
  z.ids.push(v.id)
  if (v.bezCeny) z.bezCeny++
  if (v.bezMnozstva) z.bezMnozstva++
  if (v.mimoSuctu) z.mimoSuctu++
  if (riadok) {
    z.n = z.n.plus(riadok.nakup)
    z.p = z.p.plus(riadok.predaj)
  }
}

/** Text štítku dlaždice (Main.dc.html: „4 bez ceny“, „chýbajú množstvá“, Hotové; R31 vypnutý; R33 upozornenie). */
function stav(zapnuty: boolean, z: Zbernik, upozornenia: Upozornenie[]): StavModulu {
  const pocetUpozorneni = upozornenia.length
  if (!zapnuty) return { druh: 'vypnuty', text: 'Vypnutý', pocetUpozorneni }
  if (pocetUpozorneni === 0) return { druh: 'hotove', text: 'Hotové', pocetUpozorneni }
  const text =
    z.bezMnozstva > 0
      ? 'chýbajú množstvá'
      : z.bezCeny > 0
        ? `${z.bezCeny}${NB}bez ceny`
        : plural(pocetUpozorneni, 'upozornenie', 'upozornenia', 'upozornení')
  return { druh: 'upozornenie', text, pocetUpozorneni }
}

export function vypocitajModul(modul: Modul, kontext: KontextModulu): VysledokModulu {
  const prirazka = d(modul.prirazka)
  const sekcie = [...modul.sekcie].sort((a, b) => a.poradie - b.poradie)
  const poradieSekcie = new Map(sekcie.map((s, i) => [s.id, i]))
  const zbernikySekcii = new Map(sekcie.map((s) => [s.id, novyZbernik()]))
  // položka s neznámou sekciou ide na koniec (do súčtu modulu vstupuje, do žiadnej sekcie nie)
  const poradieVSekcii = (sekciaId: string) => poradieSekcie.get(sekciaId) ?? sekcie.length
  const polozky = [...modul.polozky].sort(
    (a, b) => poradieVSekcii(a.sekciaId) - poradieVSekcii(b.sekciaId) || a.poradie - b.poradie,
  )

  const vysledky: Record<string, VysledokPolozky> = {}
  const celok = novyZbernik()
  for (const p of polozky) {
    const { vysledok, riadok } = vypocet(p, prirazka, kontext.vymery)
    vysledky[p.id] = vysledok
    pripocitaj(celok, vysledok, riadok)
    const zs = zbernikySekcii.get(p.sekciaId)
    if (zs) pripocitaj(zs, vysledok, riadok)
  }

  const vysledkySekcii: VysledokSekcie[] = sekcie.map((s) => {
    const z = zbernikySekcii.get(s.id) as Zbernik
    const zisk = z.p.minus(z.n)
    return {
      sekciaId: s.id,
      nazov: s.nazov,
      poradie: s.poradie,
      polozky: z.ids,
      naklad: suma(z.n),
      predaj: suma(z.p),
      zisk: suma(zisk),
      prirazka: podiel(zisk, z.n),
      marza: podiel(zisk, z.p),
      podiel: podiel(z.p, celok.p),
      pocetPoloziek: z.ids.length,
      bezCeny: z.bezCeny,
      bezMnozstva: z.bezMnozstva,
      mimoSuctu: z.mimoSuctu,
    }
  })

  const zisk = celok.p.minus(celok.n)
  const dph = vypocitajDph(celok.p, kontext.sadzbaDph)
  const splatky = vypocitajSplatky(modul.platby, dph.sDphPresne)
  const upozornenia = skontrolujModul({
    modul: { ...modul, polozky },
    polozky: vysledky,
    splatky,
    minimalnaPrirazka: kontext.minimalnaPrirazka ?? null,
  })
  return {
    kod: modul.kod,
    zapnuty: modul.zapnuty,
    prirazkaModulu: modul.prirazka,
    polozky: vysledky,
    poradiePoloziek: celok.ids,
    sekcie: vysledkySekcii,
    naklad: suma(celok.n),
    predaj: suma(celok.p),
    zisk: suma(zisk),
    prirazka: podiel(zisk, celok.n),
    marza: podiel(zisk, celok.p),
    pocetPoloziek: celok.ids.length,
    bezCeny: celok.bezCeny,
    bezMnozstva: celok.bezMnozstva,
    mimoSuctu: celok.mimoSuctu,
    dph,
    splatky,
    upozornenia,
    stav: stav(modul.zapnuty, celok, upozornenia),
  }
}

/**
 * Súčet vybraných riadkov modulu (suma výskytu, dlaždice, kroku v dynamickom konfigurátore): predaj alebo náklad
 * riadkov, ktoré vstupujú do súčtov (`vSucte`), bez zaokrúhlenia riadkov – zaokrúhli sa až súčet (ROUND_HALF_UP).
 * Neznáme id sa ignoruje.
 */
export function sucetRiadkov(ids: readonly string[], vysledok: VysledokModulu, pole: 'predaj' | 'nakup' = 'predaj'): Suma {
  let s = NULA
  for (const id of ids) {
    const p = vysledok.polozky[id]
    if (p?.vSucte) s = s.plus(d(p[pole] as Cislo))
  }
  return suma(s)
}
