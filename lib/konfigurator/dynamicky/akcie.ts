/**
 * Prechody volieb dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.2 „akcie.ts“) – čisté funkcie nad
 * `KonfigModulu`, ktoré rozhranie (components/modul/dynamicky) volá pri každom kliknutí. Výsledok ide do
 * `operacieKonfiguratora` (zosúladenie riadkov) a `vykonaj` – jedno kliknutie = jedna dávka = jedno Vrátiť zmenu.
 *
 * Nič nepočíta s peniazmi: nákup z predaja dopočíta engine (`nakupZPredaja`), čísla z polí sa iba zaokrúhlia na
 * presnosť operácie (`naPresnost`). Vstupy (id, miestnosti) sú vždy nové objekty – staré voľby sa nemenia.
 */
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Modul, VypocetMiestnosti } from '@/lib/kalkulacia/typy'
import {
  dlazdicaVlastnejPrace,
  konfigZRychlehoStartu,
  nakupZPredaja,
  nakupZoSnimky,
  najdiDlazdicu,
  novyVyskyt,
  obsadeneMiestnosti,
  praceZdrojov,
  praceZPrace,
  type VstupGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  ParameterSVolbami,
  PrepisCeny,
  PrepisSpotreby,
  SnimkaCeny,
  StavSucasti,
  Uuid,
  VlastnaDlazdica,
  VlastnaVolbaDef,
  VolbaCeny,
  VolbaZakazky,
  Vyskyt,
  VyskytPrace,
  ZdrojVlastnejPrace,
} from '@/lib/kalkulacia/konfigurator/typy'
import { naPresnost, vRozsahu } from '@/lib/operacie/cisla'

/** Čo akcie potrebujú zo zákazky: definícia, miestnosti verzie, konštanty výpočtu a tvorca nových id (UUID). */
export type KontextAkcie = {
  definicia: DefiniciaKonfiguratora
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
  noveId: () => string
  /**
   * stav zdrojových konfigurátorov (`zdrojeGenerovania`) – iba závislá definícia (materiál 02): pridanie skupiny
   * zvolí odporúčaný variant podľa prác, rýchly štart „ku všetkým prácam“ pridá skupiny k prácam zákazky; vynechané =
   * skupiny sa nevyhodnocujú (01)
   */
  zdroje?: VstupGenerovania['zdroje']
}

/** Práce skupiny materiálu (`praceZPrace`) zo zdrojov kontextu; dlaždica, ktorá nie je skupina, alebo bez zdrojov undefined. */
export function praceDlazdice(k: KontextAkcie, dl: Dlazdica): readonly VyskytPrace[] | undefined {
  if (dl.mnozstvo.druh !== 'zPrace' || k.zdroje === undefined) return undefined
  return praceZPrace(dl.mnozstvo, praceZdrojov(k.definicia, k.zdroje, k.miestnosti, k.vypocet).prace)
}

