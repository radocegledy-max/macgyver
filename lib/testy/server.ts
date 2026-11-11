/**
 * Simulovaný server ukladania pre testy obchodu: kontrola verzií riadkov, aplikovanie dávky, nové verzie,
 * idempotentné id dávky a zmeny „iného používateľa“.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import type { Davka, KlucEntity, Operacia, Ulozit, VerzieEntit, VysledokUlozenia } from '@/lib/operacie'
import { aplikujDavku, dotknuteEntity, KLUC_ROZPOCTU, klucModulu, klucPolozky, klucSekcie, klucVymery } from '@/lib/operacie'

/** Všetky entity rozpočtu s verziou 1. */
export function verzieRozpoctu(r: Rozpocet, verzia = 1): VerzieEntit {
  const v: VerzieEntit = { [KLUC_ROZPOCTU]: verzia }
  for (const x of r.vymery) v[klucVymery(x.kod)] = verzia
  for (const m of r.moduly) {
    v[klucModulu(m.kod)] = verzia
    for (const s of m.sekcie) v[klucSekcie(s.id)] = verzia
    for (const p of m.polozky) v[klucPolozky(p.id)] = verzia
  }
  return v
}

function existuje(r: Rozpocet, kluc: KlucEntity): boolean {
  return Object.hasOwn(verzieRozpoctu(r), kluc)
}

export type SimulovanyServer = {
  ulozit: Ulozit
  /** prijaté dávky v poradí (aj opakované) */
  prijate: Davka[]
  stav(): { rozpocet: Rozpocet; verzie: VerzieEntit }
  /** zmena iného používateľa priamo na serveri */
  inyPouzivatel(operacie: Operacia[]): void
  /** nasledujúce volania skončia výnimkou (chyba siete) */
  vypadok(pocet: number): void
  /** nasledujúce volanie vráti túto odpoveď */
  nastavOdpoved(v: VysledokUlozenia): void
}

export function simulovanyServer(rozpocet: Rozpocet, moznosti: { kto?: string; kedy?: string } = {}): SimulovanyServer {
  let r = rozpocet
  let verzie = verzieRozpoctu(rozpocet)
  const ulozene = new Map<string, VysledokUlozenia>()
  const prijate: Davka[] = []
  let vypadkov = 0
  let odpoved: VysledokUlozenia | null = null

  const zapis = (operacie: Operacia[]): VysledokUlozenia => {
    const a = aplikujDavku(r, operacie)
    if (!a.ok) return { ok: false, dovod: 'neplatne', sprava: a.chyba.sprava }
    r = a.rozpocet
    const nove: Record<KlucEntity, number | null> = {}
    const v = { ...verzie }
    for (const k of dotknuteEntity(operacie)) {
      if (existuje(r, k)) v[k] = (v[k] ?? 0) + 1
      else delete v[k]
      nove[k] = v[k] ?? null
    }
    verzie = v
    return { ok: true, verzie: nove }
  }

  const ulozit: Ulozit = async (davka) => {
    prijate.push(davka)
    if (vypadkov > 0) {
      vypadkov--
      throw new Error('sieť nedostupná')
    }
    if (odpoved) {
      const o = odpoved
      odpoved = null
      return o
    }
    const skor = ulozene.get(davka.id)
    if (skor) return skor
    for (const [k, ocakavana] of Object.entries(davka.ocakavaneVerzie)) {
      if ((verzie[k] ?? null) !== ocakavana) {
        return {
          ok: false,
          dovod: 'konflikt',
          entita: k,
          kto: moznosti.kto ?? 'Eva Nováková',
          kedy: moznosti.kedy ?? '2026-11-11T21:05:00Z',
          aktualnyStav: { rozpocet: r, verzie: { ...verzie } },
        }
      }
    }
    const vysledok = zapis(davka.operacie)
    if (vysledok.ok) ulozene.set(davka.id, vysledok)
    return vysledok
  }

  return {
    ulozit,
    prijate,
    stav: () => ({ rozpocet: r, verzie: { ...verzie } }),
    inyPouzivatel(operacie) {
      const v = zapis(operacie)
      if (!v.ok) throw new Error('zmena iného používateľa sa nedá aplikovať')
    },
    vypadok(pocet) {
      vypadkov = pocet
    },
    nastavOdpoved(v) {
      odpoved = v
    },
  }
}

/** Ručne riadený transport: každé volanie čaká, kým ho test vyrieši. */
export function rucnyTransport() {
  const volania: { davka: Davka; vyries: (v: VysledokUlozenia) => void; zlyhaj: (e: unknown) => void }[] = []
  const ulozit: Ulozit = (davka) =>
    new Promise((vyries, zlyhaj) => {
      volania.push({ davka, vyries, zlyhaj })
    })
  return { ulozit, volania }
}

/** Nechá dobehnúť čakajúce sľuby (mikroúlohy a časovače s nulovým oneskorením). */
export function dobehni(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0))
}
