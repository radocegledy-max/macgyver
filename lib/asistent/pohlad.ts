/**
 * Panel „Asistent a kontrola“ (Main:743–832, rozbor §3.3.8) – čisté mapovanie stavu modulu, návrhov v obchode
 * a výsledkov AI vrstvy na to, čo panel a tlačidlo ukazujú. Komponenty nič nepočítajú: sumy a rozdiely sú
 * z enginu (výsledok modulu, `rozdielDavky` v obchode), tu sa iba vyberajú a formátujú.
 *
 * - Zoznam upozornení (R30) je všeobecný: všetky upozornenia enginu po položkách (bez ceny, bez množstva, mimo súčtu,
 *   prirážka pod minimom, chybná väzba) + ceny mimo rozsahu katalógu a histórie, potom upozornenia modulu
 *   (prirážka modulu pod minimom, súčet splátok). Položka je v zozname raz („bez ceny, bez množstva · sekcia“).
 * - Počet na tlačidle = riadky panela, ktoré žiadajú pozornosť (pravidlo pri `pocetNaTlacidle`, to isté počíta server
 *   v `kontrolaModulu`). Pri vzore: 4 bez ceny + chýbajúca hydroizolácia = 5 ako v dizajne.
 */
import type { Cislo, KodUpozornenia, Modul, Upozornenie, VysledokModulu } from '@/lib/kalkulacia'
import { eur, fpr, mjL, NB, pct, pct2, plural } from '@/lib/kalkulacia'
import { jePokojnaChyba } from '@/lib/ai/stream-klient'
import type { CenaMimoRozsahu, KontrolaSuvislosti, RiadokZhrnutia, UdalostPrikazu, VysledokPrikazu } from '@/lib/ai/typy'
import type { KlucEntity, Operacia, RozdielDavky } from '@/lib/operacie'
import { klucPolozky } from '@/lib/operacie'

/** Návrh v obchode (podmnožina `Navrh` z lib/store – bez závislosti na obchode). */
export type NavrhVObchode = {
  id: string
  nazov: string
  entity: readonly KlucEntity[]
  operacie: readonly Operacia[]
  rozdiel: RozdielDavky | null
  chyba: string | null
}

// ---------------------------------------------------------------------------------------------------------------
// Upozornenia
// ---------------------------------------------------------------------------------------------------------------

export type CielUpozornenia = { druh: 'polozka'; id: string } | { druh: 'prirazka' } | { druh: 'splatky' }

export type PolozkaUpozornenia = {
  kluc: string
  /** názov položky (alebo „Prirážka modulu“, „Platobné podmienky“) */
  nazov: string
  /** „bez ceny · Práce murárske“ (Main:1838) */
  popis: string
  ciel: CielUpozornenia
}

/** Krátky popis upozornenia položky do riadku zoznamu. */
export const POPIS_UPOZORNENIA: Record<KodUpozornenia, string> = {
  bezCeny: 'bez ceny',
  bezMnozstva: 'bez množstva',
  mimoSuctu: 'mimo súčtu',
  prirazkaPolozkyPodMinimom: 'prirážka pod minimom',
  prirazkaModuluPodMinimom: 'prirážka modulu pod minimom',
  sucetSplatok: 'súčet splátok',
  vazbaNeexistuje: 'chybná väzba na výmeru',
  chybaVymery: 'chyba výmery',
  cenaPriklad: 'cena „príklad“',
}

const POPIS_ROZSAHU = { nizka: 'nákup pod obvyklým rozsahom', vysoka: 'nákup nad obvyklým rozsahom' } as const

/** Názov položky na obrazovke (nová položka bez názvu ako v mriežke). */
export const nazovPolozky = (predmet: string) => predmet || 'Nová položka'

/**
 * Zoznam upozornení modulu v poradí položiek modulu, potom upozornenia modulu. `cenyMimoRozsahu` sú z automatickej
 * kontroly na serveri (`kontrolaModulu`) – položka, ktorá medzitým zmizla, sa vynechá.
 */