/** Voľby bez ničoho (prvý klik v module bez volieb ich zapíše s pripnutou revíziou). */
export function prazdnyKonfig(definiciaId: Uuid): KonfigModulu {
  return { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
}

/** Voľby modulu: uložené, inak prázdne s aktívnou revíziou (modul s pôvodnými položkami ich ešte nemá). */
export function konfigModulu(modul: Pick<Modul, 'konfig'>, definiciaId: Uuid): KonfigModulu {
  return modul.konfig ?? prazdnyKonfig(definiciaId)
}

/** Dlaždica definície alebo vlastná práca zákazky podľa id. */
export function dlazdicaKonfigu(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'vlastneDlazdice'>, id: Id): { dlazdica: Dlazdica; vlastna: VlastnaDlazdica | null } | null {
  const dl = najdiDlazdicu(definicia, id)
  if (dl) return { dlazdica: dl, vlastna: null }
  const v = konfig.vlastneDlazdice.find((x) => x.id === id)
  return v ? { dlazdica: dlazdicaVlastnejPrace(v), vlastna: v } : null
}

/** Dlaždica je zapnutá a má výskyt (rovnaké ako `maVyskyt` enginu). */
export function jeZapnuta(konfig: Pick<KonfigModulu, 'dlazdice'>, id: Id): boolean {
  const s = konfig.dlazdice[id]
  return s !== undefined && s.zapnuta && s.vyskyty.length > 0
}

/** Zložitá dlaždica (výskyty s editorom): opakuje sa, má parametre alebo množstvo z miestností / rozmeru. */
export function jeZlozita(dl: Dlazdica): boolean {
  return dl.opakovanie !== null || dl.parametre.length > 0 || dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'rozmer'
}

function sDlazdicou(konfig: KonfigModulu, id: Id, stav: KonfigModulu['dlazdice'][string]): KonfigModulu {
  return { ...konfig, dlazdice: { ...konfig.dlazdice, [id]: stav } }
}

/**
 * Zapne dlaždicu: vypnutá si pamätá výskyty (zapne sa s nimi), bez výskytu dostane prvý s predvolenými miestnosťami.
 * Skupina materiálu (so zdrojmi v kontexte) dostane počiatočný variant odporúčaný podľa prác (rozhodnutie k bodu 7),
 * potom sa variant sám nemení. Vráti nové voľby a id posledného výskytu (rozbalí sa v editore). Zapnutú dlaždicu nemení.
 */
export function zapniDlazdicu(k: KontextAkcie, konfig: KonfigModulu, id: Id): { konfig: KonfigModulu; vyskyt: string | null } {
  const stav = konfig.dlazdice[id]
  if (stav?.zapnuta && stav.vyskyty.length > 0) return { konfig, vyskyt: stav.vyskyty.at(-1)?.id ?? null }
  if (stav && stav.vyskyty.length > 0) return { konfig: sDlazdicou(konfig, id, { ...stav, zapnuta: true }), vyskyt: stav.vyskyty.at(-1)?.id ?? null }
  const najdena = dlazdicaKonfigu(k.definicia, konfig, id)
  if (!najdena) return { konfig, vyskyt: null }
  const prace = praceDlazdice(k, najdena.dlazdica)
  const v = novyVyskyt(k.definicia, najdena.dlazdica, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: true, ...(prace ? { prace } : {}) })
  return { konfig: sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [v] }), vyskyt: v.id }
}

/** Klik na hlavičku dlaždice: zapnutú vypne (výskyty si pamätá), vypnutú zapne. */
export function prepniDlazdicu(k: KontextAkcie, konfig: KonfigModulu, id: Id): { konfig: KonfigModulu; zapnuta: boolean; vyskyt: string | null } {
  const stav = konfig.dlazdice[id]
  if (stav && jeZapnuta(konfig, id)) return { konfig: sDlazdicou(konfig, id, { ...stav, zapnuta: false }), zapnuta: false, vyskyt: null }
  const z = zapniDlazdicu(k, konfig, id)
  return { ...z, zapnuta: true }
}

/** „+ Pridať ďalšiu dlažbu“: nový výskyt s predvolenými parametrami ďalšieho výskytu (`novyVyskyt`), bez miestností. */
export function pridajVyskyt(k: KontextAkcie, konfig: KonfigModulu, id: Id): { konfig: KonfigModulu; vyskyt: string | null } {
  const najdena = dlazdicaKonfigu(k.definicia, konfig, id)
  const stav = konfig.dlazdice[id]
  if (!najdena || !stav) return { konfig, vyskyt: null }
  const v = novyVyskyt(k.definicia, najdena.dlazdica, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: false })
  return { konfig: sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [...stav.vyskyty, v] }), vyskyt: v.id }
}

/** ✕ pri výskyte: z viacerých ho odoberie, posledný dlaždicu iba vypne (výskyt si pamätá – Vrátiť aj opätovné zapnutie). */
export function odoberVyskyt(konfig: KonfigModulu, id: Id, vyskyt: string): KonfigModulu {
  const stav = konfig.dlazdice[id]
  if (!stav || !stav.vyskyty.some((v) => v.id === vyskyt)) return konfig
  if (stav.vyskyty.length > 1) return sDlazdicou(konfig, id, { ...stav, vyskyty: stav.vyskyty.filter((v) => v.id !== vyskyt) })
  return sDlazdicou(konfig, id, { ...stav, zapnuta: false })
}

/** Zmena jedného výskytu (ostatné ostávajú tie isté objekty). */
export function zmenVyskyt(konfig: KonfigModulu, id: Id, vyskyt: string, zmena: (v: Vyskyt) => Vyskyt): KonfigModulu {
  const stav = konfig.dlazdice[id]
  if (!stav || !stav.vyskyty.some((v) => v.id === vyskyt)) return konfig
  return sDlazdicou(konfig, id, { ...stav, vyskyty: stav.vyskyty.map((v) => (v.id === vyskyt ? zmena(v) : v)) })
}

