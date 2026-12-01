/**
 * Šablóna názvu riadku v editore Správy ako „tokeny“ (docs/KONFIGURATOR-DYNAMICKY.md §3.4 `Sablona`): text, voľba
 * parametra, miestnosti, rozmer a text s podmienkou. Prevod šablóna ↔ tokeny, popis tokenu názvami (nie id) a
 * náhľad názvu na ukážkovom výskyte (predvolené voľby; miestnosti šablóny, kam dlaždica ide – bez šablóny Kúpeľňa
 * a WC) cez `nazovZoSablony` enginu.
 */
import type { Miestnost } from '@/lib/kalkulacia'
import { hodnotyVyskytu, miestoKusu, nazovZoSablony, predvolenaHodnota, type MiestnostiNazvu } from '@/lib/kalkulacia/konfigurator'
import { najdiDlazdicu, vyberMiestnosti } from '@/lib/kalkulacia/konfigurator/volby'
import type { CastSablony, DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, PodmienkaVyskytu, Sablona, Sucast, TextyDefinicie, VolbaZaklad } from '@/lib/kalkulacia/konfigurator/typy'
import { textPodmienky, type MenoZnacky } from './texty'

export type Token =
  | { druh: 'text'; text: string }
  | { druh: 'parameter'; parameter: Id; tvar: 'nazov' | 'male'; predpona: string; vynechatNeutralnu: boolean }
  | { druh: 'miestnosti' }
  | { druh: 'rozmer' }
  | { druh: 'podmienka'; text: string; ak: PodmienkaVyskytu }
  /** názov materiálu (položka cenníka riadku skupiny materiálu) */
  | { druh: 'material' }

export function tokenZCasti(c: CastSablony): Token {
  if (typeof c === 'string') return { druh: 'text', text: c }
  if ('parameter' in c) return { druh: 'parameter', parameter: c.parameter, tvar: c.tvar, predpona: c.predpona, vynechatNeutralnu: c.vynechatNeutralnu }
  if ('miestnosti' in c) return { druh: 'miestnosti' }
  if ('rozmer' in c) return { druh: 'rozmer' }
  if ('material' in c) return { druh: 'material' }
  return { druh: 'podmienka', text: c.text, ak: c.ak }
}

export function castZTokenu(t: Token): CastSablony {
  switch (t.druh) {
    case 'text':
      return t.text
    case 'parameter':
      return { parameter: t.parameter, tvar: t.tvar, predpona: t.predpona, vynechatNeutralnu: t.vynechatNeutralnu }
    case 'miestnosti':
      return { miestnosti: true }
    case 'rozmer':
      return { rozmer: true }
    case 'podmienka':
      return { text: t.text, ak: t.ak }
    case 'material':
      return { material: true }
  }
}

export function tokenyZoSablony(s: Sablona): Token[] {
  return s.map(tokenZCasti)
}

/**
 * Šablóna z tokenov: prázdne texty vypadnú, susedné texty sa zlúčia; bez jedinej časti ostane `nahradny` text
 * (schéma chce aspoň jednu časť).
 */
export function sablonaZTokenov(t: readonly Token[], nahradny: string): Sablona {
  const out: CastSablony[] = []
  for (const x of t) {
    const c = castZTokenu(x)
    if (typeof c === 'string') {
      if (c === '') continue
      const posledna = out[out.length - 1]
      if (typeof posledna === 'string') {
        out[out.length - 1] = posledna + c
        continue
      }
    }
    out.push(c)
  }
  return out.length > 0 ? out : [nahradny]
}

/**
 * Popis tokenu na čipe: „Formát“, „Kladenie (malými)“, „miestnosti“, „rozmer“, „„, 1 stena“ keď …“; `meno` = značka
 * ľudsky (editor – `nazovZnacky`, kolo k21 C7).
 */