export function zoznamUpozorneni(
  modul: Modul,
  vysledok: VysledokModulu,
  cenyMimoRozsahu: readonly CenaMimoRozsahu[] = [],
): PolozkaUpozornenia[] {
  const podlaPolozky = new Map<string, string[]>()
  const pridaj = (id: string, popis: string) => {
    const zoznam = podlaPolozky.get(id) ?? []
    if (!zoznam.includes(popis)) zoznam.push(popis)
    podlaPolozky.set(id, zoznam)
  }
  const modulove: Upozornenie[] = []
  for (const u of vysledok.upozornenia) {
    if (u.polozkaId) pridaj(u.polozkaId, POPIS_UPOZORNENIA[u.kod])
    else modulove.push(u)
  }
  for (const c of cenyMimoRozsahu) pridaj(c.polozkaId, POPIS_ROZSAHU[c.smer])

  const polozky = new Map(modul.polozky.map((p) => [p.id, p]))
  const sekcie = new Map(modul.sekcie.map((s) => [s.id, s.nazov]))
  const out: PolozkaUpozornenia[] = []
  for (const id of vysledok.poradiePoloziek) {
    const popisy = podlaPolozky.get(id)
    const p = polozky.get(id)
    if (!popisy || !p) continue
    const sekcia = sekcie.get(p.sekciaId)
    out.push({ kluc: `polozka:${id}`, nazov: nazovPolozky(p.predmet), popis: `${popisy.join(', ')}${sekcia ? ` · ${sekcia}` : ''}`, ciel: { druh: 'polozka', id } })
  }
  for (const u of modulove) {
    if (u.kod === 'sucetSplatok') out.push({ kluc: 'modul:splatky', nazov: 'Platobné podmienky', popis: u.sprava, ciel: { druh: 'splatky' } })
    else out.push({ kluc: `modul:${u.kod}`, nazov: 'Prirážka modulu', popis: u.sprava, ciel: { druh: 'prirazka' } })
  }
  return out
}

/** Nadpis zoznamu (Main:1864). */
export const nadpisUpozorneni = (pocet: number) => `Upozornenia (${pocet})`

/**
 * Počet na tlačidle „Asistent a kontrola“ – **jedno pravidlo** pre tlačidlo aj server (`kontrolaModulu` v
 * lib/ai/poradca.ts volá túto funkciu s `navrhy: []`): počet riadkov panela, ktoré žiadajú pozornosť, teda
 *
 * 1. položky zoznamu Upozornenia – každá položka **raz**, aj keď má viac dôvodov (bez ceny a zároveň bez množstva,
 *    mimo súčtu, nákup mimo rozsahu katalógu a histórie), a upozornenia modulu (prirážka modulu pod minimom, súčet
 *    splátok); nie počet upozornení enginu (Klimatizácie: 36 položiek, nie 42 upozornení);
 * 2. súvislosti „!“ (stav `chyba`: súvisiaca položka chýba, je iba mimo súčtu alebo vo vypnutom konfigurátore) – aj
 *    keď patrí do iného konfigurátora a panel ukáže iba poznámku bez „Pridať položku“; súvislosť ✓ so súvisiacou
 *    položkou bez množstva (`upozornenie`) nie – tá položka je v zozname upozornení svojho modulu;
 * 3. čakajúce platné návrhy v obchode, ktoré sa netýkajú položky so zoznamu (výsledok príkazu, AI doplnenie). Návrh
 *    ceny položky bez ceny sa nepočíta druhýkrát; zamietnutý návrh z obchodu zmizne a položka bez ceny ostane v bode 1.
 *    Server čakajúce návrhy prehliadača nevidí – jeho `pocet` je 1 + 2.
 */
export function pocetNaTlacidle(o: {
  upozornenia: readonly PolozkaUpozornenia[]
  suvislosti: readonly Pick<KontrolaSuvislosti, 'stav'>[]
  navrhy: readonly Pick<NavrhVObchode, 'entity' | 'chyba'>[]
}): number {
  const sUpozornenim = new Set(o.upozornenia.flatMap((u) => (u.ciel.druh === 'polozka' ? [klucPolozky(u.ciel.id)] : [])))
  const navrhy = o.navrhy.filter((n) => n.chyba === null && !n.entity.some((k) => sUpozornenim.has(k))).length
  return o.upozornenia.length + o.suvislosti.filter((s) => s.stav === 'chyba').length + navrhy
}