/** Výskyt podľa id (v ktorejkoľvek dlaždici) – s id dlaždice. */
export function najdiVyskyt(konfig: Pick<KonfigModulu, 'dlazdice'>, vyskyt: string): { dlazdica: Id; vyskyt: Vyskyt } | null {
  for (const id of Object.keys(konfig.dlazdice).sort()) {
    const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
    if (v) return { dlazdica: id, vyskyt: v }
  }
  return null
}

/** Voľba parametra (rádio, prepínač „aj stropy“, číslo, text, farba). */
export function zvolParameter(konfig: KonfigModulu, id: Id, vyskyt: string, parameter: Id, hodnota: HodnotaParametra): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, parametre: { ...v.parametre, [parameter]: hodnota } }))
}

/** Dlaždica a výskyt, z ktorého sa miestnosť presunula (súvislosť skupiny miestností – „podlaha“). */
export type Presun = { dlazdica: Id; vyskyt: string }

/** Odoberie miestnosť z výskytov iných dlaždíc tej istej skupiny (a z iných výskytov tej istej dlaždice). */
function uvolniMiestnost(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, skupina: Id, kod: string, okremVyskytu: string): { konfig: KonfigModulu; presun: Presun | null } {
  if (!obsadeneMiestnosti(definicia, konfig, skupina, okremVyskytu).has(kod)) return { konfig, presun: null }
  let presun: Presun | null = null
  let novy = konfig
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const stav = novy.dlazdice[dl.id]
      if (dl.skupinaMiestnosti !== skupina || !stav?.zapnuta) continue
      for (const v of stav.vyskyty) {
        if (v.id === okremVyskytu || v.vlastne !== null || !v.miestnosti.includes(kod)) continue
        presun ??= { dlazdica: dl.id, vyskyt: v.id }
        novy = zmenVyskyt(novy, dl.id, v.id, (x) => ({ ...x, miestnosti: x.miestnosti.filter((m) => m !== kod) }))
      }
    }
  }
  return { konfig: novy, presun }
}

/**
 * Klik na miestnosť v „Kde“: vybranú odoberie, nevybranú pridá (a zruší vlastné množstvo). V dlaždici so skupinou
 * miestností (podlaha) sa miestnosť z inej podlahy **presunie** – vráti, odkiaľ (oznam s Vrátiť).
 */
export function prepniMiestnost(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, id: Id, vyskyt: string, kod: string): { konfig: KonfigModulu; presun: Presun | null } {
  const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  if (!v) return { konfig, presun: null }
  const vybrana = v.vlastne === null && v.miestnosti.includes(kod)
  const novy = zmenVyskyt(konfig, id, vyskyt, (x) => ({
    ...x,
    vlastne: null,
    miestnosti: vybrana ? x.miestnosti.filter((m) => m !== kod) : x.miestnosti.includes(kod) ? x.miestnosti : [...x.miestnosti, kod],
  }))
  const skupina = najdiDlazdicu(definicia, id)?.skupinaMiestnosti ?? null
  if (vybrana || skupina === null) return { konfig: novy, presun: null }
  return uvolniMiestnost(definicia, novy, skupina, kod, vyskyt)
}

/**
 * „Všetky“: ak má výskyt všetky miestnosti (a nie vlastné množstvo), odoberie všetky; inak pridá všetky – v skupine
 * miestností ich presunie z iných podláh (vráti počet presunutých miestností).
 */
export function vsetkyMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, id: Id, vyskyt: string, kody: readonly string[]): { konfig: KonfigModulu; presunute: number } {
  const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  if (!v) return { konfig, presunute: 0 }
  const vsetky = v.vlastne === null && kody.length > 0 && kody.every((k) => v.miestnosti.includes(k))
  let novy = zmenVyskyt(konfig, id, vyskyt, (x) => ({ ...x, vlastne: null, miestnosti: vsetky ? [] : [...kody] }))
  const skupina = najdiDlazdicu(definicia, id)?.skupinaMiestnosti ?? null
  let presunute = 0
  if (!vsetky && skupina !== null) {
    for (const kod of kody) {
      const u = uvolniMiestnost(definicia, novy, skupina, kod, vyskyt)
      if (u.presun) presunute++
      novy = u.konfig
    }
  }
  return { konfig: novy, presunute }
}