export function popisTokenu(t: Token, dl: Pick<Dlazdica, 'parametre'>, meno?: MenoZnacky): string {
  switch (t.druh) {
    case 'text':
      return `„${t.text}“`
    case 'parameter': {
      const p = dl.parametre.find((x) => x.id === t.parameter)
      return `${p?.nazov ?? 'parameter'}${t.tvar === 'male' ? ' (malými)' : ''}`
    }
    case 'miestnosti':
      return 'miestnosti'
    case 'rozmer':
      return 'rozmer'
    case 'podmienka':
      return `„${t.text}“ keď ${textPodmienky(dl, t.ak, meno)}`
    case 'material':
      return 'názov položky cenníka'
  }
}

/** Ukážkové miestnosti náhľadu názvu bez šablóny miestností (dve z celého bytu). */
export const UKAZKA_MIESTNOSTI = { nazvy: ['Kúpeľňa', 'WC'], pocetVsetkych: 7, vlastne: false } as const

/** Ukážkový kus veci náhľadu názvu bez šablóny (kusy po miestnostiach): jeden kus v Kúpeľni. */
export const UKAZKA_KUSU = { nazvy: ['Kúpeľňa'], pocty: [1], inde: 0, pocetVsetkych: 7, vlastne: false } as const

/** Miestnosti náhľadu (šablóna – `miestnostiNahladu`) a definícia (odvodené množstvo berie miestnosti svojho zdroja). */
export type UkazkaNazvu = { miestnosti: readonly Miestnost[]; def?: DefiniciaKonfiguratora }

/**
 * Miestnosti ukážky názvu riadku (kolo k21 C8): kam dlaždica podľa svojich pravidiel ide na miestnostiach šablóny –
 * predvolené miestnosti dlaždice (odvodené množstvo: dlaždice, z ktorej sa ráta), vec do miesta prvého kusu – tým
 * istým jadrom ako náhľad štartov. Nejde nikam = prvé dve miestnosti šablóny (vec prvá); bez šablóny Kúpeľňa a WC.
 */
export function ukazkaMiestnosti(dl: Dlazdica, u?: UkazkaNazvu): MiestnostiNazvu | null {
  const m = dl.mnozstvo
  const naMiestnosti = m.druh === 'miestnosti' || m.druh === 'odvodene'
  if (!naMiestnosti && m.druh !== 'kusyVMiestnostiach') return null
  const zoradene = [...(u?.miestnosti ?? [])].sort((a, b) => a.poradie - b.poradie)
  if (zoradene.length === 0) return naMiestnosti ? UKAZKA_MIESTNOSTI : UKAZKA_KUSU
  const nazov = (kod: string) => {
    const x = zoradene.find((y) => y.kod === kod)
    return x?.nazov || kod
  }
  if (m.druh === 'kusyVMiestnostiach') {
    const kod = miestoKusu(m.predvolene, zoradene) ?? (zoradene[0] as Miestnost).kod
    return { nazvy: [nazov(kod)], pocty: [1], inde: 0, pocetVsetkych: zoradene.length, vlastne: false }
  }
  const zdroj = m.druh === 'odvodene' && u?.def ? najdiDlazdicu(u.def, m.zDlazdice) : dl
  const kody = zdroj?.mnozstvo.druh === 'miestnosti' ? vyberMiestnosti(zdroj.mnozstvo.predvoleneMiestnosti, zoradene) : []
  return { nazvy: (kody.length > 0 ? kody : zoradene.slice(0, 2).map((x) => x.kod)).map(nazov), pocetVsetkych: zoradene.length, vlastne: false }
}

/**
 * Náhľad názvu riadku: predvolené voľby dlaždice (prípadne `hodnoty` navyše), miestnosti ukážky (`ukazkaMiestnosti` –
 * bez `ukazka` Kúpeľňa a WC) pri zdroji z miestností, rozmer 4,00 × 2,60 m pri zdroji rozmer; `material` = názov
 * materiálu riadku skupiny (položka cenníka).
 */