/** `aria-label` odznaku počtu (Main:1859): „5 upozornení“. */
export const textPoctu = (n: number) => plural(n, 'upozornenie', 'upozornenia', 'upozornení')

/**
 * Položky (id), ktorých upozornenia sú iba z `kody` – žiadne iné upozornenie enginu ani nákup mimo rozsahu (kolo k19 B7):
 * `bezCeny` + `bezMnozstva` = to, čo ukazuje spodná lišta („6 bez ceny“), `bezCeny` = čo ukazuje aj návrh ceny.
 */
export function polozkyIbaSKodmi(
  vysledok: Pick<VysledokModulu, 'upozornenia'>,
  kody: ReadonlySet<KodUpozornenia>,
  cenyMimoRozsahu: readonly Pick<CenaMimoRozsahu, 'polozkaId'>[] = [],
): Set<string> {
  const ine = new Set(cenyMimoRozsahu.map((c) => c.polozkaId))
  const sKodom = new Set<string>()
  for (const u of vysledok.upozornenia) {
    if (!u.polozkaId) continue
    if (kody.has(u.kod)) sKodom.add(u.polozkaId)
    else ine.add(u.polozkaId)
  }
  return new Set([...sKodom].filter((id) => !ine.has(id)))
}

/** Upozornenia, ktoré ukazuje spodná lišta konfigurátora („bez ceny“, „bez množstva“) – kolo k19 B7. */
export const KODY_LISTY: ReadonlySet<KodUpozornenia> = new Set<KodUpozornenia>(['bezCeny', 'bezMnozstva'])

/**
 * Počet na tlačidle Agent (kolo k19 B7 – rozhodnutie koordinátora): ako `pocetNaTlacidle`, ale bez položiek, ktorých
 * upozornenia ukazuje už spodná lišta (`ibaZListy` – iba bez ceny / bez množstva) a bez návrhov cien pre ne – v starej
 * zákazke by číslo opakovalo lištu („Agent 46“ = 46 bez ceny). Server (`kontrolaModulu`) a Kontrola pred odoslaním
 * počítajú ďalej `pocetNaTlacidle`.
 */
export function pocetNaTlacidleAgenta(o: Parameters<typeof pocetNaTlacidle>[0] & { ibaZListy: ReadonlySet<string> }): number {
  const zListy = new Set([...o.ibaZListy].map(klucPolozky))
  return pocetNaTlacidle({
    upozornenia: o.upozornenia.filter((u) => !(u.ciel.druh === 'polozka' && o.ibaZListy.has(u.ciel.id))),
    suvislosti: o.suvislosti,
    navrhy: o.navrhy.filter((n) => !n.entity.some((k) => zListy.has(k))),
  })
}

/**
 * Upozornenia v paneli bez tých, ktoré už ukazuje návrh ceny (kolo k19 B7): položka iba „bez ceny“ s návrhom ceny
 * (riadok „Návrhy cien“ s Prijať a Ukázať položku) sa medzi upozorneniami neopakuje; položka bez navrhnutej ceny ostáva
 * (návrhy ju ukážu iba v súhrnnom riadku).
 */
export function upozorneniaBezNavrhov(
  upozornenia: readonly PolozkaUpozornenia[],
  navrhyCien: readonly Pick<RiadokNavrhuCeny, 'polozkaId' | 'stav'>[],
  ibaBezCeny: ReadonlySet<string>,
): PolozkaUpozornenia[] {
  const sNavrhom = new Set(navrhyCien.flatMap((r) => (r.stav === 'navrh' && ibaBezCeny.has(r.polozkaId) ? [r.polozkaId] : [])))
  return upozornenia.filter((u) => !(u.ciel.druh === 'polozka' && sNavrhom.has(u.ciel.id)))
}

