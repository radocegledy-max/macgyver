/**
 * Čistá logika panela Agent (bez Reactu): čo panel ukáže podľa obrazovky a roly (skripty, časti), operácie a vety
 * pravidiel bez AI, ktoré vykoná panel sám (zapnutie konfigurátorov, miestnosti z príkazu), pokojné vety bez práva
 * a mimo zákazky a zhrnutie zmien medzi verziami bez AI. Rozpoznanie príkazu je v `lib/agent/prikaz.ts`.
 */
import type { Rola } from '@/lib/auth/role'
import type { Miestnost } from '@/lib/kalkulacia'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { fcislo, NB, norm, plural } from '@/lib/kalkulacia/format'
import type { Operacia } from '@/lib/operacie'
import { rozpoznajPrikaz, type DlazdicaPrikazu, type KontextPrikazu, type MiestnostPrikazu, type ObrazovkaAgenta } from '@/lib/agent/prikaz'
import { jeObrazovkaZakazky, textPrikladuPrace, textPrikladuVeci } from '@/lib/agent/obrazovky'
import { zoznam, type VetyVysledku } from '@/lib/agent/texty'
import type { PohladPorovnania } from '@/lib/pohlady/zakazky'
import type { RezimUprav } from '@/lib/store'
import { dalsiKodMiestnosti, nazovNovejMiestnosti } from '@/components/miestnosti/miestnosti'

/** Najviac toľko čipov skriptov v paneli naraz – zvyšok rozbalí „Ďalšie skripty (n)“ priamo v paneli. */
export const NAJVIAC_CIPOV = 6

/** Tichý riadok na konci panela – rovnaký na každej obrazovke. */
export const TICHY_RIADOK = 'Skripty a kontroly bežia bez AI. AI sa použije iba pri voľnom príkaze.'

/**
 * Čo robí čip skriptu na obrazovke: `spustit` (kroky zákazky 1 – 4), `novaZakazka` (Zákazky – otvorí Novú zákazku
 * s týmto skriptom), `odkaz` (Správa, Účet, detail zákazky – iba „Spravovať skripty“ pre Admina), `nic` (Čitateľ, Rozpočtár
 * mimo zákazky – časť Skripty nie je).
 */
export type RezimSkriptov = 'spustit' | 'novaZakazka' | 'odkaz' | 'nic'

export function rezimSkriptov(o: ObrazovkaAgenta, rola: Rola): RezimSkriptov {
  if (rola === 'citatel') return 'nic'
  if (jeObrazovkaZakazky(o)) return 'spustit'
  if (o === 'zakazky') return 'novaZakazka'
  return rola === 'admin' ? 'odkaz' : 'nic'
}

/**
 * Veta, keď firma skripty má, ale všetky sú vypnuté (kolo k20, C5): kto ich zapne – administrátor v Správe (Admin to
 * urobí sám cez „Spravovať skripty“).
 */
export function vetaVypnutychSkriptov(vypnute: number, admin: boolean): string {
  return `Skripty firmy sú vypnuté (${vypnute}) – ${admin ? 'zapnete ich v Správe' : 'zapne ich administrátor v Správe'}.`
}

/**
 * Veta prázdnej časti Skripty – krátko, čo s tým. Firma ešte nemá skripty → uložiť zákazku ako skript; má iba vypnuté
 * (`vypnute`, kolo k20 C5) → pravdivá veta, kto ich zapne.
 */
export function vetaBezSkriptov(r: RezimSkriptov, mozeUlozit: boolean, vypnute = 0, admin = false): string {
  if (vypnute > 0) return vetaVypnutychSkriptov(vypnute, admin)
  if (r === 'spustit' && mozeUlozit) return 'Firma zatiaľ nemá skripty. Uložte túto zákazku ako skript – nabudúce ju zložíte jedným klikom.'
  return 'Firma zatiaľ nemá skripty. Uložte hotovú zákazku ako skript (v jej paneli Agent) – nabudúce ju zložíte jedným klikom.'
}