/** „Vlastné množstvo“: zapne (začne aktuálnym množstvom výskytu) alebo vráti výpočet z miestností. */
export function prepniVlastneMnozstvo(konfig: KonfigModulu, id: Id, vyskyt: string, aktualne: Cislo): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, vlastne: v.vlastne === null ? naPresnost(aktualne, 'mnozstvo') : null }))
}

/** Vlastné množstvo z poľa (ručné množstvo dlaždice „ručne“, vlastné množstvo z miestností alebo odvodeného). */
export function nastavVlastneMnozstvo(konfig: KonfigModulu, id: Id, vyskyt: string, hodnota: Cislo): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, vlastne: naPresnost(hodnota, 'mnozstvo') }))
}

/** Počet kusov (počítadlo, pole, návrh „podľa okien: 4“) – celé číslo (ROUND_HALF_UP), najmenej 1, najviac 999 999. */
export function nastavKusy(konfig: KonfigModulu, id: Id, vyskyt: string, kusy: Cislo): KonfigModulu {
  const n = D.min(D.max(d(kusy).toDecimalPlaces(0, D.ROUND_HALF_UP), 1), 999_999)
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, kusy: cislo(n) }))
}

/** Rozmer (dĺžka × výška) výskytu so zdrojom rozmer. */
export function nastavRozmer(konfig: KonfigModulu, id: Id, vyskyt: string, rozmer: { dlzka: Cislo; vyska: Cislo }): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, rozmer: { dlzka: naPresnost(rozmer.dlzka, 'mnozstvo'), vyska: naPresnost(rozmer.vyska, 'mnozstvo') } }))
}

function sSucastou(v: Vyskyt, sucast: Id, zmena: (s: StavSucasti) => StavSucasti): Vyskyt {
  const nova = zmena(v.sucasti[sucast] ?? {})
  const sucasti = { ...v.sucasti }
  // prázdny stav súčasti zanikne (aj „Ako sa to ráta“ bez prepisov)
  if (nova.ako !== undefined && Object.keys(nova.ako).length === 0) delete nova.ako
  if (nova.zapnuta === undefined && nova.mnozstvo === undefined && nova.ako === undefined) delete sucasti[sucast]
  else sucasti[sucast] = nova
  return { ...v, sucasti }
}

/** Prepínač súčasti (ukladá sa vždy výslovne – aj keď sa zhoduje s predvolenou hodnotou definície). */
export function prepniSucast(konfig: KonfigModulu, id: Id, vyskyt: string, sucast: Id, zapnuta: boolean): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => sSucastou(v, sucast, (s) => ({ ...s, zapnuta })))
}

/** Ručné množstvo súčasti (soklové lišty, zakrývanie); null = „prepočítať“ podľa pravidla. */
export function nastavMnozstvoSucasti(konfig: KonfigModulu, id: Id, vyskyt: string, sucast: Id, mnozstvo: Cislo | null): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) =>
    sSucastou(v, sucast, (s) => {
      if (mnozstvo !== null) return { ...s, mnozstvo: naPresnost(mnozstvo, 'mnozstvo') }
      const zvysok = { ...s }
      delete zvysok.mnozstvo
      return zvysok
    }),
  )
}

/**
 * „Ako sa to ráta“ riadku materiálu (docs/KONFIGURATOR-MATERIAL.md §6): prepis spotreby a veľkosti balenia pre zvolený
 * variant (`kluc` = `klucAko`); pole, ktoré sa nemení, sa neukladá. `null` = „vrátiť predvolené hodnoty“ (prepis
 * variantu zanikne, prepisy iných variantov ostávajú). Hodnoty sú kladné čísla na presnosť množstva.
 */
export function nastavAko(konfig: KonfigModulu, id: Id, vyskyt: string, sucast: Id, kluc: string, prepis: PrepisSpotreby | null): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) =>
    sSucastou(v, sucast, (s) => {
      const ako = { ...(s.ako ?? {}) }
      const novy: PrepisSpotreby = {}
      if (prepis?.spotreba !== undefined) novy.spotreba = naPresnost(prepis.spotreba, 'mnozstvo')
      if (prepis?.balenie !== undefined) novy.balenie = naPresnost(prepis.balenie, 'mnozstvo')
      if (novy.spotreba === undefined && novy.balenie === undefined) delete ako[kluc]
      else ako[kluc] = novy
      return { ...s, ako }
    }),
  )
}