// ---------------------------------------------------------------------------------------------------------------
// Návrhy cien
// ---------------------------------------------------------------------------------------------------------------

export type PolozkaBezCeny = { id: string; predmet: string; mj: string; sekcia: string }

/**
 * Položky modulu, pre ktoré sa hľadá cena (ako na serveri: bez nákupu, nie v režime cenník − rabat), v poradí modulu.
 * Generovaný riadok dynamického konfigurátora sem nepatrí – jeho cenu určuje voľba (pole Cena v konfigurátore),
 * návrh ceny by strážca odmietol (docs/KONFIGURATOR-DYNAMICKY.md §5.4).
 */
export function polozkyNaNavrhCien(modul: Modul, vysledok: VysledokModulu): PolozkaBezCeny[] {
  const polozky = new Map(modul.polozky.map((p) => [p.id, p]))
  const sekcie = new Map(modul.sekcie.map((s) => [s.id, s.nazov]))
  return vysledok.poradiePoloziek.flatMap((id) => {
    const p = polozky.get(id)
    if (!p || p.nakupMj !== null || p.rezim === 'list' || p.konfigKluc !== null) return []
    return [{ id, predmet: p.predmet, mj: p.mj, sekcia: sekcie.get(p.sekciaId) ?? '' }]
  })
}

/** Návrh, ktorý sa týka iba jednej položky (duchový riadok); návrh pre viac položiek patrí panelu asistenta. */
export function navrhPolozky<N extends Pick<NavrhVObchode, 'entity'>>(navrhy: readonly N[], id: string): N | undefined {
  const kluc = klucPolozky(id)
  return navrhy.find((n) => n.entity.length === 1 && n.entity[0] === kluc)
}

/** Návrh ceny položky: návrh jednej položky, ktorý jej dopĺňa nákup / MJ. */
export function navrhCenyPolozky<N extends Pick<NavrhVObchode, 'entity' | 'operacie'>>(navrhy: readonly N[], id: string): N | undefined {
  const n = navrhPolozky(navrhy, id)
  return n?.operacie.some((op) => op.typ === 'polozka.uprav' && op.id === id && op.zmeny.nakupMj != null) ? n : undefined
}

/** Navrhnutý nákup / MJ: z rozdielu enginu, kým ho niet (návrh už neplatí), z operácie. */
function navrhnutyNakup(n: Pick<NavrhVObchode, 'rozdiel' | 'operacie'>, id: string): Cislo | null {
  const zmena = n.rozdiel?.polozky.find((z) => z.id === id)
  if (zmena?.po?.nakupMj) return zmena.po.nakupMj
  for (const op of n.operacie) if (op.typ === 'polozka.uprav' && op.id === id && op.zmeny.nakupMj != null) return op.zmeny.nakupMj
  return null
}

export type StavNavrhuCeny = 'navrh' | 'bezZdroja' | 'hlada' | 'bezPrava'

export type RiadokNavrhuCeny = {
  polozkaId: string
  nazov: string
  stav: StavNavrhuCeny
  navrhId: string | null
  /** „35,00 €/ks“ (nákup / MJ), bez návrhu „— €/ks“ */
  cena: string
  /** „priemer zo 6 zákaziek za 12 mesiacov“ */
  preco: string
  /** návrh sa dá prijať (má hodnotu a dá sa aplikovať) */
  prijatelny: boolean
}

/** Bez zdroja AI cenu nenavrhne a položka ostane „bez ceny“ (PROMPT bod 6) – vecne, prečo návrh nie je. */
export const TEXT_BEZ_ZDROJA = 'cena sa nenavrhla – v katalógu ani v histórii zákaziek nie je podklad'
export const TEXT_HLADA = 'hľadá sa zdroj ceny…'
/** Len na čítanie / uzamknutá verzia: nové návrhy sa nehľadajú, ukážu sa iba čakajúce. */
export const TEXT_BEZ_PRAVA = 'bez návrhu ceny'

