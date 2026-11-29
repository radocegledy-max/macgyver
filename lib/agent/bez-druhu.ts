/**
 * Ručná miestnosť bez druhu v príkaze agenta (kolo k22 – zvyšok k21 B11): „pridaj klimatizáciu do každej izby“ vyberá
 * miestnosti podľa druhu (návrh kusov so značkou, karta „Naraz: Izby“) – ručná miestnosť („Vlastný názov“: žiadna značka
 * a žiadna šablóna firmy) nedostane nič, hoci s druhom výberu by dostala. Výsledok to povie tými istými slovami ako štart
 * (`vetaBezDruhu` v `lib/konfigurator/dynamicky/nepridane.ts` – tam „štart ju vynecháva“, tu „vynechal som ju“).
 *
 * Veta príde iba pri výbere podľa druhu (všetky miestnosti toho druhu), aký by ručná miestnosť mohla mať (izby – nie
 * kúpeľne, kuchyne, chodby); miestnosti menované v príkaze („do kúpeľne“) ani „do všetkých miestností“ ju nedajú – ručnú
 * miestnosť tam nikto nevynechal. Bez šablón firmy sa nehodnotí (ako štart – ručná miestnosť sa od miestnosti šablóny bez
 * značiek, napr. Chodby, nerozlíši). Čisté funkcie, nič nemenia.
 */