/** Odkiaľ sa berie nákup pri prepise predaja: položka cenníka zo snímky má nákup, inak sa dopočíta z predaja (§3.6). */
export type ZakladPrepisu = {
  /** snímka položky cenníka, ktorej cenu prepis nahrádza (null = cenník ju nemá – nová voľba, „bez ceny“) */
  snimka: SnimkaCeny | undefined
  /** prirážka modulu – nákup z predaja, keď cenník nákup nepozná */
  prirazka: Cislo
}

/**
 * Cena z poľa „Cena“ (predaj / MJ **pred príplatkom**) pod kľúčom prepisu (`<dlazdica>.<parameter>.<volba>`,
 * `<dlazdica>`, `<dlazdica>/<sucast>`); null = „pôvodná“ (prepis zanikne). Nákup: pri položke cenníka s nákupom ostáva
 * doterajší nákup prepisu (null = z cenníka), inak ho dopočíta engine z predaja pri prirážke modulu a uloží do prepisu.
 */
export function nastavPrepisCeny(konfig: KonfigModulu, kluc: string, predajMj: Cislo | null, zaklad: ZakladPrepisu): KonfigModulu {
  const prepisy = { ...konfig.prepisyCien }
  if (predajMj === null) {
    delete prepisy[kluc]
    return { ...konfig, prepisyCien: prepisy }
  }
  const predaj = naPresnost(predajMj, 'cena')
  const nakupCennika = nakupZoSnimky(zaklad.snimka) !== null
  const nakupMj = nakupCennika ? (konfig.prepisyCien[kluc]?.nakupMj ?? null) : nakupZPredaja(predaj, zaklad.prirazka)
  prepisy[kluc] = { predajMj: predaj, nakupMj }
  return { ...konfig, prepisyCien: prepisy }
}

/**
 * Pole „Nákup / MJ“ (so zapnutými internými údajmi): prepis s doterajším predajom (alebo predajom z cenníka
 * `predajMj`); null = nákup z cenníka (bez nákupu v cenníku dopočítaný z predaja).
 */
export function nastavNakupPrepisu(konfig: KonfigModulu, kluc: string, nakupMj: Cislo | null, predajMj: Cislo, zaklad: ZakladPrepisu): KonfigModulu {
  const predaj = konfig.prepisyCien[kluc]?.predajMj ?? naPresnost(predajMj, 'cena')
  const nakup = nakupMj !== null ? naPresnost(nakupMj, 'cena') : nakupZoSnimky(zaklad.snimka) !== null ? null : nakupZPredaja(predaj, zaklad.prirazka)
  return { ...konfig, prepisyCien: { ...konfig.prepisyCien, [kluc]: { predajMj: predaj, nakupMj: nakup } } }
}

// ---------------------------------------------------------------------------------------------------------------
// Vlastná voľba („+ vlastný …“)
// ---------------------------------------------------------------------------------------------------------------

/** Polia mini formulára vlastnej voľby (texty z polí; čísla po slovensky už prevedené `parseNum`, null = prázdne / zlé). */
export type VstupVlastnejVolby = {
  nazov: string
  /** šírka a výška v cm (formát) */
  a: Cislo | null
  b: Cislo | null
  /** cena / MJ (predaj) – pri formáte nepovinná */
  cena: Cislo | null
  /** príplatok v % */
  percento: Cislo | null
  /** výška v m */
  vyska: Cislo | null
  /** veľkosť balenia vlastného variantu materiálu (v jednotke spotreby: 25 kg); null = ako pravidlo */
  balenie?: Cislo | null
}

export type PoleVlastnejVolby = 'nazov' | 'a' | 'b' | 'cena' | 'percento' | 'vyska' | 'balenie'

export type VysledokVlastnejVolby = { ok: true; volba: VolbaZakazky; cena: Cislo | null } | { ok: false; pole: PoleVlastnejVolby; chyba: string }

const kladne = (x: Cislo | null): x is Cislo => x !== null && vRozsahu(x, 'mnozstvo') && d(x).gt(0)
const nezaporne = (x: Cislo | null, druh: 'cena' | 'mnozstvo'): x is Cislo => x !== null && vRozsahu(x, druh)

/**
 * Nová vlastná voľba parametra z mini formulára (texty a poradie hlášok ako ukážka `vlFormPridaj`): formát (šírka,
 * výška v cm, nepovinná cena), príplatok (názov, %), výška (m), názov a cena. Id `x-<uuid>`, značky podľa definície
 * (vlastná farba je farebná).
 */