/** Veta časti Skripty v Správe a na Účte (skripty sa spúšťajú v zákazke; iba Admin – `odkaz`). */
export function vetaSkriptovMimoZakazky(pocet: number, vypnute = 0): string {
  if (pocet === 0) return vypnute > 0 ? vetaVypnutychSkriptov(vypnute, true) : 'Firma zatiaľ nemá skripty.'
  return `Firma má ${plural(pocet, 'skript', 'skripty', 'skriptov')} – spúšťajú sa v otvorenej zákazke alebo pri novej zákazke.`
}

/**
 * Režim úprav pre vety agenta (kolo k21 C5): Čitateľ v odoslanej verzii novú verziu vytvoriť nemôže – dôvodom je jeho
 * prístup, nie verzia („Pre zmeny vytvorte novú verziu.“ by ho posielala robiť nemožné). Rovnako v staršej neodoslanej
 * verzii („Zmeny robte v poslednej verzii.“ – fáza C k22, ako pás B3 `TEXTY.staraCitanie`). Ostatné ako obchod.
 */
export function rezimAgenta(rezim: RezimUprav | null, rola: Rola): RezimUprav | null {
  return rola === 'citatel' && (rezim === 'zamknute' || rezim === 'stara') ? 'iba-citanie' : rezim
}

/**
 * Pokojná veta, prečo príkaz nemôže meniť zákazku (null = smie): odoslaná alebo staršia verzia, prístup len na
 * čítanie. Prechody, hľadanie a texty fungujú ďalej. `novsia` = zákazka má novšiu verziu (`ZakazkaShellu.novsia`) –
 * odoslaná verzia neposiela vytvoriť ďalšiu, zmeny sa robia v najnovšej (fáza C k22, ako pás B3 `TEXTY.zamknuteNovsia`).
 */
export function vetaBezPrava(rezim: RezimUprav | null, spusta: boolean, novsia = false): string | null {
  if (rezim === 'zamknute') return `Verzia je odoslaná – agent ju nemení. ${novsia ? 'Zmeny sa robia v najnovšej verzii.' : 'Pre zmeny vytvorte novú verziu.'}`
  if (rezim === 'stara') return 'Toto je staršia verzia – agent ju nemení. Zmeny robte v poslednej verzii.'
  if (rezim === 'iba-citanie' || !spusta) return 'Máte prístup len na čítanie – agent vám otvorí obrazovku alebo nájde zákazku, zákazku nemení.'
  return null
}

/** Krátka veta výsledku príkazu, ktorý by menil zákazku bez práva (dlhšie vysvetlenie je pod poľom); `novsia` ako vyššie. */
export function vetaZakazane(rezim: RezimUprav | null, novsia = false): string {
  if (rezim === 'zamknute') return `Verzia je odoslaná – túto zmenu nespravím. ${novsia ? 'Zmeny sa robia v najnovšej verzii.' : 'Vytvorte novú verziu.'}`
  if (rezim === 'stara') return 'Toto je staršia verzia – túto zmenu nespravím. Zmeny robte v poslednej verzii.'
  return 'Zákazku nemením – máte prístup len na čítanie.'
}

/**
 * Čitateľ napísal názov skriptu firmy (kolo k21 C6): skript existuje, iba ho nesmie spustiť – nie „Toto zatiaľ neviem.“
 * (Čitateľ skripty v paneli nevidí; zhodu overí server – `jeSkriptFirmy`).
 */
export const VETA_SKRIPTU_BEZ_PRAVA = 'Skript mení zákazku – máte prístup len na čítanie.'