import { najdiDlazdicu, rozdelenieNavrhu, vyberMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, NavrhMnozstva, SablonaMiestnosti, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { sablonaMiestnosti } from '@/lib/konfigurator/dynamicky/nepridane'
import type { KartaPridana, KusyPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { zoznam } from './texty'

type Sablony = readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[] | undefined

/** Ručné miestnosti bez druhu (bez značky a bez šablóny), v poradí miestností; bez šablón firmy žiadne. */
function rucneBezDruhu(miestnosti: readonly Miestnost[], sablony: Sablony): Miestnost[] {
  if (!sablony || sablony.length === 0) return []
  return [...miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => m.znacky.length === 0 && sablonaMiestnosti(m, sablony) === null)
}

/**
 * Druhy, aké môže mať ručná miestnosť (to isté pravidlo ako štart v kole k22 B1 – `druhyRucnejMiestnosti` balíka B4):
 * značky šablón firmy, z ktorých každá je aspoň v dvoch šablónach (izba – áno; kúpeľňa, kuchyňa, WC, chodba – nie).
 * „Do každej kúpeľne“ ručnú miestnosť nevynechá – nemohla by ňou byť.
 */
function druhyRucnej(sablony: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]): string[][] {
  const pomenovane = sablony.filter((s) => s.nazov.trim() !== '')
  const pocet = new Map<string, number>()
  for (const s of pomenovane) for (const z of new Set(s.znacky)) pocet.set(z, (pocet.get(z) ?? 0) + 1)
  const out: string[][] = []
  for (const s of pomenovane) {
    const znacky = [...new Set(s.znacky)]
    if (znacky.length === 0 || znacky.some((z) => (pocet.get(z) ?? 0) < 2)) continue
    if (!out.some((x) => [...x].sort().join(',') === [...znacky].sort().join(','))) out.push(znacky)
  }
  return out
}

/**
 * Ručné miestnosti, ktoré by výber dal, keby mali niektorý druh ručnej miestnosti (`druhyRucnej`), ktorý má značku
 * výberu – každá zvlášť (hypotéza ako pri štarte).
 */
function vynechane(miestnosti: readonly Miestnost[], sablony: Sablony, znacky: readonly string[], vyberie: (hyp: readonly Miestnost[], kod: string) => boolean): Pick<Miestnost, 'kod' | 'nazov'>[] {
  const rucne = rucneBezDruhu(miestnosti, sablony)
  const druhy = rucne.length > 0 && sablony ? druhyRucnej(sablony).filter((druh) => druh.some((z) => znacky.includes(z))) : []
  return rucne.flatMap((m) => {
    const vyberie1 = (druh: readonly string[]) => vyberie(miestnosti.map((x) => (x.kod === m.kod ? { ...x, znacky: [...druh] } : x)), m.kod)
    return druhy.some(vyberie1) ? [{ kod: m.kod, nazov: m.nazov }] : []
  })
}

/**
 * Vec „do každej izby“ (návrh kusov so značkou – `miestnostiSoZnackou`, `miestnostiSDverami`): ručné miestnosti bez
 * druhu, do ktorých by návrh dal kus, keby mali druh ručnej miestnosti s jeho značkou. Návrh bez značky (podľa okien) =
 * žiadne.
 */
export function bezDruhuNavrhu(navrh: Pick<NavrhMnozstva, 'velicina' | 'znacka' | 'okrem'> | null, miestnosti: readonly Miestnost[], sablony: Sablony): Pick<Miestnost, 'kod' | 'nazov'>[] {
  const znacka = navrh?.znacka
  if (!navrh || !znacka || (navrh.velicina !== 'miestnostiSoZnackou' && navrh.velicina !== 'miestnostiSDverami')) return []
  return vynechane(miestnosti, sablony, [znacka], (hyp, kod) => Object.hasOwn(rozdelenieNavrhu(navrh, hyp), kod))
}

/**
 * Karta „Naraz: Izby“ (výber miestností so značkou): ručné miestnosti bez druhu, ktoré by výber vzal, keby mali druh
 * ručnej miestnosti s jeho značkou. Iný výber (celý byt, bez značiek, podľa prepojenia) = žiadne.
 */
export function bezDruhuVyberu(vyber: VyberMiestnosti | { druh: 'podlaPrepojenia' }, miestnosti: readonly Miestnost[], sablony: Sablony): Pick<Miestnost, 'kod' | 'nazov'>[] {
  if (vyber.druh !== 'soZnackou' || vyber.znacky.length === 0) return []
  return vynechane(miestnosti, sablony, vyber.znacky, (hyp, kod) => vyberMiestnosti(vyber, hyp).includes(kod))
}

/**
 * Veta pre výsledok pravidla „pridaj …“ (`vetaBezDruhuAgenta`): veci, ktoré pribudli podľa návrhu („do každej izby“ –
 * `KusyPrikazu.miestnosti === 'navrh'`), a karty, ktoré pribudli cez „Naraz:“ s výberom podľa značky. Nič = null.
 */
export function vetaBezDruhuPrikazu(
  definicia: DefiniciaKonfiguratora,
  kusy: readonly Pick<KusyPrikazu, 'id' | 'miestnosti'>[],
  veci: readonly { id: string }[],
  karty: readonly Pick<KartaPridana, 'dlazdica' | 'naraz' | 'pridane' | 'uz'>[],
  miestnosti: readonly Miestnost[],
  sablony: Sablony,
): string | null {
  const zVeci = kusy.filter((x) => x.miestnosti === 'navrh' && veci.some((y) => y.id === x.id)).flatMap((x) => bezDruhuNavrhu(najdiDlazdicu(definicia, x.id)?.navrhMnozstva ?? null, miestnosti, sablony))
  const zKariet = karty.flatMap((x) => {
    const n = x.naraz && x.pridane.length + x.uz.length > 0 ? najdiDlazdicu(definicia, x.dlazdica)?.navrhyMiestnosti?.find((y) => y.id === x.naraz?.id) : undefined
    return n ? bezDruhuVyberu(n.vyber, miestnosti, sablony) : []
  })
  return vetaBezDruhuAgenta([...zVeci, ...zKariet])
}

/**
 * „Šatník nemá druh miestnosti – vynechal som ju, pridajte ju ťuknutím.“, viac „Šatník a Pracovňa nemajú druh miestnosti –
 * vynechal som ich, pridajte ich ťuknutím.“ (zámeno ako pri štarte – „ju“ = miestnosť). Žiadna = null.
 */
export function vetaBezDruhuAgenta(miestnosti: readonly Pick<Miestnost, 'kod' | 'nazov'>[]): string | null {
  const jedinecne = miestnosti.filter((m, i) => miestnosti.findIndex((x) => x.kod === m.kod) === i)
  if (jedinecne.length === 0) return null
  const jedna = jedinecne.length === 1
  return `${zoznam(jedinecne.map((m) => m.nazov))} ${jedna ? 'nemá' : 'nemajú'} druh miestnosti – vynechal som ${jedna ? 'ju' : 'ich'}, pridajte ${jedna ? 'ju' : 'ich'} ťuknutím.`
}