export function nahladNazvu(sablona: Sablona, dl: Dlazdica, texty: TextyDefinicie, hodnoty: Record<Id, HodnotaParametra> = {}, material?: string, ukazka?: UkazkaNazvu): string {
  const parametre: Record<Id, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = hodnoty[p.id] ?? predvolenaHodnota(p)
    if (h !== null) parametre[p.id] = h
  }
  return nazovZoSablony(sablona, {
    dlazdica: dl,
    hodnoty: hodnotyVyskytu({ vlastneVolby: {} }, dl, { parametre }),
    texty,
    miestnosti: ukazkaMiestnosti(dl, ukazka),
    rozmer: dl.mnozstvo.druh === 'rozmer' ? { dlzka: dl.mnozstvo.dlzka, vyska: '2.6' } : null,
    ...(material !== undefined ? { material } : {}),
  }).trim()
}

/**
 * Názov novej položky cenníka pre voľbu, ktorej cenu nesie súčasť (vec bez hlavného riadku – vlastný radiátor):
 * názov riadku súčasti s touto voľbou bez miestností („Radiátor Korado 22“); prázdny → „<súčasť> – <voľba>“.
 */
export function nazovPolozkySucasti(dl: Dlazdica, s: Pick<Sucast, 'nazov' | 'nazovRiadku'>, texty: TextyDefinicie, parameter: Id, volba: Pick<VolbaZaklad, 'id' | 'nazov'>): string {
  const bezMiestnosti: Dlazdica = { ...dl, mnozstvo: { druh: 'kusy', predvolene: '1' } }
  const sVolbou: Dlazdica = {
    ...bezMiestnosti,
    parametre: dl.parametre.map((p) => (p.id === parameter && p.typ === 'cena' && !p.volby.some((v) => v.id === volba.id) ? { ...p, volby: [...p.volby, { id: volba.id, nazov: volba.nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] } : p)),
  }
  return nahladNazvu(s.nazovRiadku, sVolbou, texty, { [parameter]: volba.id }) || `${s.nazov} – ${volba.nazov}`
}

/**
 * Názov novej položky cenníka pre voľbu: názov riadku dlaždice s touto voľbou bez miestností („Pokládka dlažby
 * 90 × 90 cm“) – asistent hľadá súvislosti podľa začiatku názvu; prázdny → „Dlažba 90 × 90“.
 */
export function nazovPolozkyVolby(dl: Dlazdica, texty: TextyDefinicie, parameter: Id, volba: Id): string {
  const bezMiestnosti: Dlazdica = { ...dl, mnozstvo: dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'odvodene' || dl.mnozstvo.druh === 'kusyVMiestnostiach' ? { druh: 'kusy', predvolene: '1' } : dl.mnozstvo }
  const p = dl.parametre.find((x) => x.id === parameter)
  const v = p && 'volby' in p ? (p.volby as { id: string; nazov: string }[]).find((x) => x.id === volba) : undefined
  // názov riadku z položky cenníka (`{ material: true }` – 05 Podlaha): položka voľby sa volá ako voľba („Korok“)
  const material = dl.nazovRiadku.some((c) => typeof c === 'object' && 'material' in c) ? v?.nazov : undefined
  const nazov = nahladNazvu(dl.nazovRiadku, bezMiestnosti, texty, { [parameter]: volba }, material)
  return nazov || `${dl.nazov} ${v?.nazov ?? ''}`.trim()
}

/**
 * Názov riadku súčasti tak, ako bude v ponuke (kolo k24 b-A2): šablóna „Názov riadku v rozpočte“ nad miestnosťami
 * ukážky; šablóna, ktorá bez voľby dá iba príponu („ – Kúpeľňa“), dostane pred seba názov súčasti.
 */
export function nahladRiadkuSucasti(s: Pick<Sucast, 'nazov' | 'nazovRiadku'>, dl: Dlazdica, texty: TextyDefinicie, ukazka?: UkazkaNazvu): string {
  const n = nahladNazvu(s.nazovRiadku, dl, texty, {}, undefined, ukazka).trim()
  if (n === '') return s.nazov.trim()
  return /^[–-]/.test(n) ? `${s.nazov.trim()} ${n}`.trim() : n
}