export function vlastnaVolba(parameter: ParameterSVolbami & { vlastna: VlastnaVolbaDef | null }, vstup: VstupVlastnejVolby, id: string): VysledokVlastnejVolby {
  const def = parameter.vlastna
  const zaklad = { id: `x-${id}`, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [...(def?.znacky ?? [])] }
  const nazov = vstup.nazov.trim().slice(0, 120)
  switch (def?.druh) {
    case 'rozmer': {
      if (!kladne(vstup.a)) return { ok: false, pole: 'a', chyba: 'Doplňte šírku v cm.' }
      if (!kladne(vstup.b)) return { ok: false, pole: 'b', chyba: 'Doplňte výšku v cm.' }
      if (vstup.cena !== null && !nezaporne(vstup.cena, 'cena')) return { ok: false, pole: 'cena', chyba: 'Cena nesmie byť záporná.' }
      const a = naPresnost(vstup.a, 'mnozstvo')
      const b = naPresnost(vstup.b, 'mnozstvo')
      return { ok: true, volba: { ...zaklad, nazov: `${fcislo(a, 0, 2)} × ${fcislo(b, 0, 2)}`, katalog: null, rozmer: { a, b } }, cena: vstup.cena }
    }
    case 'percento':
      if (!nazov) return { ok: false, pole: 'nazov', chyba: 'Doplňte názov.' }
      if (!nezaporne(vstup.percento, 'mnozstvo')) return { ok: false, pole: 'percento', chyba: 'Doplňte príplatok v %.' }
      return { ok: true, volba: { ...zaklad, nazov, percento: naPresnost(vstup.percento, 'mnozstvo') }, cena: null }
    case 'vyska':
      if (!kladne(vstup.vyska)) return { ok: false, pole: 'vyska', chyba: 'Doplňte výšku v metroch.' }
      return { ok: true, volba: { ...zaklad, nazov: `${fcislo(vstup.vyska, 2, 2)} m`, vyska: naPresnost(vstup.vyska, 'mnozstvo') }, cena: null }
    case 'material': {
      // vlastný variant materiálu (ukážka „+ vlastné“): názov, balenie (nepovinné – inak ako pravidlo) a cena za balenie
      if (!nazov) return { ok: false, pole: 'nazov', chyba: 'Doplňte názov.' }
      const balenie = vstup.balenie ?? null
      if (balenie !== null && !kladne(balenie)) return { ok: false, pole: 'balenie', chyba: 'Balenie musí byť kladné číslo.' }
      if (!nezaporne(vstup.cena, 'cena')) return { ok: false, pole: 'cena', chyba: 'Doplňte cenu.' }
      const volba: VolbaCeny = { ...zaklad, nazov, katalog: null, rozmer: null }
      if (balenie !== null) volba.balenie = naPresnost(balenie, 'mnozstvo')
      return { ok: true, volba, cena: vstup.cena }
    }
    default:
      if (!nazov) return { ok: false, pole: 'nazov', chyba: 'Doplňte názov.' }
      if (!nezaporne(vstup.cena, 'cena')) return { ok: false, pole: 'cena', chyba: 'Doplňte cenu.' }
      return { ok: true, volba: { ...zaklad, nazov, katalog: null, rozmer: null }, cena: vstup.cena }
  }
}

/**
 * Pridá vlastnú voľbu k parametru dlaždice (ponúkne sa aj ďalším výskytom), zvolí ju vo výskyte a pri zadanej cene
 * uloží prepis pod jej kľúčom (nákup z predaja – cenník ho nepozná; pri formáte s cenou pásma z cenníka nákup pásma).
 */