const TEXT_BEZ_NAVRHU: Record<Exclude<StavNavrhuCeny, 'navrh'>, string> = {
  bezZdroja: TEXT_BEZ_ZDROJA,
  hlada: TEXT_HLADA,
  bezPrava: TEXT_BEZ_PRAVA,
}

/** „35,00 €/ks“; bez MJ iba „35,00 €“. */
export function cenaZaMj(nakupMj: Cislo | null, mj: string): string {
  const jednotka = mj ? `€/${mjL(mj)}` : '€'
  return `${nakupMj === null ? '—' : fpr(nakupMj)}${NB}${jednotka}`
}

/**
 * Riadky „Návrhy cien pre položky bez ceny“ (Main:1831–1834): pre každú položku bez ceny (okrem zamietnutých) návrh
 * z obchodu s cenou a zdrojom, inak stav hľadania (`stavBezNavrhu`): „cena sa nenavrhla …“, „hľadá sa zdroj ceny…“
 * alebo „bez návrhu ceny“. `zdroje` = id návrhu → popis zdroja (z AI vrstvy); bez neho sa ukáže názov návrhu.
 */
export function zoznamNavrhovCien(o: {
  polozky: readonly PolozkaBezCeny[]
  navrhy: readonly NavrhVObchode[]
  zdroje: ReadonlyMap<string, string>
  zamietnute: ReadonlySet<string>
  stavBezNavrhu: (polozkaId: string) => Exclude<StavNavrhuCeny, 'navrh'>
}): RiadokNavrhuCeny[] {
  const out: RiadokNavrhuCeny[] = []
  for (const p of o.polozky) {
    if (o.zamietnute.has(p.id)) continue
    const n = navrhCenyPolozky(o.navrhy, p.id)
    if (n) {
      out.push({
        polozkaId: p.id,
        nazov: nazovPolozky(p.predmet),
        stav: 'navrh',
        navrhId: n.id,
        cena: cenaZaMj(navrhnutyNakup(n, p.id), p.mj),
        preco: o.zdroje.get(n.id) ?? n.nazov,
        prijatelny: n.chyba === null,
      })
      continue
    }
    const stav = o.stavBezNavrhu(p.id)
    out.push({ polozkaId: p.id, nazov: nazovPolozky(p.predmet), stav, navrhId: null, cena: cenaZaMj(null, p.mj), preco: TEXT_BEZ_NAVRHU[stav], prijatelny: false })
  }
  return out
}

/** Nadpis sekcie návrhov cien (Main:1863). */
export const nadpisNavrhovCien = (pocet: number) => `Návrhy cien pre položky bez ceny (${pocet})`

/**
 * Riadky návrhov cien bez navrhnutej ceny zlúčené do tichých viet (kolo k19 B7): „3 položky bez podkladu na cenu“,
 * „2 položky – hľadá sa zdroj ceny…“, „4 položky bez návrhu ceny“ – namiesto riadkov „— €/ks“ so sivým Prijať.
 */
export function suhrnBezNavrhu(riadky: readonly Pick<RiadokNavrhuCeny, 'stav'>[]): { stav: Exclude<StavNavrhuCeny, 'navrh'>; text: string }[] {
  const texty: Record<Exclude<StavNavrhuCeny, 'navrh'>, (n: number) => string> = {
    bezZdroja: (n) => `${plural(n, 'položka', 'položky', 'položiek')} bez podkladu na cenu`,
    hlada: (n) => `${plural(n, 'položka', 'položky', 'položiek')} – ${TEXT_HLADA}`,
    bezPrava: (n) => `${plural(n, 'položka', 'položky', 'položiek')} ${TEXT_BEZ_PRAVA}`,
  }
  return (['bezZdroja', 'hlada', 'bezPrava'] as const).flatMap((stav) => {
    const n = riadky.filter((r) => r.stav === stav).length
    return n > 0 ? [{ stav, text: texty[stav](n) }] : []
  })
}

/**
 * Čo treba ešte overiť: položky bez ceny, ktoré nemajú návrh v obchode a nie sú zamietnuté, a)
 * `deterministicky` – ešte neprešli hľadaním v katalógu a histórii, b) `ai` – prešli ním bez výsledku a AI ich ešte
 * neskúšala.
 */