/** Pravidlo, ktoré platí iba v otvorenej zákazke (kroky 1 – 4). */
export function vetaMimoZakazky(co: 'konfiguratory' | 'miestnosti' | 'ulozitSkript' | 'skript'): string {
  switch (co) {
    case 'konfiguratory':
      return 'Konfigurátory zapnete v otvorenej zákazke – otvorte ju a skúste to znova.'
    case 'miestnosti':
      return 'Miestnosti pridáte v otvorenej zákazke – otvorte ju a skúste to znova.'
    case 'ulozitSkript':
      return 'Ako skript sa ukladá otvorená zákazka – otvorte ju a skúste to znova.'
    case 'skript':
      return 'Skript spustíte v otvorenej zákazke alebo pri novej zákazke (Zákazky → Nová zákazka).'
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátory („zapni podlahy a elektro“)
// ---------------------------------------------------------------------------------------------------------------

/** `polozky` = počet položiek konfigurátora v zákazke (veta pri vypnutí – fáza C k22); chýba = nehovorí sa. */
type ModulPrikazu = { kod: string; nazov: string; zapnuty: boolean; polozky?: number }

/**
 * Zapnutie / vypnutie konfigurátorov z príkazu: operácie `modul.uprav { zapnuty }` iba pre tie, ktoré treba zmeniť
 * (jedna dávka = jedno Vrátiť), a vety výsledku („Zapnuté: Podlaha a Elektroinštalácia.“, „Už zapnuté: …“,
 * „Nenašiel som: „xyz“.“). Vypnutý konfigurátor s položkami povie, čo s nimi je – to isté ako oznam kroku 1
 * (`oznamVypnutia`): „V konfigurátore Kamenárstvo ostávajú uložené 3 položky – do ponuky nepôjdu, kým ho nezapnete.“, „… ostáva uložená 1 položka – do ponuky nepôjde …“
 * (fáza C k22 – „vypni <otvorený konfigurátor>“ s obsahom).
 */
export function zmenaKonfiguratorov(
  r: { zapnut: readonly string[]; vypnut: readonly string[]; nenajdene: readonly string[]; nejasne?: readonly { cast: string; kody: readonly string[] }[] },
  moduly: readonly ModulPrikazu[],
): { operacie: Operacia[]; vety: VetyVysledku } {
  const podlaKodu = new Map(moduly.map((m) => [m.kod, m]))
  const nazov = (kod: string) => podlaKodu.get(kod)?.nazov ?? kod
  const zapnut = r.zapnut.filter((k) => podlaKodu.get(k)?.zapnuty === false)
  const vypnut = r.vypnut.filter((k) => podlaKodu.get(k)?.zapnuty === true)
  const uzZapnute = r.zapnut.filter((k) => podlaKodu.get(k)?.zapnuty === true)
  const uzVypnute = r.vypnut.filter((k) => podlaKodu.get(k)?.zapnuty === false)
  const operacie: Operacia[] = [
    ...zapnut.map((modul): Operacia => ({ typ: 'modul.uprav', modul, zmeny: { zapnuty: true } })),
    ...vypnut.map((modul): Operacia => ({ typ: 'modul.uprav', modul, zmeny: { zapnuty: false } })),
  ]
  const casti: string[] = []
  if (zapnut.length > 0) casti.push(`Zapnuté: ${zoznam(zapnut.map(nazov))}.`)
  if (vypnut.length > 0) casti.push(`Vypnuté: ${zoznam(vypnut.map(nazov))}.`)
  for (const kod of vypnut) {
    const n = podlaKodu.get(kod)?.polozky ?? 0
    const dve = n >= 2 && n <= 4
    if (n > 0) casti.push(`V konfigurátore ${nazov(kod)} ${n === 1 ? 'ostáva uložená' : dve ? 'ostávajú uložené' : 'ostáva uložených'} ${plural(n, 'položka', 'položky', 'položiek')} – do ponuky ${dve ? 'nepôjdu' : 'nepôjde'}, kým ho nezapnete.`)
  }
  if (uzZapnute.length > 0) casti.push(`Už ${uzZapnute.length === 1 ? 'zapnutý' : 'zapnuté'}: ${zoznam(uzZapnute.map(nazov))}.`)
  if (uzVypnute.length > 0) casti.push(`Už ${uzVypnute.length === 1 ? 'vypnutý' : 'vypnuté'}: ${zoznam(uzVypnute.map(nazov))}.`)
  if (r.nenajdene.length > 0) casti.push(`Nenašiel som: ${zoznam(r.nenajdene.map((n) => `„${n}“`))}.`)
  for (const n of r.nejasne ?? []) {
    const nazvy = n.kody.map(nazov)
    casti.push(`Pri „${n.cast}“ neviem, ktorý myslíte: ${nazvy.slice(0, -1).join(', ')} alebo ${nazvy.at(-1)} – napíšte celý názov.`)
  }
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { operacie, vety: { hlavna, dalsie, preskocene: [] } }
}

// ---------------------------------------------------------------------------------------------------------------
// Práce dynamického konfigurátora („pridaj maľbu“, kolo k11)
// ---------------------------------------------------------------------------------------------------------------

type DlazdicaVety = { id: string; nazov: string; krok: string }

/**
 * Príklad pod poľom v Skladaní dynamického konfigurátora: „pridaj <práca>“ so skutočnou dlaždicou (nič napevno) –
 * prvá ešte nezapnutá, ktorú pravidlo príkazu naozaj rozpozná ako ju samu (nie konfigurátor, nie nejasnú). Definícia
 * s vecami (kolo k14) ukáže najprv, čo agent s vecami vie: vec s návrhom množstva a počtom kusov návrhu v zákazke
 * („pridaj 4× radiátor“ – pravidlo ich dá podľa návrhu), inak vec bez počtu („pridaj wc závesné“ – kus na predvolené
 * miesto, bez miestností pod „Inde“). Mriežka so zvyčajnými počtami (kolo k15) najprv „vyplň zvyčajné počty“, keď je
 * čo vyplniť, inak „pridaj 2 zásuvky do miestnosti Obývačka“. Žiadna taká → null (príklad sa vynechá).
 */
export function prikladPrace(dlazdice: readonly DlazdicaPrikazu[], k: KontextPrikazu): string | null {
  const rozpoznaj = (text: string) => rozpoznajPrikaz(text, { ...k, dlazdice })
  const karty = prikladKariet(dlazdice, k, rozpoznaj)
  if (karty) return karty
  const mriezka = prikladMriezky(dlazdice, k, rozpoznaj)
  if (mriezka) return mriezka
  const veci = dlazdice.filter((d) => d.vec !== undefined && !d.zapnuta)
  for (const d of veci) {
    const n = d.vec?.kusyNavrhu ?? 0
    if (n < 2) continue
    const text = textPrikladuVeci(d.nazov, n)
    if (jeKusVeci(rozpoznaj(text), d.id, n)) return text
  }
  for (const d of veci) {
    const text = textPrikladuPrace(d.nazov)
    if (jeKusVeci(rozpoznaj(text), d.id, null)) return text
  }
  for (const d of dlazdice) {
    if (d.zapnuta) continue
    const text = textPrikladuPrace(d.nazov)
    const r = rozpoznaj(text)
    if (r.druh === 'dlazdice' && r.zapnut.length === 1 && r.zapnut[0] === d.id && r.nejasne.length === 0 && r.nenajdene.length === 0) return text
  }
  return null
}

/**
 * Príklad v mriežke miestností (kolo k15): kým má niektorá prázdna miestnosť zvyčajné počty, „vyplň zvyčajné počty“;
 * inak „pridaj 2 zásuvky do miestnosti Obývačka“ (tvar veci z definície, prvá miestnosť zákazky – názov v 1. páde
 * za slovom „miestnosti“, nič sa neskloňuje). Príklad musí pravidlom prejsť; definícia bez zvyčajných počtov = null.
 */
function prikladMriezky(dlazdice: readonly DlazdicaPrikazu[], k: KontextPrikazu, rozpoznaj: (text: string) => ReturnType<typeof rozpoznajPrikaz>): string | null {
  const veci = dlazdice.filter((d) => d.vec?.zvycajne !== undefined)
  if (veci.length === 0) return null
  if (veci.some((d) => (d.vec?.zvycajne?.vyplni ?? 0) > 0) && rozpoznaj(PRIKLAD_ZVYCAJNYCH).druh === 'zvycajne') return PRIKLAD_ZVYCAJNYCH
  const prva = k.miestnostiZakazky?.[0]
  if (!prva) return null
  for (const d of veci) {
    const tvar = d.vec?.tvary?.[1]
    if (!tvar) continue
    const text = `pridaj 2 ${tvar} do miestnosti ${prva.nazov}`
    if (jeKusVeci(rozpoznaj(text), d.id, 2, [prva.kod])) return text
  }
  return null
}

/**
 * Príklad pri dlaždici s kartami (kolo k16, 05 Podlaha): „pridaj laminát do miestnosti Obývačka“ – prvá karta (krátky
 * názov z definície) a prvá miestnosť zákazky, ktorá ešte nemá žiadnu podlahu (inak prvá, ktorú karta nemá; názov
 * v 1. páde za slovom „miestnosti“ – nič sa neskloňuje). Karta z plôch práce iného konfigurátora (09 – kolo k21 C2)
 * berie iba miestnosť, kde má zdroj pre ňu voľnú plochu (`KartaPrikazu.volne`); bez nej (alebo bez stavu zdroja) sa
 * príklad vynechá – inak by panel odpovedal „nie je voľná plocha“. Príklad musí pravidlom prejsť; bez kariet či
 * miestností null.
 */
function prikladKariet(dlazdice: readonly DlazdicaPrikazu[], k: KontextPrikazu, rozpoznaj: (text: string) => ReturnType<typeof rozpoznajPrikaz>): string | null {
  const miestnosti = k.miestnostiZakazky ?? []
  for (const d of dlazdice) {
    if (!d.karty) continue
    // karta veci (10, kolo k17): „pridaj 2 svietidlá do miestnosti Obývačka“ – tvar veci z definície (predvolená karta),
    // krátky názov karty v 1. páde by vo vete neznel („pridaj veľká plafoniéra“); bez tvarov príklad nie je
    if (d.vec?.parameterKariet) {
      const tvar = d.vec.tvary?.[1]
      const prva = miestnosti[0]
      if (!tvar || !prva) continue
      const text = `pridaj 2 ${tvar} do miestnosti ${prva.nazov}`
      if (jeKusVeci(rozpoznaj(text), d.id, 2, [prva.kod])) return text
      continue
    }
    const obsadene = new Set(d.karty.volby.flatMap((v) => v.kody))
    for (const v of d.karty.volby) {
      // plochy práce: iba miestnosť s voľnou plochou zdroja (kolo k21 C2)
      const volne = d.plochy ? (v.volne ?? []) : null
      const m = volne !== null ? miestnosti.find((x) => volne.includes(x.kod)) : (miestnosti.find((x) => !obsadene.has(x.kod)) ?? miestnosti.find((x) => !v.kody.includes(x.kod)))
      if (!m) continue
      const text = `pridaj ${v.kratko ?? v.nazov} do miestnosti ${m.nazov}`
      const r = rozpoznaj(text)
      if (r.druh !== 'dlazdice' || r.zapnut.length + r.uzZapnute.length + r.nejasne.length + r.nenajdene.length + (r.kusy?.length ?? 0) > 0) continue
      const [x, ...dalsie] = r.karty ?? []
      if (x && dalsie.length === 0 && x.id === d.id && x.volba === v.id && Array.isArray(x.miestnosti) && x.miestnosti.join(',') === m.kod) return text
    }
  }
  return null
}

/** Príkaz „Vyplniť zvyčajné počty“ v paneli (príklad pod poľom, kolo k15). */
export const PRIKLAD_ZVYCAJNYCH = 'vyplň zvyčajné počty'

/** Rozpoznanie je práve jedna vec s daným počtom, s danými miestnosťami (null = bez miestnosti) a bez ničoho navyše. */
function jeKusVeci(r: ReturnType<typeof rozpoznajPrikaz>, id: string, pocet: number | null, miestnosti: readonly string[] | null = null): boolean {
  if (r.druh !== 'dlazdice' || r.zapnut.length + r.uzZapnute.length + r.nejasne.length + r.nenajdene.length + (r.bezMiesta?.length ?? 0) > 0) return false
  const [x, ...dalsie] = r.kusy ?? []
  if (x === undefined || dalsie.length > 0 || x.id !== id || x.pocet !== pocet) return false
  return miestnosti === null ? x.miestnosti === null : Array.isArray(x.miestnosti) && x.miestnosti.join(',') === miestnosti.join(',')
}

/**
 * Vety pravidla „pridaj <práca>“: „Pridaná práca: Maľba (Maľovanie).“, predvolené voľby, ktoré ostali ako po kliku,
 * už zapnuté, nenájdené a nejasné časti príkazu. `material` = konfigurátor materiálu z prác (02): „Pridaný materiál:
 * Materiál na obklad stien (Obklady).“, „ktorý materiál myslíte“.
 */
export function vetyDlazdic(
  r: { uzZapnute: readonly string[]; nenajdene: readonly string[]; nejasne: readonly { cast: string; ids: readonly string[] }[] },
  dlazdice: readonly DlazdicaVety[],
  zapnute: readonly DlazdicaVety[],
  ponechane: readonly string[],
  { material = false }: { material?: boolean } = {},
): VetyVysledku {
  const dl = (id: string) => dlazdice.find((d) => d.id === id)
  const sKrokom = (d: DlazdicaVety) => `${d.nazov} (${d.krok})`
  const casti: string[] = []
  if (zapnute.length > 0) casti.push(`${material ? 'Pridaný materiál' : zapnute.length === 1 ? 'Pridaná práca' : 'Pridané práce'}: ${zoznam(zapnute.map(sKrokom))}.`)
  if (ponechane.length > 0) casti.push(`Predvolené voľby ostali: ${ponechane.join(', ')}. Zmeníte ich pri práci v konfigurátore.`)
  const uz = r.uzZapnute.flatMap((id) => dl(id) ?? [])
  if (uz.length > 0) casti.push(`Už ${uz.length === 1 ? 'je' : 'sú'} v zákazke: ${zoznam(uz.map(sKrokom))}.`)
  if (r.nenajdene.length > 0) casti.push(`Nenašiel som: ${zoznam(r.nenajdene.map((n) => `„${n}“`))}.`)
  for (const n of r.nejasne) {
    const nazvy = n.ids.flatMap((id) => dl(id)?.nazov ?? [])
    casti.push(`Pri „${n.cast}“ neviem, ${material ? 'ktorý materiál' : 'ktorú prácu'} myslíte: ${nazvy.slice(0, -1).join(', ')} alebo ${nazvy.at(-1)} – napíšte celý názov.`)
  }
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}

/**
 * Otázka čipmi, keď príkaz v Skladaní dynamického konfigurátora sedí na prácu aj na konfigurátor („pridaj dlažbu“ =
 * práca Dlažba aj konfigurátor Batérie / sanita / obklad / dlažba …): dva čipy, každý príkaz zopakuje so slovom, ktoré
 * povie, čo používateľ myslí („pridaj prácu dlažbu“, „zapni konfigurátor dlažbu“). Nič sa nehádá a nič nemení. Kolo
 * k18: pri odobratí („odober dlažbu“) čipy „odober prácu dlažbu“ / „vypni konfigurátor dlažbu“.
 */
export function volbyPraceCiKonfiguratora(
  r: { zvysok: string; dlazdice: readonly string[]; konfiguratory: readonly string[]; odobrat?: true },
  dlazdice: readonly DlazdicaVety[],
  moduly: readonly { kod: string; nazov: string }[],
): { text: string; volby: { kluc: string; nazov: string; popis?: string; prikaz: string }[] } {
  const prace = r.dlazdice.flatMap((id) => dlazdice.find((d) => d.id === id) ?? [])
  const konfiguratory = r.konfiguratory.flatMap((kod) => moduly.find((m) => m.kod === kod) ?? [])
  const praca = prace.length === 1 ? prace[0] : undefined
  const konfigurator = konfiguratory.length === 1 ? konfiguratory[0] : undefined
  return {
    text: `Myslíte pri „${r.zvysok}“ prácu v tomto konfigurátore, alebo konfigurátor?`,
    volby: [
      { kluc: 'praca', nazov: praca ? `Práca: ${praca.nazov}` : 'Práca v tomto konfigurátore', ...(praca ? { popis: praca.krok } : {}), prikaz: `${r.odobrat ? 'odober' : 'pridaj'} prácu ${r.zvysok}` },
      { kluc: 'konfigurator', nazov: konfigurator ? `Konfigurátor: ${konfigurator.nazov}` : 'Konfigurátor', prikaz: `${r.odobrat ? 'vypni' : 'zapni'} konfigurátor ${r.zvysok}` },
    ],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti („obývačka 4x5, kúpeľňa 2x2,5“)
// ---------------------------------------------------------------------------------------------------------------

const rozmer = (x: string) => fcislo(x, 0, 3)

/**
 * Operácie `miestnost.pridaj` pre miestnosti z príkazu: kód `m1`, `m2` … (prvý voľný, bez kódov vo voľbách
 * konfigurátorov `pouzite` – `kodyVoVolbach`), názov bez duplicity („Spálňa 2“), dvere, okná a značky zo šablóny
 * miestností s rovnakým názvom (Správa → Jednotky a miestnosti), inak jedny dvere, žiadne okno a bez značiek (ako
 * „Vlastný názov“ v editore). Zosúladenie konfigurátorov s voľbami robí volajúci (`operacieKonfiguratora`).
 */
export function pridanieMiestnosti(
  miestnosti: readonly MiestnostPrikazu[],
  existujuce: readonly Pick<Miestnost, 'kod' | 'nazov'>[],
  sablony: readonly SablonaMiestnosti[],
  pouzite: ReadonlySet<string> = new Set(),
): Operacia[] {
  const doteraz: Pick<Miestnost, 'kod' | 'nazov'>[] = [...existujuce]
  const out: Operacia[] = []
  for (const m of miestnosti) {
    const s = sablony.find((x) => norm(x.nazov.trim()) === norm(m.nazov.trim()))
    const kod = dalsiKodMiestnosti(doteraz, pouzite)
    const nazov = nazovNovejMiestnosti(m.nazov, doteraz)
    doteraz.push({ kod, nazov })
    out.push({
      typ: 'miestnost.pridaj',
      miestnost: { kod, nazov, dlzka: m.dlzka, sirka: m.sirka, vyska: m.vyska, dvere: s?.dvere ?? 1, okna: s?.okna ?? 0, znacky: s ? [...s.znacky] : [] },
    })
  }
  return out
}

/** Vety výsledku miestností: „Pridané miestnosti: Obývačka 4 × 5 m a Kúpeľňa 2 × 2,5 m.“ (+ výška). */
export function vetyMiestnosti(operacie: readonly Operacia[]): VetyVysledku {
  const pridane = operacie.flatMap((op) => (op.typ === 'miestnost.pridaj' ? [op.miestnost] : []))
  const popis = (m: (typeof pridane)[number]) =>
    `${m.nazov} (${rozmer(m.dlzka ?? '0')}${NB}×${NB}${rozmer(m.sirka ?? '0')}${NB}m${m.vyska ? `, výška ${rozmer(m.vyska)}${NB}m` : ''})`
  const hlavna = `${pridane.length === 1 ? 'Pridaná miestnosť' : 'Pridané miestnosti'}: ${zoznam(pridane.map(popis))}.`
  return { hlavna, dalsie: ['Plochy sa prepočítali vo Výmerach aj v konfigurátoroch.'], preskocene: [] }
}

// ---------------------------------------------------------------------------------------------------------------
// Zhrnutie zmien (bez AI)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Zhrnutie zmien medzi dvoma verziami bez AI – text pre klienta (bez zisku): súčty, zmenené konfigurátory, pridané
 * a odobraté položky, zmenené výmery. Čísla sú z porovnania enginu (`pohladPorovnania`).
 */
export function textZhrnutiaZmien(p: PohladPorovnania, verzie: { stara: string; nova: string }): string {
  if (p.bezZmien) return `${verzie.nova} sa od verzie ${verzie.stara} nelíši.`
  const riadky: string[] = [`Zmeny oproti verzii ${verzie.stara}:`]
  for (const s of p.sucty) if (s.zmenene && s.popis !== 'Zisk' && s.popis !== 'DPH') riadky.push(`- ${s.popis}: ${s.rozdiel}`)
  for (const m of p.moduly) riadky.push(`- ${m.nazov}: ${m.rozdiel}${m.polozky ? ` (položky ${m.polozky})` : ''}`)
  if (p.pridane.length > 0) riadky.push(`- Pridané: ${zoznam(p.pridane.slice(0, 8).map((x) => x.predmet))}${p.pridane.length > 8 ? ` a ďalšie (${p.pridane.length - 8})` : ''}`)
  if (p.odobrate.length > 0) riadky.push(`- Odobraté: ${zoznam(p.odobrate.slice(0, 8).map((x) => x.predmet))}${p.odobrate.length > 8 ? ` a ďalšie (${p.odobrate.length - 8})` : ''}`)
  if (p.vymery.length > 0) riadky.push(`- Zmenené výmery: ${zoznam(p.vymery.map((v) => v.nazov))}`)
  return riadky.join('\n')
}

// ---------------------------------------------------------------------------------------------------------------
// Neznámy príkaz
// ---------------------------------------------------------------------------------------------------------------

/** Pokojná veta, keď agent príkazu nerozumie (bez AI alebo AI nič nenavrhla). */
export const NEVIEM = 'Toto zatiaľ neviem.'