export function pridajVlastnuVolbu(
  konfig: KonfigModulu,
  id: Id,
  parameter: Id,
  vyskyt: string,
  volba: VolbaZakazky,
  cena: Cislo | null,
  zaklad: ZakladPrepisu,
): KonfigModulu {
  const kluc = `${id}.${parameter}`
  const s = { ...konfig, vlastneVolby: { ...konfig.vlastneVolby, [kluc]: [...(konfig.vlastneVolby[kluc] ?? []), volba] } }
  const zvolena = zvolParameter(s, id, vyskyt, parameter, volba.id)
  return cena === null ? zvolena : nastavPrepisCeny(zvolena, `${id}.${parameter}.${volba.id}`, cena, zaklad)
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchly štart, odporúčanie, začať odznova, vlastná práca, rozpočet naživo
// ---------------------------------------------------------------------------------------------------------------

/**
 * Rýchly štart (ako `stavPresetu` ukážky): dlaždice nahradia výskyty štartu; vlastné voľby, práce a prepisy ostávajú.
 * So zdrojmi v kontexte (materiál 02): skupiny k prácam zákazky s odporúčaným variantom, „ku všetkým prácam“.
 */
export function rychlyStart(k: KontextAkcie, konfig: KonfigModulu, start: Id): KonfigModulu {
  const s = k.definicia.rychleStarty.find((x) => x.id === start)
  return s ? konfigZRychlehoStartu(k.definicia, s, konfig, k.miestnosti, k.vypocet, k.noveId, k.zdroje) : konfig
}

/** Začať odznova: bez dlaždíc, vlastných volieb, vlastných prác a prepisov (miestnosti ostávajú, revízia tiež). */
export function zacatOdznova(konfig: KonfigModulu): KonfigModulu {
  return prazdnyKonfig(konfig.definiciaId)
}

/** Voľby majú niečo, čo by „Začať odznova“ zmazalo. */
export function maCoZmazat(konfig: KonfigModulu): boolean {
  return (
    Object.values(konfig.dlazdice).some((s) => s.vyskyty.length > 0) ||
    Object.keys(konfig.vlastneVolby).length > 0 ||
    konfig.vlastneDlazdice.length > 0 ||
    Object.keys(konfig.prepisyCien).length > 0
  )
}

/**
 * Načítať aktuálne ceny z cenníka: snímka položiek cenníka definície sa zahodí a zosúladenie (`{ ceny }`) ju naplní
 * aktuálnymi cenami; položky mimo definície (vlastná práca z cenníka) si snímku nechajú.
 */
export function bezSnimkyCien(konfig: KonfigModulu, cenyDefinicie: Readonly<Record<Uuid, SnimkaCeny>> | null): KonfigModulu {
  if (cenyDefinicie === null) return konfig
  return { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter(([id]) => !Object.hasOwn(cenyDefinicie, id))) }
}

/** Vstup „Vlastnej práce“ (formulár na konci kroku). */
export type VstupVlastnejPrace = {
  krok: Id
  nazov: string
  mj: string
  /** predaj / MJ z poľa; null = bez ceny (položka cenníka ju môže mať) */
  cena: Cislo | null
  zdroj: ZdrojVlastnejPrace
  /** položka cenníka (našepkávanie) so snímkou ceny; null = mimo cenníka */
  katalog: { id: Uuid; snimka: SnimkaCeny } | null
  /** „+ Vlastný materiál“ vnútri skupiny materiálu (riadky idú za skupinu a vznikajú iba pri existujúcej práci) */
  skupina?: Id
  /** zadané množstvo (vlastný materiál – kusy alebo ručné množstvo); vynechané = predvolené (1) */
  mnozstvo?: Cislo | null
}

export type VysledokVlastnejPrace = { ok: true; konfig: KonfigModulu; dlazdica: Id } | { ok: false; pole: 'nazov' | 'cena' | 'mnozstvo'; chyba: string }

/**
 * „Pridať do kroku“: nová vlastná dlaždica (id `x-<uuid>`) s jedným zapnutým výskytom (miestnosti = všetky). Cena:
 * položka cenníka (snímka do volieb) alebo prepis pod id dlaždice (nákup z predaja); cena odlišná od cenníka = prepis.
 */
