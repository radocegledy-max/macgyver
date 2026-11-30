/**
 * Kolo k23 (docs/KOLO-K23.md R6 – a-B3, b-A3): súvislosť a zvyklosť pridajú vec tam, kam patrí, a povedia to.
 *
 * - „Pridať prácu“ v Kontrole súvislostí a „Zvyčajne aj → Pridať“ zapnú dlaždicu do **miestností výskytu, ktorý ich
 *   spustil** (dlažba v Kúpeľni a WC → Nivelizácia – Kúpeľňa, WC; zrkadlo v Kúpeľni → rám do Kúpeľne), nie do
 *   predvolených miestností dlaždice (celý byt).
 * - Veta výsledku miestnosti menuje; dlaždica, ktorá sa po miestnostiach neráta, to povie.
 *
 * Rozhoduje tvar definície (zdroj množstva dlaždice: miestnosti, kusy po miestnostiach, ostatné), nie kód modulu.
 * Čisté funkcie – volá ich panel Agent (`AgentKontext`) cez obsluhu obrazovky (jedna dávka, jedno Vrátiť).
 */
import type { Miestnost, Modul } from '@/lib/kalkulacia'
import { kdeVyskytu } from '@/lib/kalkulacia/konfigurator/nazov'
import { kusyVyskytu } from '@/lib/kalkulacia/konfigurator/kusy'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, Krok, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { dlazdicaKonfigu, jeZapnuta, najdiVyskyt, pridajKusy, pridajMiestnosti, zapniDlazdicu, zmenVyskyt, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { predvoleneVolbyVyskytu } from '@/lib/konfigurator/dynamicky/prace'
import { katalogyDlazdic } from './upravy'

/** Miesta výskytov, ktoré súvislosť spustili: kódy miestností (v poradí zákazky) a pri veci kusy v miestnosti. */
export type MiestaSpustaca = { kody: readonly string[]; kusy?: Readonly<Record<string, number>> }

/** Výskyt riadku modulu podľa `konfigKluc` (`<výskyt>:hl`, `<výskyt>:<súčasť>`); zlúčený riadok (`k-…`) ani pôvodná nie. */
function vyskytRiadku(konfig: KonfigModulu, konfigKluc: string | null): Vyskyt | null {
  if (konfigKluc === null || konfigKluc.startsWith('k-')) return null
  const i = konfigKluc.lastIndexOf(':')
  return i > 0 ? (najdiVyskyt(konfig, konfigKluc.slice(0, i))?.vyskyt ?? null) : null
}

/**
 * Miestnosti výskytov, z ktorých sú riadky `ids` (spúšťače súvislosti, riadky položky A zvyklosti): výskyt z miestností
 * (bez vlastného množstva) dá svoje miestnosti, vec svoje miestnosti s kusmi (najväčší počet, keď je tá istá miestnosť
 * vo viacerých výskytoch). Pôvodná položka, vlastné množstvo, „Inde“ ani plochy iného konfigurátora miestnosť nepovedia.
 * Nič známe = null (dlaždica sa zapne ako klik – predvolené miestnosti).
 */
export function miestaRiadkov(modul: Pick<Modul, 'polozky' | 'konfig'>, ids: readonly string[], miestnosti: readonly Miestnost[]): MiestaSpustaca | null {
  const konfig = modul.konfig
  if (!konfig) return null
  const kody = new Set<string>()
  const kusy: Record<string, number> = {}
  let vec = false
  for (const id of ids) {
    const v = vyskytRiadku(konfig, modul.polozky.find((p) => p.id === id)?.konfigKluc ?? null)
    if (!v) continue
    if (v.rozmiestnenie) {
      vec = true
      for (const [kod, n] of kusyVyskytu(v, miestnosti).podla) {
        kody.add(kod)
        kusy[kod] = Math.max(kusy[kod] ?? 0, Number(n))
      }
    } else if (v.vlastne === null) for (const kod of v.miestnosti) kody.add(kod)
  }
  const poradie = [...miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => kody.has(m.kod))
  if (poradie.length === 0) return null
  return { kody: poradie.map((m) => m.kod), ...(vec ? { kusy: Object.fromEntries(poradie.map((m) => [m.kod, kusy[m.kod] ?? 1])) } : {}) }
}

/**
 * Kam dlaždica išla: `miestnosti` = výskyt z miestností (kódy výskytu), `vec` = kusy po miestnostiach, `odvodene` =
 * množstvo z miestností iných dlaždíc (silikón z obkladu – ich názvy), `bezMiestnosti` = zdroj množstva sa po
 * miestnostiach neráta (kusy, vypínač, ručne, rozmer). Materiál a plochy z prác iného konfigurátora = null (veta bez
 * miesta).
 */
export type KamDlazdice =
  | { druh: 'miestnosti'; kody: readonly string[] }
  | { druh: 'vec'; kusy: Readonly<Record<string, number>>; inde: number }
  | { druh: 'odvodene'; zdroje: readonly string[] }
  | { druh: 'bezMiestnosti' }

export type VysledokDoMiestnosti = {
  konfig: KonfigModulu
  /** nový výskyt (obrazovka ho ukáže); null = nič sa nezmenilo (dlaždica už je zapnutá alebo neznáma) */
  vyskyt: string | null
  kam: KamDlazdice | null
  /** predvolené voľby nového výskytu (ako veta po kliku) */
  ponechane: string[]
}

/**
 * Zapne dlaždicu `id` do miestností `miesta` (jedna zmena volieb):
 * - zdroj miestnosti: nový výskyt s týmito miestnosťami (v skupine miestností – podlaha – sa presunú z iných výskytov ako
 *   pri „Naraz:“); zapamätané výskyty vypnutej dlaždice nahradí (jedno Vrátiť ich vráti) – ako „pridaj“ pri veci;
 * - vec (kusy po miestnostiach): kusy do tých miestností – pri spúšťači veci toľko kusov ako on (zrkadlo 2 → rám 2), inak 1;
 * - ostatné zdroje a `miesta` null: ako klik (`zapniDlazdicu` – predvolené miestnosti).
 * Zapnutú dlaždicu nemení (`vyskyt` null).
 */
export function zapniDoMiestnosti(k: KontextAkcie, konfig: KonfigModulu, id: Id, miesta: MiestaSpustaca | null): VysledokDoMiestnosti {
  const nic: VysledokDoMiestnosti = { konfig, vyskyt: null, kam: null, ponechane: [] }
  const dl = dlazdicaKonfigu(k.definicia, konfig, id)?.dlazdica
  if (!dl || jeZapnuta(konfig, id)) return nic
  const kody = (miesta?.kody ?? []).filter((kod) => k.miestnosti.some((m) => m.kod === kod))
  let c = konfig
  let vyskyt: string | null = null
  if (dl.mnozstvo.druh === 'kusyVMiestnostiach' && kody.length > 0) {
    // skupiny miestností s rovnakým počtom kusov (jedno volanie jadra na skupinu – tie isté voľby = ten istý výskyt)
    const skupiny = new Map<number, string[]>()
    for (const kod of kody) {
      const n = Math.max(1, Math.round(miesta?.kusy?.[kod] ?? 1))
      skupiny.set(n, [...(skupiny.get(n) ?? []), kod])
    }
    for (const [n, tie] of skupiny) {
      const r = pridajKusy(k, c, id, { kusy: String(n), miestnosti: tie })
      if (!r.ok) return nic
      c = r.konfig
      vyskyt ??= r.vyskyt
    }
  } else if (dl.mnozstvo.druh === 'miestnosti' && kody.length > 0) {
    // nový výskyt (zapamätané sa nahradia) s miestnosťami spúšťača namiesto predvolených
    const bez = { ...c, dlazdice: Object.fromEntries(Object.entries(c.dlazdice).filter(([x]) => x !== id)) }
    const z = zapniDlazdicu(k, bez, id)
    if (!z.vyskyt) return nic
    vyskyt = z.vyskyt
    c = zmenVyskyt(z.konfig, id, vyskyt, (v) => ({ ...v, vlastne: null, miestnosti: [] }))
    c = pridajMiestnosti(k.definicia, c, id, vyskyt, kody).konfig
  } else {
    const z = zapniDlazdicu(k, c, id)
    if (!z.vyskyt) return nic
    c = z.konfig
    vyskyt = z.vyskyt
  }
  if (vyskyt === null) return nic
  return { konfig: c, vyskyt, kam: kamVyskytu(k.definicia, dl, c, id, vyskyt, k.miestnosti), ponechane: predvoleneVolbyVyskytu(k.definicia, c, id, vyskyt) }
}

/** Kam výskyt `vyskyt` dlaždice ide (po zapnutí). */
function kamVyskytu(definicia: DefiniciaKonfiguratora, dl: Dlazdica, konfig: KonfigModulu, id: Id, vyskyt: string, miestnosti: readonly Miestnost[]): KamDlazdice | null {
  const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  const z = dl.mnozstvo
  if (z.druh === 'odvodene') return { druh: 'odvodene', zdroje: [z.zDlazdice, ...(z.aj ?? [])].flatMap((x) => dlazdicaKonfigu(definicia, konfig, x)?.dlazdica.nazov ?? []) }
  if (z.druh === 'zPrace' || z.druh === 'plochyPrace') return null
  if (z.druh === 'kusyVMiestnostiach') {
    // všetky výskyty, ktoré zapnutie dalo (skupiny s iným počtom kusov idú do toho istého výskytu)
    const kusy: Record<string, number> = {}
    let inde = 0
    for (const x of konfig.dlazdice[id]?.vyskyty ?? []) {
      const r = kusyVyskytu(x, miestnosti)
      for (const [kod, n] of r.podla) kusy[kod] = (kusy[kod] ?? 0) + Number(n)
      inde += Number(r.inde)
    }
    return { druh: 'vec', kusy, inde }
  }
  if (z.druh === 'miestnosti') return v && v.vlastne === null ? { druh: 'miestnosti', kody: v.miestnosti } : null
  return { druh: 'bezMiestnosti' }
}

/** Názov dlaždice uprostred vety malým (skratka „WC“, „SDK“ ostane). */
const malymNazov = (t: string) => (/^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLocaleLowerCase('sk') + t.slice(1) : t)

/** „A“, „A alebo B“, „A, B alebo C“. */
const alebo = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} alebo ${x.at(-1)}`)

/**
 * Veta výsledku (kolo k23 a-B3): „Pridaná práca: Nivelizácia – Kúpeľňa, WC.“, všetky miestnosti „– celý byt.“, vec
 * „Pridané: Kovový rám zrkadla – Kúpeľňa.“ (kusy ako v názve riadku – „Kúpeľňa 2×“), množstvo z inej dlaždice
 * „Pridaná práca: Silikónovanie – ráta sa z miestností, kde je obklad.“, dlaždica, ktorá sa po miestnostiach neráta:
 * „Pridaná práca: Doprava a odvoz odpadu – ráta sa za celý byt, nie po miestnostiach.“ Predvolené voľby ako po kliku.
 * `material` = konfigurátor materiálu z prác (02 – „Pridaný materiál“).
 */
export function vetyDoMiestnosti(
  v: Pick<VysledokDoMiestnosti, 'kam' | 'ponechane'>,
  nazov: string,
  definicia: Pick<DefiniciaKonfiguratora, 'texty'>,
  miestnosti: readonly Miestnost[],
  { material = false }: { material?: boolean } = {},
): { hlavna: string; dalsie: string[]; preskocene: string[] } {
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const kam = v.kam
  const dalsie = v.ponechane.length > 0 ? [`Predvolené voľby ostali: ${v.ponechane.join(', ')}. Zmeníte ich pri práci v konfigurátore.`] : []
  if (kam?.druh === 'vec') {
    const tu = zoradene.filter((m) => (kam.kusy[m.kod] ?? 0) > 0)
    const kde = kdeVyskytu({ nazvy: tu.map((m) => m.nazov), pocetVsetkych: zoradene.length, vlastne: false, pocty: tu.map((m) => kam.kusy[m.kod] ?? 0), inde: kam.inde }, definicia.texty)
    return { hlavna: `Pridané: ${nazov} – ${kde}.`, dalsie, preskocene: [] }
  }
  const slovo = material ? 'Pridaný materiál' : 'Pridaná práca'
  if (kam?.druh === 'miestnosti' && kam.kody.length > 0) {
    const kde = kdeVyskytu({ nazvy: zoradene.filter((m) => kam.kody.includes(m.kod)).map((m) => m.nazov), pocetVsetkych: zoradene.length, vlastne: false }, definicia.texty)
    return { hlavna: `${slovo}: ${nazov} – ${kde}.`, dalsie, preskocene: [] }
  }
  if (kam?.druh === 'odvodene' && kam.zdroje.length > 0) return { hlavna: `${slovo}: ${nazov} – ráta sa z miestností, kde je ${alebo(kam.zdroje.map(malymNazov))}.`, dalsie, preskocene: [] }
  if (kam?.druh === 'bezMiestnosti') return { hlavna: `${slovo}: ${nazov} – ráta sa za celý byt, nie po miestnostiach.`, dalsie, preskocene: [] }
  return { hlavna: `${slovo}: ${nazov}.`, dalsie, preskocene: [] }
}

/**
 * Dlaždica, ktorá rieši položku cenníka `katalog` (kolo k23 b-A3 – „Zvyčajne aj“, ako k22 R5 pri skriptoch zo zvyklosti):
 * najprv dlaždica, ktorej hlavný riadok (aj voľba parametra) je tá položka, potom dlaždica so súčasťou s ňou. Skrytá a
 * materiál z prác (iba keď je zapnutá) sa preskočia. `zapnuta` = už je v zákazke (zapnutím sa nič nepridá). Nič = null.
 */
export function dlazdicaPolozky(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, katalog: string): { dlazdica: Dlazdica; krok: Krok; zapnuta: boolean } | null {
  const hlavne = katalogyDlazdic(definicia)
  const vsetky = katalogyDlazdic(definicia, { vsetkySucasti: true })
  const kandidati = definicia.kroky.flatMap((krok) => [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])].map((dlazdica) => ({ dlazdica, krok, zapnuta: jeZapnuta(konfig, dlazdica.id) })))
  const mozne = kandidati.filter((x) => x.zapnuta || (x.dlazdica.skryta !== true && x.dlazdica.mnozstvo.druh !== 'zPrace'))
  return mozne.find((x) => hlavne[x.dlazdica.id]?.includes(katalog)) ?? mozne.find((x) => vsetky[x.dlazdica.id]?.includes(katalog)) ?? null
}

/**
 * Položky cenníka, ktoré v module rieši zapnutá dlaždica (kolo k23 b-A3): „Zvyčajne aj“ sa pri nich neponúkne – vec už je
 * v zákazke z dlaždice, aj keď jej riadok nesie inú položku (voľba typu, vypnutá súčasť).
 */
export function polozkyZapnutychDlazdic(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>): Set<string> {
  const vsetky = katalogyDlazdic(definicia, { vsetkySucasti: true })
  return new Set(Object.entries(vsetky).flatMap(([id, kat]) => (jeZapnuta(konfig, id) ? kat : [])))
}