export function naOverenie(o: {
  polozky: readonly PolozkaBezCeny[]
  navrhy: readonly NavrhVObchode[]
  overene: ReadonlySet<string>
  skusaneAi: ReadonlySet<string>
  zamietnute: ReadonlySet<string>
}): { deterministicky: string[]; ai: string[] } {
  const bez = o.polozky.filter((p) => !o.zamietnute.has(p.id) && !navrhCenyPolozky(o.navrhy, p.id)).map((p) => p.id)
  return {
    deterministicky: bez.filter((id) => !o.overene.has(id)),
    ai: bez.filter((id) => o.overene.has(id) && !o.skusaneAi.has(id)),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Kontrola súvislostí
// ---------------------------------------------------------------------------------------------------------------

export type RiadokSuvislosti = {
  pravidlo: string
  text: string
  poznamka: string | null
  ok: boolean
  /** „Pridať položku“ – iba keď pravidlo vie navrhnúť chýbajúcu položku */
  pridat: boolean
  /**
   * dynamický konfigurátor (kolo k12): práca, ktorej zapnutie chýbajúcu vec naozaj pridá – riadok ponúkne „Pridať
   * prácu“ namiesto „Pridať položku“ a povie, ktorá práca to bude; null = „Pridať položku“ ako doteraz
   */
  praca: { dlazdica: string; nazov: string; krok: string } | null
}

/** Veta pod riadkom s „Pridať prácu“: ktorá práca a v ktorom kroku („Práca: Silikónovanie (Obklady)“). */
export function textPraceSuvislosti(praca: { nazov: string; krok: string }): string {
  return `Práca: ${praca.nazov} (${praca.krok})`
}

/** ✓ = splnené (aj keď súvisiaca položka zatiaľ nemá množstvo – to hlási zoznam upozornení), ! = chýba (Main:1837). */
export function riadkySuvislosti(
  kontroly: readonly (Pick<KontrolaSuvislosti, 'pravidlo' | 'stav' | 'text' | 'poznamka'> & { pridat: boolean; praca?: RiadokSuvislosti['praca'] })[],
): RiadokSuvislosti[] {
  return kontroly.map((k) => {
    const pridat = k.stav === 'chyba' && k.pridat
    return { pravidlo: k.pravidlo, text: k.text, poznamka: k.poznamka, ok: k.stav !== 'chyba', pridat, praca: pridat && k.praca ? { dlazdica: k.praca.dlazdica, nazov: k.praca.nazov, krok: k.praca.krok } : null }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Príkaz
// ---------------------------------------------------------------------------------------------------------------

export type TonSpravy = 'tichy' | 'upozornenie' | 'chyba'

export type StavPrikazu =
  | { druh: 'nic' }
  /** AI premýšľa: stav („Hľadám v katalógu…“) a priebežný text modelu */
  | { druh: 'bezi'; stav: string; text: string }
  | { druh: 'navrh'; navrhId: string; nazov: string; riadky: RiadokZhrnutia[]; odovodnenie: string; ai: boolean }
  /** nerozpoznaný príkaz, odpoveď bez návrhu, odmietnutý cieľ, AI nedostupná, chyba siete */
  | { druh: 'sprava'; ton: TonSpravy; text: string }

export const STAV_SPUSTENIA = 'Spracúvam príkaz…'

export type AkciaPrikazu =
  | { typ: 'spusti' }
  | { typ: 'udalost'; udalost: UdalostPrikazu }
  /** výsledok servera; `chybaObchodu` = návrh sa nedal pridať do obchodu (už neplatí) */
  | { typ: 'vysledok'; vysledok: VysledokPrikazu; chybaObchodu?: string | null }
  | { typ: 'chyba'; sprava: string }
  | { typ: 'zrus' }

/** Stavy príkazového riadka (dizajn: návrh príkazu čaká, nerozpoznaný príkaz; R28: premýšľa, nedostupná, chyba). */
export function prikazReducer(stav: StavPrikazu, akcia: AkciaPrikazu): StavPrikazu {
  switch (akcia.typ) {
    case 'spusti':
      return { druh: 'bezi', stav: STAV_SPUSTENIA, text: '' }
    case 'zrus':
      return { druh: 'nic' }
    case 'chyba':
      return { druh: 'sprava', ton: 'chyba', text: akcia.sprava }
    case 'udalost': {
      if (stav.druh !== 'bezi') return stav
      const u = akcia.udalost
      if (u.typ === 'stav') return { ...stav, stav: u.text }
      if (u.typ === 'nastroj') return { ...stav, stav: u.popis }
      if (u.typ === 'text') return { ...stav, text: stav.text + u.text }
      // bez práva, neprihlásený, uzamknutá verzia: pokojne (warn-soft), nie ako porucha
      if (u.typ === 'chyba') return { druh: 'sprava', ton: jePokojnaChyba(u) ? 'upozornenie' : 'chyba', text: u.sprava }
      return prikazReducer(stav, { typ: 'vysledok', vysledok: u.vysledok })
    }
    case 'vysledok': {
      const v = akcia.vysledok
      if (v.stav === 'navrh') {
        if (akcia.chybaObchodu) return { druh: 'sprava', ton: 'upozornenie', text: akcia.chybaObchodu }
        return { druh: 'navrh', navrhId: v.navrh.id, nazov: v.navrh.nazov, riadky: v.riadky, odovodnenie: v.odovodnenie, ai: v.ai }
      }
      if (v.stav === 'nerozpoznany') return { druh: 'sprava', ton: 'tichy', text: v.sprava }
      if (v.stav === 'odpoved') return { druh: 'sprava', ton: 'tichy', text: v.text }
      if (v.stav === 'chyba') return { druh: 'sprava', ton: 'upozornenie', text: v.sprava }
      return { druh: 'sprava', ton: 'upozornenie', text: v.sprava }
    }
  }
}

export type RiadokVysledku = { popis: string; pred: string; po: string }
/** Zmena položky alebo sekcie v návrhu: „pridať · Hydroizolácia sprchového kúta · Práce obkladačské“. */
export type ZmenaVysledku = { popis: string; text: string }

function hodnota(x: Cislo | null, format: RiadokZhrnutia['format'], nova: boolean): string {
  if (x === null) return '—'
  if (format === 'eur') return eur(x)
  if (format === 'percento') return nova ? pct2(x) : pct(x)
  return x
}

/**
 * Riadky výsledku príkazu „prirážka 20,0 % → 21,44 %“, „predaj 8 893,58 € → 9 000,00 €“ (Main:771–772). Hodnoty sú
 * z rozdielu v obchode (voči aktuálnemu stavu); kým ho niet, zo servera. Pridá „rozdiel“ predaja modulu v € (keď návrh
 * prepočítal aj iný konfigurátor – materiál 02 pri prácach v 01 – rozdiel predaja zákazky) a riadky
 * operácií, ktoré menia položky (pridať / odobrať / zmeniť). S `generovana` sa riadky volieb dynamického konfigurátora
 * (pridané, zmenené aj odobraté generované riadky a sekcie iba pre ne) vynechajú – návrh ich povie ako práce
 * (`praceNavrhu`, kolo k11).
 */
export function vysledokPrikazu(o: {
  riadky: readonly RiadokZhrnutia[]
  kod: string
  navrh: Pick<NavrhVObchode, 'rozdiel' | 'operacie'> | null
  /** názov sekcie podľa id (aj sekcie, ktorú návrh pridáva) */
  nazovSekcie: (id: string) => string | undefined
  /** predmet existujúcej položky podľa id */
  predmet: (id: string) => string | undefined
  /** existujúca položka je generovaný riadok dynamického konfigurátora (vynechá sa) */
  generovana?: (id: string) => boolean
}): { riadky: RiadokVysledku[]; rozdiel: string | null; zmeny: ZmenaVysledku[] } {
  const m = o.navrh?.rozdiel?.moduly.find((x) => x.kod === o.kod)
  // iné konfigurátory, ktoré návrh prepočítal (materiál 02 pri návrhu prác v 01, kolo k13) – riadok „predaj <názov>“
  const ine = o.navrh?.rozdiel?.moduly.filter((x) => x.kod !== o.kod && x.pred.predaj !== x.po.predaj) ?? []
  const ziva = (r: RiadokZhrnutia): [Cislo | null, Cislo | null] => {
    if (!m) return [r.pred, r.po]
    if (r.popis === 'prirážka') return [m.prirazkaModulu.pred, m.prirazkaModulu.po]
    if (r.popis === 'predaj') return [m.pred.predaj, m.po.predaj]
    if (r.popis === 'zisk') return [m.pred.zisk, m.po.zisk]
    if (r.popis === 'bez ceny') return [String(m.bezCeny.pred), String(m.bezCeny.po)]
    const iny = ine.find((x) => r.popis === `predaj ${x.nazov}`)
    if (iny) return [iny.pred.predaj, iny.po.predaj]
    return [r.pred, r.po]
  }
  const riadky = o.riadky.map((r) => {
    const [pred, po] = ziva(r)
    return { popis: r.popis, pred: hodnota(pred, r.format, false), po: hodnota(po, r.format, true) }
  })
  // rozdiel predaja modulu; keď návrh prepočítal aj iný konfigurátor, rozdiel celej zákazky (engine)
  const zmena = m ? (ine.length > 0 && o.navrh?.rozdiel ? o.navrh.rozdiel.zakazka.rozdiel.predaj : m.rozdiel.predaj) : null
  const rozdiel = zmena !== null ? `${zmena.startsWith('-') ? '' : '+'}${eur(zmena)}` : null

  const noveSekcie = new Map<string, string>()
  const zmeny: ZmenaVysledku[] = []
  const vsetky = o.navrh?.operacie ?? []
  const generovana = o.generovana
  // sekcie, do ktorých návrh pridáva aj ručnú položku (sekcia iba pre generované riadky sa s nimi vynechá)
  const sRucnou = new Set(vsetky.flatMap((op) => (op.typ === 'polozka.pridaj' && op.polozka.konfigKluc === null ? [op.sekciaId] : [])))
  const operacie = generovana
    ? vsetky.filter((op) => {
        if (op.typ === 'polozka.pridaj') return op.polozka.konfigKluc === null
        if (op.typ === 'polozka.uprav' || op.typ === 'polozka.odstran') return !generovana(op.id)
        if (op.typ === 'sekcia.pridaj') return sRucnou.has(op.sekcia.id)
        return true
      })
    : vsetky
  for (const op of operacie) {
    if (op.typ === 'sekcia.pridaj') {
      noveSekcie.set(op.sekcia.id, op.sekcia.nazov)
      zmeny.push({ popis: 'nová sekcia', text: op.sekcia.nazov })
    } else if (op.typ === 'polozka.pridaj') {
      const sekcia = noveSekcie.get(op.sekciaId) ?? o.nazovSekcie(op.sekciaId)
      zmeny.push({ popis: 'pridať', text: `${nazovPolozky(op.polozka.predmet)}${sekcia ? ` · ${sekcia}` : ''}` })
    } else if (op.typ === 'polozka.odstran') {
      zmeny.push({ popis: 'odobrať', text: nazovPolozky(o.predmet(op.id) ?? '') })
    } else if (op.typ === 'polozka.uprav') {
      const z = o.navrh?.rozdiel?.polozky.find((x) => x.id === op.id)
      const nakup = z && z.pred?.nakupMj !== z.po?.nakupMj ? ` (nákup / MJ ${z.pred?.nakupMj ? fpr(z.pred.nakupMj) : '—'} → ${z.po?.nakupMj ? fpr(z.po.nakupMj) : '—'})` : ''
      zmeny.push({ popis: 'zmeniť', text: `${nazovPolozky(o.predmet(op.id) ?? '')}${nakup}` })
    }
  }
  return { riadky, rozdiel, zmeny }
}