export function pridajVlastnuPracu(k: KontextAkcie, konfig: KonfigModulu, vstup: VstupVlastnejPrace, zaklad: { prirazka: Cislo; predajKatalogu: Cislo | null }): VysledokVlastnejPrace {
  const nazov = vstup.nazov.trim().slice(0, 500)
  if (!nazov) return { ok: false, pole: 'nazov', chyba: 'Doplňte názov práce.' }
  if (vstup.katalog === null && (vstup.cena === null || !vRozsahu(vstup.cena, 'cena'))) return { ok: false, pole: 'cena', chyba: 'Doplňte cenu za jednotku.' }
  if (vstup.cena !== null && !vRozsahu(vstup.cena, 'cena')) return { ok: false, pole: 'cena', chyba: 'Cena nesmie byť záporná.' }
  const mnozstvo = vstup.mnozstvo ?? null
  if (mnozstvo !== null && !(vRozsahu(mnozstvo, 'mnozstvo') && d(mnozstvo).gt(0))) return { ok: false, pole: 'mnozstvo', chyba: 'Množstvo musí byť kladné číslo.' }
  const id = `x-${k.noveId()}`
  const v: VlastnaDlazdica = { id, krok: vstup.krok, nazov, mj: vstup.mj.trim().slice(0, 20) || 'ks', katalog: vstup.katalog?.id ?? null, mnozstvo: vstup.zdroj }
  if (vstup.skupina !== undefined) v.skupina = vstup.skupina
  let novy: KonfigModulu = { ...konfig, vlastneDlazdice: [...konfig.vlastneDlazdice, v] }
  if (vstup.katalog) novy = { ...novy, ceny: { ...novy.ceny, [vstup.katalog.id]: vstup.katalog.snimka } }
  let vyskyt = novyVyskyt(k.definicia, dlazdicaVlastnejPrace(v), novy, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: true })
  if (mnozstvo !== null && vstup.zdroj === 'kusy') vyskyt = { ...vyskyt, kusy: cislo(D.min(D.max(d(mnozstvo).toDecimalPlaces(0, D.ROUND_HALF_UP), 1), 999_999)) }
  else if (mnozstvo !== null && vstup.zdroj === 'rucne') vyskyt = { ...vyskyt, vlastne: naPresnost(mnozstvo, 'mnozstvo') }
  novy = sDlazdicou(novy, id, { zapnuta: true, vyskyty: [vyskyt] })
  const inaCena = vstup.cena !== null && (zaklad.predajKatalogu === null || naPresnost(vstup.cena, 'cena') !== naPresnost(zaklad.predajKatalogu, 'cena'))
  if (inaCena && vstup.cena !== null) novy = nastavPrepisCeny(novy, id, vstup.cena, { snimka: vstup.katalog?.snimka, prirazka: zaklad.prirazka })
  return { ok: true, konfig: novy, dlazdica: id }
}

/** Merné jednotky vlastného materiálu, ktoré sa rátajú na celé kusy (počítadlo); ostatné majú ručné množstvo. */
const KUSOVE_MJ = new Set(['ks', 'set', 'sada', 'bal', 'vrece', 'kanister', 'vedro', 'plechovka', 'kartuša', 'platňa', 'rol', 'kpl'])

/** Odkiaľ vlastný materiál berie množstvo: kusové MJ počítadlo, inak zadané množstvo (m², bm, kg …). */
export function zdrojVlastnehoMaterialu(mj: string): ZdrojVlastnejPrace {
  return KUSOVE_MJ.has(mj.trim()) ? 'kusy' : 'rucne'
}

/** „Odstrániť prácu zo zoznamu“: vlastná dlaždica, jej výskyty a prepis ceny zaniknú. */
export function odstranVlastnuPracu(konfig: KonfigModulu, id: Id): KonfigModulu {
  const dlazdice = { ...konfig.dlazdice }
  delete dlazdice[id]
  const prepisyCien = { ...konfig.prepisyCien }
  delete prepisyCien[id]
  return { ...konfig, dlazdice, prepisyCien, vlastneDlazdice: konfig.vlastneDlazdice.filter((v) => v.id !== id) }
}

/**
 * ✕ v rozpočte naživo pri generovanom riadku (`konfigKluc` = `<výskyt>:hl` | `<výskyt>:<súčasť>`): hlavný riadok
 * odoberie výskyt (posledný vypne dlaždicu), súčasť vypne. Vráti aj dlaždicu a súčasť (text oznamu).
 */
export function odoberRiadok(konfig: KonfigModulu, konfigKluc: string): { konfig: KonfigModulu; dlazdica: Id | null; sucast: Id | null } {
  const i = konfigKluc.lastIndexOf(':')
  const najdeny = najdiVyskyt(konfig, konfigKluc.slice(0, i))
  if (!najdeny) return { konfig, dlazdica: null, sucast: null }
  const cast = konfigKluc.slice(i + 1)
  if (cast === 'hl') return { konfig: odoberVyskyt(konfig, najdeny.dlazdica, najdeny.vyskyt.id), dlazdica: najdeny.dlazdica, sucast: null }
  return { konfig: prepniSucast(konfig, najdeny.dlazdica, najdeny.vyskyt.id, cast, false), dlazdica: najdeny.dlazdica, sucast: cast }
}

/** Prepis ceny pod kľúčom (alebo null). */
export function prepisCeny(konfig: Pick<KonfigModulu, 'prepisyCien'>, kluc: string): PrepisCeny | null {
  return konfig.prepisyCien[kluc] ?? null
}
