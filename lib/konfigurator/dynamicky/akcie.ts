/**
 * Prechody volieb dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.2 „akcie.ts“) – čisté funkcie nad
 * `KonfigModulu`, ktoré rozhranie (components/modul/dynamicky) volá pri každom kliknutí. Výsledok ide do
 * `operacieKonfiguratora` (zosúladenie riadkov) a `vykonaj` – jedno kliknutie = jedna dávka = jedno Vrátiť zmenu.
 *
 * Nič nepočíta s peniazmi: nákup z predaja dopočíta engine (`nakupZPredaja`), čísla z polí sa iba zaokrúhlia na
 * presnosť operácie (`naPresnost`). Vstupy (id, miestnosti) sú vždy nové objekty – staré voľby sa nemenia.
 *
 * Mriežka konfigurátora 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.2, §4.3): pri veci v kroku s mriežkou smie výskyt
 * ostať bez kusu (prázdny stĺpec) – „−“ pri poslednom kuse ho nezruší, nový stĺpec je bez kusu; počet na mieste presne
 * (`nastavKusyVMiestnosti`), zvyčajné počty (`vyplnZvycajne`), číslo pravidla v zákazke (`nastavCisloSucasti`) a ✕
 * zlúčeného riadku (`odoberRiadok` so `zlozenie`). Mimo mriežky (03) sa nič z toho nemení.
 *
 * Konfigurátor 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §4.2): karty volieb – jedna voľba najviac v jednom výskyte
 * (`pridajKartu`, `pridajVlastnuKartu`), „Naraz:“ s presunom z inej podlahy (`pridajMiestnosti`), pás návrhu z iného
 * konfigurátora jednou dávkou (`pridajPodlaPrepojenia`), vypnutý hlavný riadok (`prepniHlavnyRiadok`), vynechané
 * miestnosti líšt (`prepniVynechanu`), vlastné percento rezervy (`zvolRezervu`), číslo pravidla s výberom poľa
 * (`nastavCisloSucasti` – `krat`, `delitel`, `rezerva`) a ✕ hlavnej súčasti, ktorý odoberie výskyt (`odoberRiadok`).
 */
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Modul, VypocetMiestnosti } from '@/lib/kalkulacia/typy'
import {
  BEZ_KUSOV,
  dlazdicaVlastnejPrace,
  jeKartaVeci,
  jeVecVMriezke,
  kusyVyskytu,
  miestoKusu,
  nakupZPredaja,
  nakupZoSnimky,
  najdiDlazdicu,
  nastavPodlaPlochy,
  navrhPodlaPlochy,
  novyVyskyt,
  parameterPodlaPlochy,
  plochyPreKartu,
  skupinyPodlaPlochy,
  vykonNaM3Modulu,
  zdrojPlochVolieb,
  startDoplnenia,
  obsadeneMiestnosti,
  parameterKariet,
  praceZdrojov,
  praceZPrace,
  predvolenaHodnota,
  prazdneMiestnosti,
  pridajZoStartu,
  rozdelenieNavrhu,
  rozdelenieZvycajne,
  sucetKusov,
  veciKroku,
  navrhPrepojenia,
  volbaKarty,
  volbyParametra,
  zlucZaniknute,
  zvysokNavrhu,
  type VstupGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import type {
  CastRiadku,
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  ObsahZakazky,
  ParameterSVolbami,
  PrepisCeny,
  PrepisSpotreby,
  Rozmiestnenie,
  SnimkaCeny,
  StavSucasti,
  Uuid,
  VlastnaDlazdica,
  VlastnaVolbaDef,
  VolbaCeny,
  VolbaZakazky,
  Vyskyt,
  VyskytPrace,
  ZdrojPrac,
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
  /**
   * stav konfigurátorov, ktoré definícia iba číta (`modulyNaCitanie` – `zdrojeGenerovania(r, definicie, def,
   * modulyNaCitanie(def))`): prepojenie dlaždice na iný konfigurátor (05 – rýchly štart „ako pokládka“, pás návrhu);
   * vynechané = prepojenie nič nenavrhne
   */
  ine?: Readonly<Record<string, ZdrojPrac>>
  /**
   * obsah ostatných konfigurátorov zákazky (`obsahDefinicie(r, definicia)` – docs/KONFIGURATOR-REZIA.md J-N6-1): štart
   * „Podľa zákazky“, doplnenie (`doplnPodlaZakazky`); vynechané = väzby na zákazku nič nepridajú
   */
  obsah?: ObsahZakazky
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

/**
 * Zložitá dlaždica (výskyty s editorom): opakuje sa, má parametre, množstvo z miestností / rozmeru, kusy po
 * miestnostiach (vec – „Kde a koľko“) alebo nemá hlavný riadok (riadky súčastí s prepínačom).
 */
export function jeZlozita(dl: Dlazdica): boolean {
  return (
    dl.opakovanie !== null ||
    dl.parametre.length > 0 ||
    dl.mnozstvo.druh === 'miestnosti' ||
    dl.mnozstvo.druh === 'rozmer' ||
    dl.mnozstvo.druh === 'kusyVMiestnostiach' ||
    dl.bezHlavnehoRiadku === true
  )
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

/** Prázdne rozmiestnenie (stĺpec mriežky bez kusu) – vždy nový objekt. */
const bezKusov = (): Rozmiestnenie => ({ miestnosti: {}, inde: BEZ_KUSOV.inde })

/** Nový výskyt veci v mriežke bez kusu (predvolené voľby; ďalší výskyt s `novyVyskyt` parametrami). */
function prazdnyVyskyt(k: KontextAkcie, dl: Dlazdica, konfig: KonfigModulu, prvy: boolean): Vyskyt {
  return { ...novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy }), rozmiestnenie: bezKusov() }
}

/**
 * „+ Pridať ďalšiu dlažbu“: nový výskyt s predvolenými parametrami ďalšieho výskytu (`novyVyskyt`), bez miestností. Vec
 * v mriežke: nový stĺpec **bez kusu**; stĺpec bez výskytu (vec nie je zapnutá) sa najprv stane prázdnym výskytom
 * (zapamätané výskyty vypnutej veci nahradí – jedno Vrátiť).
 */
export function pridajVyskyt(k: KontextAkcie, konfig: KonfigModulu, id: Id): { konfig: KonfigModulu; vyskyt: string | null } {
  const najdena = dlazdicaKonfigu(k.definicia, konfig, id)
  const stav = konfig.dlazdice[id]
  if (najdena && jeVecVMriezke(k.definicia, id)) {
    const zaklad = stav && jeZapnuta(konfig, id) ? stav.vyskyty : [prazdnyVyskyt(k, najdena.dlazdica, konfig, true)]
    const v = prazdnyVyskyt(k, najdena.dlazdica, konfig, false)
    return { konfig: sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [...zaklad, v] }), vyskyt: v.id }
  }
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

/**
 * Potrebný výkon na m³ pre celý konfigurátor (kolo k25, R7 – pole a čipy „novostavba 25“): kladné číslo do volieb,
 * null = späť na predvolené z definície (pole zanikne). Typ už pridaných radiátorov sa nemení – veta pri radiátore
 * ponúkne „Zmeniť na …“.
 */
export function nastavVykonNaM3(konfig: KonfigModulu, hodnota: Cislo | null): KonfigModulu {
  if (hodnota !== null) return { ...konfig, vykonNaM3: hodnota }
  const bez = { ...konfig }
  delete bez.vykonNaM3
  return bez
}

/** Voľba parametra (rádio, prepínač „aj stropy“, číslo, text, farba). */
export function zvolParameter(konfig: KonfigModulu, id: Id, vyskyt: string, parameter: Id, hodnota: HodnotaParametra): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => ({ ...v, parametre: { ...v.parametre, [parameter]: hodnota } }))
}

/**
 * Klik na plochu práce v karte (U1, J-N1-1 – čip „Kúpeľňa · 4,32 m²“): vybranú odoberie, nevybranú pridá (a zruší
 * vlastné množstvo) – z iného výskytu tej istej dlaždice sa **presunie** (jednu plochu má najviac jeden výrobok; vráti,
 * odkiaľ – oznam s Vrátiť). Neznámy výskyt = bez zmeny.
 */
export function prepniPlochu(konfig: KonfigModulu, id: Id, vyskyt: string, plocha: string): { konfig: KonfigModulu; presun: Presun | null } {
  const stav = konfig.dlazdice[id]
  const v = stav?.vyskyty.find((x) => x.id === vyskyt)
  if (!stav || !v) return { konfig, presun: null }
  const bez = (x: Vyskyt): Vyskyt => {
    const out: Vyskyt = { ...x, plochy: (x.plochy ?? []).filter((p) => p !== plocha) }
    if ((out.plochy as string[]).length === 0) delete out.plochy
    return out
  }
  if (v.vlastne === null && v.plochy?.includes(plocha)) return { konfig: zmenVyskyt(konfig, id, vyskyt, bez), presun: null }
  const iny = stav.vyskyty.find((x) => x.id !== vyskyt && x.plochy?.includes(plocha))
  const vyskyty = stav.vyskyty.map((x) => (x.id === vyskyt ? { ...x, vlastne: null, plochy: [...new Set([...(x.plochy ?? []), plocha])].sort() } : x === iny ? bez(x) : x))
  return { konfig: sDlazdicou(konfig, id, { ...stav, vyskyty }), presun: iny ? { dlazdica: id, vyskyt: iny.id } : null }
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

/** Miestnosť, ktorá sa presunula do výskytu z iného výskytu skupiny miestností (oznam „Kuchyňa: z Vinyl SPC do …“). */
export type PresunMiestnosti = { kod: string; z: Presun }

/**
 * „Naraz:“ (docs/KONFIGURATOR-PODLAHA.md §4.2): pridá chýbajúce kódy do výskytu (iba pridáva – na rozdiel od
 * prepínacieho „Všetky“), zruší vlastné množstvo a v skupine miestností ich presunie z iných výskytov (podláh). Vráti
 * presunuté miestnosti. Neznámy výskyt alebo nič na pridanie = tie isté voľby.
 */
export function pridajMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, id: Id, vyskyt: string, kody: readonly string[]): { konfig: KonfigModulu; presunute: PresunMiestnosti[] } {
  const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  if (!v) return { konfig, presunute: [] }
  const chybajuce = [...new Set(kody)].filter((kod) => !v.miestnosti.includes(kod))
  if (chybajuce.length === 0 && v.vlastne === null) return { konfig, presunute: [] }
  let novy = zmenVyskyt(konfig, id, vyskyt, (x) => ({ ...x, vlastne: null, miestnosti: [...x.miestnosti, ...chybajuce] }))
  const skupina = najdiDlazdicu(definicia, id)?.skupinaMiestnosti ?? null
  const presunute: PresunMiestnosti[] = []
  if (skupina !== null) {
    for (const kod of chybajuce) {
      const u = uvolniMiestnost(definicia, novy, skupina, kod, vyskyt)
      if (u.presun) presunute.push({ kod, z: u.presun })
      novy = u.konfig
    }
  }
  return { konfig: novy, presunute }
}

/**
 * Pás novej miestnosti (kolo k19 A5, `pasNovejMiestnosti`): pridá miestnosti `kody` do výskytov `ciele` (výskyty, ktoré
 * mali celý byt) – jedna zmena volieb, jedno Vrátiť; každý výskyt ako „Naraz:“ (`pridajMiestnosti`). Neznámy výskyt sa
 * preskočí.
 */
export function doplnMiestnostiVyskytov(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, ciele: readonly { dlazdica: Id; vyskyt: string }[], kody: readonly string[]): KonfigModulu {
  return ciele.reduce((k, c) => pridajMiestnosti(definicia, k, c.dlazdica, c.vyskyt, kody).konfig, konfig)
}

/**
 * Pás výskytov bez miestností (kolo k20 A3, `pasBezMiestnosti`): každému výskytu `ciele` pridá jeho miestnosti `kody`
 * – jedna zmena volieb, jedno Vrátiť; každý výskyt ako „Naraz:“ (`pridajMiestnosti`). Neznámy výskyt sa preskočí.
 */
export function priradMiestnostiVyskytom(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, ciele: readonly { dlazdica: Id; vyskyt: string; kody: readonly string[] }[]): KonfigModulu {
  return ciele.reduce((k, c) => pridajMiestnosti(definicia, k, c.dlazdica, c.vyskyt, c.kody).konfig, konfig)
}

/**
 * Pás prác s 0 ks (kolo k20, fáza C, `pasBezKusov`): každému výskytu `ciele` nastaví kusy podľa návrhu dlaždice – jedna
 * zmena volieb, jedno Vrátiť; každý výskyt ako čip návrhu (`nastavKusy`). Neznámy výskyt sa preskočí.
 */
export function doplnKusyPodlaNavrhu(konfig: KonfigModulu, ciele: readonly { dlazdica: Id; vyskyt: string; kusy: Cislo }[]): KonfigModulu {
  return ciele.reduce((k, c) => nastavKusy(k, c.dlazdica, c.vyskyt, c.kusy), konfig)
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
  if (nova.zapnuta === undefined && nova.mnozstvo === undefined && nova.ako === undefined && nova.krat === undefined && nova.delitel === undefined && nova.rezerva === undefined) delete sucasti[sucast]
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
// Karty volieb, prepojenie, vypnutý hlavný riadok, vynechané miestnosti, rezerva (docs/KONFIGURATOR-PODLAHA.md §4.2)
// ---------------------------------------------------------------------------------------------------------------

/** Výsledok kliku na kartu: voľby, výskyt karty (otvorí sa) a či vznikol nový. */
export type VysledokKarty = { konfig: KonfigModulu; vyskyt: string | null; novy: boolean }

/**
 * Klik na kartu voľby (`Dlazdica.kartyVolieb`): výskyt s tou voľbou vráti bez zmeny (otvorí sa – jedna voľba najviac
 * v jednom výskyte); vypnutá dlaždica so zapamätaným výskytom tej voľby sa zapne s ním (ostatné zapamätané výskyty
 * nahradí – Vrátiť ich vráti); inak pribudne nový výskyt s voľbou (bez miestností – predvolené miestnosti dlaždice,
 * ďalší výskyt s `novyVyskyt`). Neznáma voľba, dlaždica bez kariet = bez zmeny (`vyskyt: null`).
 */
export function pridajKartu(k: KontextAkcie, konfig: KonfigModulu, id: Id, volba: Id): VysledokKarty {
  const dl = najdiDlazdicu(k.definicia, id)
  const par = dl ? parameterKariet(dl) : null
  if (!dl || !par || !volbyParametra(konfig, id, par).some((o) => o.id === volba)) return { konfig, vyskyt: null, novy: false }
  const stav = konfig.dlazdice[id]
  const ten = stav?.vyskyty.find((v) => volbaKarty(konfig, dl, v) === volba)
  if (stav && ten) return { konfig: stav.zapnuta ? konfig : sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [ten] }), vyskyt: ten.id, novy: false }
  const zapnuta = stav !== undefined && jeZapnuta(konfig, id)
  const v = novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: !zapnuta })
  const vysledny: Vyskyt = { ...v, parametre: { ...v.parametre, [par.id]: volba } }
  // karta z plôch práce (U1): voľné plochy pre túto voľbu (podľa prepojenia, bez neho všetky voľné)
  if (dl.mnozstvo.druh === 'plochyPrace') {
    const obsadene = new Set(zapnuta ? stav.vyskyty.flatMap((x) => x.plochy ?? []) : [])
    const plochy = plochyPreKartu(dl, volba, zdrojPlochVolieb(dl.mnozstvo.modul, k.zdroje, k.ine), k.miestnosti, k.vypocet, obsadene)
    if (plochy.length > 0) vysledny.plochy = plochy
  }
  // karta veci bez miesta prvého kusu (J-N4-3): karta je pridaná bez kusu – kusy pridá „+“ pri miestnosti
  if (jeKartaVeci(dl) && dl.mnozstvo.druh === 'kusyVMiestnostiach' && dl.mnozstvo.predvolene.length === 0) vysledny.rozmiestnenie = bezKusov()
  return { konfig: sDlazdicou(konfig, id, { zapnuta: true, vyskyty: zapnuta ? [...stav.vyskyty, vysledny] : [vysledny] }), vyskyt: vysledny.id, novy: true }
}

export type VysledokVlastnejKarty = { ok: true; konfig: KonfigModulu; vyskyt: string } | { ok: false; pole: PoleVlastnejVolby; chyba: string }

/**
 * „+ Iná podlaha“ (karta vlastnej voľby): nová vlastná voľba parametra kariet (`vlastnaVolba` – názov a cena), nový
 * výskyt s ňou a prepis ceny pod kľúčom voľby (`pridajVlastnuVolbu`) – jedna zmena volieb. Chyba poľa ako formulár
 * vlastnej voľby; parameter kariet bez „+ vlastná …“ = chyba názvu.
 */
export function pridajVlastnuKartu(k: KontextAkcie, konfig: KonfigModulu, id: Id, vstup: VstupVlastnejVolby, zaklad: ZakladPrepisu): VysledokVlastnejKarty {
  const dl = najdiDlazdicu(k.definicia, id)
  const par = dl ? parameterKariet(dl) : null
  if (!dl || par?.typ !== 'cena' || par.vlastna === null) return { ok: false, pole: 'nazov', chyba: 'Vlastnú voľbu tu pridať nejde.' }
  const r = vlastnaVolba(par, vstup, k.noveId())
  if (!r.ok) return r
  const zapnuta = jeZapnuta(konfig, id)
  const v = novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: !zapnuta })
  const stav = konfig.dlazdice[id]
  const sVyskytom = sDlazdicou(konfig, id, { zapnuta: true, vyskyty: zapnuta && stav ? [...stav.vyskyty, v] : [v] })
  return { ok: true, konfig: pridajVlastnuVolbu(sVyskytom, id, par.id, v.id, r.volba, r.cena, zaklad), vyskyt: v.id }
}

/**
 * Čo pás návrhu pridal: voľba karty, výskyt a miestnosti (oznam „Laminát: Obývačka, Spálňa, Detská izba a Chodba“);
 * pri veci aj pridané kusy po miestnostiach (`rozmiestnenie`), pri plochách práce pridané plochy (`plochy`).
 */
export type PridaneZPrepojenia = { volba: Id; vyskyt: string; kody: string[]; rozmiestnenie?: Rozmiestnenie; plochy?: string[] }

/** Pripočíta kusy skupiny (miestnosti a „Inde“) do rozmiestnenia. */
function sKusmi(r: Rozmiestnenie, pridat: Rozmiestnenie): Rozmiestnenie {
  let out = r
  for (const [kod, n] of Object.entries(pridat.miestnosti)) out = pripocitajKusy(out, kod, Number(n))
  return d(pridat.inde).gt(0) ? pripocitajKusy(out, null, Number(pridat.inde)) : out
}

/**
 * Pás návrhu z iného konfigurátora (`Dlazdica.prepojenie`): za každú skupinu návrhu (`navrhPrepojenia` – iba čo zákazka
 * tu ešte nemá, nič sa nepresúva) jednou zmenou volieb. Karty z miestností (05): výskyt karty (`pridajKartu`) s
 * miestnosťami skupiny. Vec (U4): karta veci alebo výskyt s tou voľbou a pevnými parametrami prepojenia dostane kusy
 * skupiny, inak nový výskyt (vec bez opakovania s inou voľbou skupinu preskočí). Plochy práce (U1): karta s plochami
 * skupiny. `ine` = stav iného konfigurátora (vynechané = z kontextu). Nič na pridanie = tie isté voľby a `pridane: []`.
 */
export function pridajPodlaPrepojenia(k: KontextAkcie, konfig: KonfigModulu, id: Id, ine?: Readonly<Record<string, ZdrojPrac>>): { konfig: KonfigModulu; pridane: PridaneZPrepojenia[] } {
  const dl = najdiDlazdicu(k.definicia, id)
  if (!dl?.prepojenie) return { konfig, pridane: [] }
  const pr = dl.prepojenie
  let novy = konfig
  const pridane: PridaneZPrepojenia[] = []
  for (const g of navrhPrepojenia(k.definicia, konfig, dl, ine ?? k.ine, k.miestnosti)) {
    const parametre: Record<Id, HodnotaParametra> = { ...(pr.parametre ?? {}), ...(pr.parameter === undefined ? {} : { [pr.parameter]: g.volba }) }
    if (g.rozmiestnenie && !dl.kartyVolieb) {
      const r = vecPodlaPrepojenia(k, novy, dl, parametre, g.rozmiestnenie)
      if (r === null) continue
      novy = r.konfig
      pridane.push({ volba: g.volba, vyskyt: r.vyskyt, kody: g.kody, rozmiestnenie: g.rozmiestnenie })
      continue
    }
    const r = pridajKartu(k, novy, id, g.volba)
    if (r.vyskyt === null) continue
    const vyskyt = r.vyskyt
    const pevne = r.novy ? pr.parametre ?? {} : {}
    if (g.rozmiestnenie) {
      const roz = g.rozmiestnenie
      novy = zmenVyskyt(r.konfig, id, vyskyt, (v) => {
        const z = sRozmiestnenim(v, k.miestnosti)
        return { ...z, parametre: { ...z.parametre, ...pevne }, rozmiestnenie: sKusmi(r.novy ? bezKusov() : z.rozmiestnenie, roz) }
      })
      pridane.push({ volba: g.volba, vyskyt, kody: g.kody, rozmiestnenie: roz })
    } else if (g.plochy) {
      const plochy = g.plochy
      novy = zmenVyskyt(r.konfig, id, vyskyt, (v) => ({ ...v, parametre: { ...v.parametre, ...pevne }, vlastne: null, plochy: [...new Set([...(v.plochy ?? []), ...plochy])].sort() }))
      pridane.push({ volba: g.volba, vyskyt, kody: g.kody, plochy })
    } else {
      novy = pridajMiestnosti(k.definicia, r.konfig, id, vyskyt, g.kody).konfig
      pridane.push({ volba: g.volba, vyskyt, kody: g.kody })
    }
  }
  return { konfig: novy, pridane }
}

/**
 * Kusy skupiny prepojenia do veci bez kariet: výskyt, ktorého voľby sa zhodujú s `parametre` (voľba z mapovania a pevné
 * parametre), dostane kusy; inak nový výskyt s nimi (zapnutá vec bez opakovania s inými voľbami = null – nepridá sa).
 */
function vecPodlaPrepojenia(k: KontextAkcie, konfig: KonfigModulu, dl: Dlazdica, parametre: Readonly<Record<Id, HodnotaParametra>>, kusy: Rozmiestnenie): { konfig: KonfigModulu; vyskyt: string } | null {
  const stav = konfig.dlazdice[dl.id]
  const zapnuta = stav !== undefined && jeZapnuta(konfig, dl.id)
  const hodnota = (v: Vyskyt, pid: Id) => {
    const p = dl.parametre.find((x) => x.id === pid)
    return Object.hasOwn(v.parametre, pid) ? v.parametre[pid] : p ? predvolenaHodnota(p) : undefined
  }
  const zhodny = zapnuta ? stav.vyskyty.find((v) => Object.entries(parametre).every(([pid, h]) => hodnota(v, pid) === h)) : undefined
  if (zhodny) {
    const z = sRozmiestnenim(zhodny, k.miestnosti)
    return { konfig: zmenVyskyt(konfig, dl.id, zhodny.id, () => ({ ...z, rozmiestnenie: sKusmi(z.rozmiestnenie, kusy) })), vyskyt: zhodny.id }
  }
  if (zapnuta && dl.opakovanie === null) return null
  const v = novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: !zapnuta })
  const vysledny: Vyskyt = { ...v, parametre: { ...v.parametre, ...parametre }, rozmiestnenie: sKusmi(bezKusov(), kusy) }
  return { konfig: sDlazdicou(konfig, dl.id, { zapnuta: true, vyskyty: zapnuta ? [...stav.vyskyty, vysledny] : [vysledny] }), vyskyt: vysledny.id }
}

/** Čo pás kroku pridal: za každú dlaždicu kroku s prepojením jej pridané skupiny (iba dlaždice, ktorým niečo pribudlo). */
export type PridaneZPrepojeniaKroku = { dlazdica: Id; pridane: PridaneZPrepojenia[] }[]

/**
 * Pás prepojenia za krok (U4, J-N1-4 – „Pridať predmety ako v Zdravotechnike“): `pridajPodlaPrepojenia` pre každú
 * dlaždicu kroku (aj v detailoch) s prepojením v poradí definície, jedna zmena volieb (jedno Vrátiť). Nič na pridanie
 * = tie isté voľby a `pridane: []`.
 */
export function pridajPodlaPrepojeniaKroku(k: KontextAkcie, konfig: KonfigModulu, krok: Id, ine?: Readonly<Record<string, ZdrojPrac>>): { konfig: KonfigModulu; pridane: PridaneZPrepojeniaKroku } {
  const kr = k.definicia.kroky.find((x) => x.id === krok)
  let novy = konfig
  const pridane: PridaneZPrepojeniaKroku = []
  for (const dl of kr ? [...kr.dlazdice, ...(kr.detaily?.dlazdice ?? [])] : []) {
    if (!dl.prepojenie) continue
    const r = pridajPodlaPrepojenia(k, novy, dl.id, ine)
    if (r.pridane.length === 0) continue
    novy = r.konfig
    pridane.push({ dlazdica: dl.id, pridane: r.pridane })
  }
  return { konfig: novy, pridane }
}

/** Prepínač hlavného riadku výskytu (`Vyskyt.hlavnyVypnuty` – „neráta sa, podlahu kupuje klient“): vypne / zapne. */
export function prepniHlavnyRiadok(konfig: KonfigModulu, id: Id, vyskyt: string): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => {
    const x = { ...v }
    if (x.hlavnyVypnuty === true) delete x.hlavnyVypnuty
    else x.hlavnyVypnuty = true
    return x
  })
}

/** Čip „Kde“ pri lištách: miestnosť do / z `Vyskyt.vynechane` (kódy zoradené; prázdne pole zanikne). */
export function prepniVynechanu(konfig: KonfigModulu, id: Id, vyskyt: string, kod: string): KonfigModulu {
  return zmenVyskyt(konfig, id, vyskyt, (v) => {
    const pred = v.vynechane ?? []
    const vynechane = pred.includes(kod) ? pred.filter((x) => x !== kod) : [...pred, kod].sort()
    const x: Vyskyt = { ...v, vynechane }
    if (vynechane.length === 0) delete x.vynechane
    return x
  })
}

/**
 * Vlastné percento rezervy výskytu (čip „vlastná“ s poľom %, `ParameterRezervy.vlastna`): kanonické číslo 0 – 100 na
 * presnosť množstva namiesto voľby; null = predvolená voľba (hodnota parametra zanikne). Neplatné číslo = bez zmeny.
 */
export function zvolRezervu(konfig: KonfigModulu, id: Id, vyskyt: string, parameter: Id, percento: Cislo | null): KonfigModulu {
  if (percento !== null && (!/^\d+(?:\.\d+)?$/.test(percento) || d(percento).gt(100))) return konfig
  return zmenVyskyt(konfig, id, vyskyt, (v) => {
    const parametre = { ...v.parametre }
    if (percento === null) delete parametre[parameter]
    else parametre[parameter] = naPresnost(percento, 'mnozstvo')
    return { ...v, parametre }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchly štart, odporúčanie, začať odznova, vlastná práca, rozpočet naživo
// ---------------------------------------------------------------------------------------------------------------

/**
 * Rýchly štart **iba pridáva** (R6, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.2 – `pridajZoStartu`): nové dlaždice
 * z výskytov štartu, zapnuté dlaždice zákazky ostávajú; vlastné voľby, práce a prepisy ostávajú. So zdrojmi v kontexte
 * (materiál 02): skupiny k prácam zákazky s odporúčaným variantom, „ku všetkým prácam“. Rozhranie ponúka štarty iba
 * v module bez výskytu – výsledok je tam rovnaký ako pri nahradení (vypnuté dlaždice si nechajú zapamätané výskyty).
 */
export function rychlyStart(k: KontextAkcie, konfig: KonfigModulu, start: Id): KonfigModulu {
  const s = k.definicia.rychleStarty.find((x) => x.id === start)
  return s ? pridajZoStartu(k.definicia, s, konfig, k.miestnosti, k.vypocet, k.noveId, k.zdroje, k.ine, k.obsah).konfig : konfig
}

/**
 * Doplnenie podľa zákazky (pás doplnenia, agent „doplň réžiu“ – J-N6-3): predvolený výskyt každej dlaždice, ktorú
 * zákazka podľa obsahu potrebuje a modul ju ešte nemá (`dlazdiceNaDoplnenie`), jednou zmenou volieb; iba pridáva. Bez
 * obsahu v kontexte alebo bez čoho doplniť = tie isté voľby a `pridane: []`.
 */
export function doplnPodlaZakazky(k: KontextAkcie, konfig: KonfigModulu): { konfig: KonfigModulu; pridane: Id[] } {
  const start = k.obsah === undefined ? null : startDoplnenia(k.definicia, konfig, k.obsah)
  if (start === null) return { konfig, pridane: [] }
  const r = pridajZoStartu(k.definicia, start, konfig, k.miestnosti, k.vypocet, k.noveId, k.zdroje, k.ine, k.obsah)
  return { konfig: r.konfig, pridane: r.pridane.map((x) => x.dlazdica) }
}

/**
 * Začať odznova: bez dlaždíc, vlastných volieb, vlastných prác a prepisov (miestnosti ostávajú). Revízia ostáva, iba
 * s `najnovsia` (kolo k24 b-B3 – upraviteľná verzia, rám pozná aktívnu podobu) prázdny konfigurátor prejde na najnovšiu;
 * Vrátiť vráti voľby aj pôvodnú podobu.
 */
export function zacatOdznova(konfig: KonfigModulu, najnovsia?: Uuid): KonfigModulu {
  return prazdnyKonfig(najnovsia ?? konfig.definiciaId)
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
  /**
   * „+ Vlastná položka“ vnútri editora veci: id výskytu, ktorému riadok patrí (zdroj `kusyVeci` = × jeho kusy);
   * dlaždica výskytu je `skupina` (riadok ide hneď za ňu)
   */
  vyskyt?: string
}

export type VysledokVlastnejPrace = { ok: true; konfig: KonfigModulu; dlazdica: Id } | { ok: false; pole: 'nazov' | 'cena' | 'mnozstvo'; chyba: string }

/**
 * „Pridať do kroku“: nová vlastná dlaždica (id `x-<uuid>`) s jedným zapnutým výskytom (miestnosti = všetky). Cena:
 * položka cenníka (snímka do volieb) alebo prepis pod id dlaždice (nákup z predaja); cena odlišná od cenníka = prepis.
 */
export function pridajVlastnuPracu(k: KontextAkcie, konfig: KonfigModulu, vstup: VstupVlastnejPrace, zaklad: { prirazka: Cislo; predajKatalogu: Cislo | null }): VysledokVlastnejPrace {
  const nazov = vstup.nazov.trim().slice(0, 500)
  // vlastná položka veci a „Vlastná položka“ kroku v definícii s vecami (03) – „položka“, inak „práca“ (01, 02)
  if (!nazov) return { ok: false, pole: 'nazov', chyba: vstup.vyskyt !== undefined || maVeci(k.definicia) ? 'Doplňte názov položky.' : 'Doplňte názov práce.' }
  if (vstup.katalog === null && (vstup.cena === null || !vRozsahu(vstup.cena, 'cena'))) return { ok: false, pole: 'cena', chyba: 'Doplňte cenu za jednotku.' }
  if (vstup.cena !== null && !vRozsahu(vstup.cena, 'cena')) return { ok: false, pole: 'cena', chyba: 'Cena nesmie byť záporná.' }
  const mnozstvo = vstup.mnozstvo ?? null
  if (mnozstvo !== null && !(vRozsahu(mnozstvo, 'mnozstvo') && d(mnozstvo).gt(0))) return { ok: false, pole: 'mnozstvo', chyba: 'Množstvo musí byť kladné číslo.' }
  const id = `x-${k.noveId()}`
  const v: VlastnaDlazdica = { id, krok: vstup.krok, nazov, mj: vstup.mj.trim().slice(0, 20) || 'ks', katalog: vstup.katalog?.id ?? null, mnozstvo: vstup.zdroj }
  // vlastná položka veci patrí výskytu a ide hneď za jeho dlaždicu
  const vec = vstup.vyskyt === undefined ? null : najdiVyskyt(konfig, vstup.vyskyt)
  const skupina = vstup.skupina ?? vec?.dlazdica
  if (skupina !== undefined) v.skupina = skupina
  if (vec) v.vyskyt = vec.vyskyt.id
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

/** Výsledok ✕ v rozpočte naživo: dlaždica a súčasť (pri zlúčenom riadku prvej časti) a pri zlúčenom riadku všetky časti. */
export type OdobratieRiadku = { konfig: KonfigModulu; dlazdica: Id | null; sucast: Id | null; casti?: { dlazdica: Id; sucast: Id | null }[] }

/**
 * ✕ v rozpočte naživo pri generovanom riadku (`konfigKluc` = `<výskyt>:hl` | `<výskyt>:<súčasť>`): hlavný riadok
 * odoberie výskyt (posledný vypne dlaždicu), súčasť vypne. Vráti aj dlaždicu a súčasť (text oznamu). Zlúčený riadok
 * (`k-<uuid>:<sekcia>` so `zlozenie` z generátora, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4, UKS 7): to isté za
 * každú časť – jedna zmena volieb, jedno Vrátiť; `casti` = odkiaľ sa riadok odobral (oznam „… – pri zásuvkách a vypínačoch“).
 * S definíciou (05, docs/KONFIGURATOR-PODLAHA.md §4.2): riadok **hlavnej súčasti** (`Sucast.hlavna` – podložka, lišty)
 * odoberie výskyt ako hlavný riadok; bez definície sa súčasť iba vypne (01 – 04).
 */
export function odoberRiadok(konfig: KonfigModulu, konfigKluc: string, zlozenie?: readonly CastRiadku[], definicia?: DefiniciaKonfiguratora): OdobratieRiadku {
  if (zlozenie !== undefined && zlozenie.length > 0 && konfigKluc.startsWith('k-')) {
    let novy = konfig
    const casti: { dlazdica: Id; sucast: Id | null }[] = []
    for (const c of zlozenie) {
      const r = odoberRiadok(novy, c.kluc, undefined, definicia)
      if (r.dlazdica === null) continue
      novy = r.konfig
      casti.push({ dlazdica: r.dlazdica, sucast: r.sucast })
    }
    return { konfig: novy, dlazdica: casti[0]?.dlazdica ?? null, sucast: casti[0]?.sucast ?? null, casti }
  }
  const i = konfigKluc.lastIndexOf(':')
  const najdeny = najdiVyskyt(konfig, konfigKluc.slice(0, i))
  if (!najdeny) return { konfig, dlazdica: null, sucast: null }
  const cast = konfigKluc.slice(i + 1)
  if (cast === 'hl') return { konfig: odoberVyskyt(konfig, najdeny.dlazdica, najdeny.vyskyt.id), dlazdica: najdeny.dlazdica, sucast: null }
  // hlavná súčasť nesie dlaždicu – jej ✕ odoberie výskyt (05)
  const hlavna = definicia !== undefined && najdiDlazdicu(definicia, najdeny.dlazdica)?.sucasti.find((s) => s.id === cast)?.hlavna === true
  if (hlavna) return { konfig: odoberVyskyt(konfig, najdeny.dlazdica, najdeny.vyskyt.id), dlazdica: najdeny.dlazdica, sucast: cast }
  return { konfig: prepniSucast(konfig, najdeny.dlazdica, najdeny.vyskyt.id, cast, false), dlazdica: najdeny.dlazdica, sucast: cast }
}

/** Prepis ceny pod kľúčom (alebo null). */
export function prepisCeny(konfig: Pick<KonfigModulu, 'prepisyCien'>, kluc: string): PrepisCeny | null {
  return konfig.prepisyCien[kluc] ?? null
}

// ---------------------------------------------------------------------------------------------------------------
// Veci – kusy po miestnostiach (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.2, §4.3)
// ---------------------------------------------------------------------------------------------------------------

/** Najviac kusov na jednom mieste (miestnosť alebo „Inde“) – ako schéma volieb. */
export const NAJVIAC_KUSOV = 9999

/** Kontext akcií nad kusmi: definícia (zdroj dlaždice) a miestnosti zákazky. */
export type KontextKusov = Pick<KontextAkcie, 'definicia' | 'miestnosti'>

/** Dlaždica definície je vec (zdroj `kusyVMiestnostiach`). */
/** Definícia má veci (kusy po miestnostiach) – texty vlastnej položky hovoria „položka“. */
function maVeci(definicia: DefiniciaKonfiguratora): boolean {
  return definicia.kroky.some((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((dl) => dl.mnozstvo.druh === 'kusyVMiestnostiach'))
}

function jeVec(k: Pick<KontextAkcie, 'definicia'>, id: Id): boolean {
  return najdiDlazdicu(k.definicia, id)?.mnozstvo.druh === 'kusyVMiestnostiach'
}

/** Výskyt veci smie ostať bez kusu: vec v mriežke (prázdny stĺpec, 04) alebo karta veci (J-N4-3). */
function ostavaBezKusu(definicia: DefiniciaKonfiguratora, id: Id): boolean {
  const dl = najdiDlazdicu(definicia, id)
  return jeVecVMriezke(definicia, id) || (dl !== null && jeKartaVeci(dl))
}

/** Pripočíta kusy na miesto (null = „Inde“) – celé, najviac `NAJVIAC_KUSOV`; počet ≤ 0 v miestnosti miesto zruší. */
function pripocitajKusy(r: Rozmiestnenie, kod: string | null, n: number): Rozmiestnenie {
  const nove = (x: Cislo) => Math.min(Math.max(d(x).toDecimalPlaces(0, D.ROUND_HALF_UP).toNumber() + n, 0), NAJVIAC_KUSOV)
  if (kod === null) return { miestnosti: { ...r.miestnosti }, inde: String(nove(r.inde)) }
  const miestnosti = { ...r.miestnosti }
  const pocet = nove(miestnosti[kod] ?? '0')
  if (pocet > 0) miestnosti[kod] = String(pocet)
  else delete miestnosti[kod]
  return { miestnosti, inde: r.inde }
}

/** Výskyt so zlúčenými zaniknutými miestnosťami a s rozmiestnením (bez neho žiadny kus). */
function sRozmiestnenim(v: Vyskyt, miestnosti: KontextAkcie['miestnosti']): Vyskyt & { rozmiestnenie: Rozmiestnenie } {
  const z = zlucZaniknute(v, miestnosti)
  return { ...z, rozmiestnenie: z.rozmiestnenie ?? BEZ_KUSOV }
}

/**
 * Ťuknutie na čip „Kde a koľko“: +1 kus v miestnosti (null = „Inde“), najviac 9 999; najprv zlúči kusy zaniknutých
 * miestností do „Inde“ (§4.3). Miestnosť, ktorá v zákazke nie je, a dlaždica, ktorá nie je vec, = bez zmeny.
 */
export function pridajKus(k: KontextKusov, konfig: KonfigModulu, id: Id, vyskyt: string, kod: string | null): KonfigModulu {
  if (!jeVec(k, id) || (kod !== null && !k.miestnosti.some((m) => m.kod === kod))) return konfig
  return zmenVyskyt(konfig, id, vyskyt, (v) => {
    const z = sRozmiestnenim(v, k.miestnosti)
    return { ...z, rozmiestnenie: pripocitajKus(z.rozmiestnenie, kod) }
  })
}

const pripocitajKus = (r: Rozmiestnenie, kod: string | null) => pripocitajKusy(r, kod, 1)

/** Čo „−“ odobralo: výskyt (bol ich viac), dlaždicu (vypla sa – výskyt si pamätá posledný kus) alebo nič. */
export type OdobratieKusu = 'vyskyt' | 'dlazdica' | null

/**
 * „−“ na čipe: −1 kus v miestnosti (null = „Inde“). Keby kusy výskytu klesli na 0: z viacerých výskytov sa výskyt
 * odoberie, posledný výskyt dlaždicu **vypne bez ubratia** (opätovné zapnutie vráti posledný kus) – `odobrate` pre
 * oznam s Vrátiť. Vec v mriežke: výskyt ostane bez kusu (prázdny stĺpec). Najprv zlúči zaniknuté miestnosti do
 * „Inde“. Miesto bez kusu = bez zmeny.
 */
export function uberKus(k: KontextKusov, konfig: KonfigModulu, id: Id, vyskyt: string, kod: string | null): { konfig: KonfigModulu; odobrate: OdobratieKusu } {
  const stav = konfig.dlazdice[id]
  const v = stav?.vyskyty.find((x) => x.id === vyskyt)
  if (!stav || !v || !jeVec(k, id)) return { konfig, odobrate: null }
  const z = sRozmiestnenim(v, k.miestnosti)
  const tu = kod === null ? z.rozmiestnenie.inde : (z.rozmiestnenie.miestnosti[kod] ?? '0')
  if (!d(tu).gt(0)) return { konfig, odobrate: null }
  // v mriežke posledný kus výskyt nezruší – stĺpec ostane prázdny (§4.3); karta veci ostane „zatiaľ nikde“ (J-N4-3)
  if (d(kusyVyskytu(z, k.miestnosti).spolu).lte(1) && !ostavaBezKusu(k.definicia, id)) {
    if (stav.vyskyty.length > 1) return { konfig: odoberVyskyt(konfig, id, vyskyt), odobrate: 'vyskyt' }
    return { konfig: sDlazdicou(konfig, id, { zapnuta: false, vyskyty: [z] }), odobrate: 'dlazdica' }
  }
  return { konfig: zmenVyskyt(konfig, id, vyskyt, () => ({ ...z, rozmiestnenie: pripocitajKusy(z.rozmiestnenie, kod, -1) })), odobrate: null }
}

/**
 * „Do každej miestnosti s oknom · 4“: do výskytu pridá kusy návrhu v každej miestnosti návrhu, ktorá ešte nemá kus
 * v **žiadnom** výskyte dlaždice (`zvysokNavrhu`; prázdny zvyšok = návrh je splnený, bez zmeny). Najprv zlúči
 * zaniknuté miestnosti do „Inde“. Vec s voľbou podľa plochy (J-N2-2, s `vypocet` a `noveId` v kontexte): miestnosti
 * iného pásma, než je voľba výskytu, idú do výskytu s voľbou ich pásma (zhodný v ostatných voľbách, inak nový) – jedna
 * zmena volieb.
 */
export function rozmiestniPodlaNavrhu(k: KontextKusov & Partial<Pick<KontextAkcie, 'vypocet' | 'noveId'>>, konfig: KonfigModulu, id: Id, vyskyt: string): KonfigModulu {
  const dl = najdiDlazdicu(k.definicia, id)
  if (!dl || dl.mnozstvo.druh !== 'kusyVMiestnostiach') return konfig
  const zvysok = Object.entries(zvysokNavrhu(dl, konfig, k.miestnosti))
  if (zvysok.length === 0) return konfig
  const plocha = parameterPodlaPlochy(dl)
  const v0 = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  if (plocha !== null && v0 && k.vypocet !== undefined && k.noveId !== undefined) return rozmiestniPodlaPasiem({ ...k, vypocet: k.vypocet, noveId: k.noveId }, konfig, dl, v0, zvysok, plocha.id)
  return zmenVyskyt(konfig, id, vyskyt, (v) => {
    const z = sRozmiestnenim(v, k.miestnosti)
    let r = z.rozmiestnenie
    for (const [kod, n] of zvysok) r = pripocitajKusy(r, kod, Number(n))
    return { ...z, rozmiestnenie: r }
  })
}

/**
 * Návrh do výskytu veci s voľbou podľa plochy: skupiny pásiem zvyšku návrhu; skupina s voľbou výskytu (a miesta bez
 * rozmeru) do výskytu, ostatné do výskytu s ostatnými voľbami ako tento a voľbou pásma (inak nový – kópia parametrov
 * a stavu súčastí).
 */
function rozmiestniPodlaPasiem(k: KontextKusov & Pick<KontextAkcie, 'vypocet' | 'noveId'>, konfig: KonfigModulu, dl: Dlazdica, v0: Vyskyt, zvysok: [string, Cislo][], parameter: Id): KonfigModulu {
  const id = dl.id
  const vlastna = typeof v0.parametre[parameter] === 'string' ? (v0.parametre[parameter] as Id) : (predvolenaHodnota(dl.parametre.find((p) => p.id === parameter) as Dlazdica['parametre'][number]) as Id)
  let novy = konfig
  for (const g of skupinyPodlaPlochy(dl, zvysok.map(([kod, n]) => [kod, Number(n)]), k.miestnosti, k.vypocet, {}, vykonNaM3Modulu(k.definicia, konfig))) {
    const volba = g.volby[parameter] ?? vlastna
    const stav = novy.dlazdice[id] as KonfigModulu['dlazdice'][string]
    const ostatne = (v: Vyskyt) => Object.entries({ ...v0.parametre, [parameter]: volba }).every(([pid, h]) => v.parametre[pid] === h)
    const ciel = volba === vlastna ? stav.vyskyty.find((v) => v.id === v0.id) : stav.vyskyty.find(ostatne)
    if (ciel) {
      novy = zmenVyskyt(novy, id, ciel.id, (v) => {
        const z = sRozmiestnenim(v, k.miestnosti)
        let r = z.rozmiestnenie
        for (const [kod, n] of g.miesta) r = pripocitajKusy(r, kod, n)
        return { ...z, rozmiestnenie: r }
      })
      continue
    }
    let r = bezKusov()
    for (const [kod, n] of g.miesta) r = pripocitajKusy(r, kod, n)
    const kopia: Vyskyt = { ...v0, id: k.noveId(), parametre: { ...v0.parametre, [parameter]: volba }, rozmiestnenie: r }
    novy = sDlazdicou(novy, id, { ...stav, vyskyty: [...stav.vyskyty, kopia] })
  }
  return novy
}

/** Vstup „pridaj kusy“ (pravidlo agenta „pridaj 4 radiátory“, AI `navrhni_prace`). */
export type VstupKusov = {
  /** počet kusov: pri miestnostiach (aj návrhu) v každej, inak spolu v predvolenom mieste; predvolene 1 */
  kusy?: Cislo
  /** kódy miestností zákazky; `navrh` = miestnosti návrhu dlaždice; vynechané / prázdne = predvolené miesto */
  miestnosti?: readonly string[] | 'navrh'
  /** voľby parametrov výskytu (id parametra → hodnota); volajúci ich overí podľa definície */
  volby?: Readonly<Record<Id, HodnotaParametra>>
}

export type DovodKusov = 'neznamaDlazdica' | 'nieJeVec' | 'zlyPocet' | 'neznamaMiestnost' | 'bezNavrhu' | 'inaVolba'

export type VysledokKusov =
  | {
      ok: true
      konfig: KonfigModulu
      /** výskyt, do ktorého kusy prišli */
      vyskyt: string
      /** výskyt je nový (dlaždica sa zapla alebo pribudol ďalší výskyt s inými voľbami) */
      novyVyskyt: boolean
      /** kam koľko kusov pribudlo (null = „Inde“), v poradí miestností */
      pridane: { kod: string | null; kusy: Cislo }[]
      /**
       * voľba podľa plochy (J-N2-2): kusy miestností z iných pásiem v ďalších výskytoch (zhodný s doplnenou voľbou alebo
       * nový) – iba keď nejaké sú
       */
      dalsie?: { vyskyt: string; novyVyskyt: boolean; pridane: { kod: string | null; kusy: Cislo }[] }[]
    }
  | { ok: false; dovod: DovodKusov; kod?: string }

/**
 * Jadro pre „pridaj …“ (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.2, §8): kusy veci do zadaných miestností, podľa návrhu
 * alebo do predvoleného miesta. Zapnutá vec dostane kusy do existujúceho výskytu, ktorého voľby sa zhodujú so
 * zadanými (prvý taký); inak pri opakovaní nový výskyt s voľbami (ďalší výskyt), bez opakovania chyba `inaVolba`.
 * Vypnutá vec sa zapne s jedným novým výskytom (zapamätané výskyty nahradí – jedno Vrátiť ich vráti). Iba pridáva.
 * Vec s voľbou podľa plochy (`podlaPlochy`, J-N2-2), ktorú `volby` nezadali: miesta sa zoskupia podľa pásiem miestností
 * a každá skupina ide do výskytu so svojou voľbou (`dalsie`); predvolené miesto = prvá vhodná miestnosť.
 */
export function pridajKusy(k: KontextAkcie, konfig: KonfigModulu, id: Id, vstup: VstupKusov = {}): VysledokKusov {
  const dl = najdiDlazdicu(k.definicia, id)
  if (!dl) return { ok: false, dovod: 'neznamaDlazdica' }
  if (dl.mnozstvo.druh !== 'kusyVMiestnostiach') return { ok: false, dovod: 'nieJeVec' }
  const n = vstup.kusy === undefined ? 1 : Number(vstup.kusy)
  if (!Number.isInteger(n) || n < 1 || n > NAJVIAC_KUSOV) return { ok: false, dovod: 'zlyPocet' }
  const kody = new Set(k.miestnosti.map((m) => m.kod))
  let miesta: [string | null, number][] | null = null
  if (vstup.miestnosti === 'navrh') {
    const r = dl.navrhMnozstva === null ? [] : Object.entries(rozdelenieNavrhu(dl.navrhMnozstva, k.miestnosti))
    if (r.length === 0) return { ok: false, dovod: 'bezNavrhu' }
    miesta = r.map(([kod, x]) => [kod, Number(x) * n])
  } else if (vstup.miestnosti !== undefined && vstup.miestnosti.length > 0) {
    const zla = vstup.miestnosti.find((kod) => !kody.has(kod))
    if (zla !== undefined) return { ok: false, dovod: 'neznamaMiestnost', kod: zla }
    const poradie = new Map(k.miestnosti.map((m) => [m.kod, m.poradie]))
    miesta = [...new Set(vstup.miestnosti)].sort((a, b) => (poradie.get(a) as number) - (poradie.get(b) as number)).map((kod) => [kod, n])
  }
  const volby = vstup.volby ?? {}
  const plocha = parameterPodlaPlochy(dl)
  if (plocha === null || Object.hasOwn(volby, plocha.id)) return pridajKusySkupiny(k, konfig, dl, volby, miesta, n)
  const skupiny = skupinyPodlaPlochy(dl, miesta ?? [[miestoKusu(dl.mnozstvo.predvolene, k.miestnosti), n]], k.miestnosti, k.vypocet, volby, vykonNaM3Modulu(k.definicia, konfig))
  let novy = konfig
  const vysledky: Extract<VysledokKusov, { ok: true }>[] = []
  for (const [i, g] of skupiny.entries()) {
    const r = pridajKusySkupiny(k, novy, dl, { ...volby, ...g.volby }, g.miesta, n)
    if (!r.ok) {
      if (i === 0) return r
      continue
    }
    novy = r.konfig
    vysledky.push(r)
  }
  const [prvy, ...dalsie] = vysledky as [Extract<VysledokKusov, { ok: true }>, ...Extract<VysledokKusov, { ok: true }>[]]
  const out: Extract<VysledokKusov, { ok: true }> = { ...prvy, konfig: novy }
  if (dalsie.length > 0) out.dalsie = dalsie.map((x) => ({ vyskyt: x.vyskyt, novyVyskyt: x.novyVyskyt, pridane: x.pridane }))
  return out
}

/** Kusy do jedného výskytu (zhodný s voľbami alebo nový) – jadro `pridajKusy`; `miesta: null` = predvolené miesto. */
function pridajKusySkupiny(k: KontextAkcie, konfig: KonfigModulu, dl: Dlazdica, volby: Readonly<Record<Id, HodnotaParametra>>, vstupMiesta: [string | null, number][] | null, n: number): VysledokKusov {
  const id = dl.id
  let miesta = vstupMiesta
  const stav = konfig.dlazdice[id]
  const zapnuta = stav !== undefined && jeZapnuta(konfig, id)
  const hodnota = (v: Vyskyt, pid: Id) => {
    const p = dl.parametre.find((x) => x.id === pid)
    return Object.hasOwn(v.parametre, pid) ? v.parametre[pid] : p ? predvolenaHodnota(p) : undefined
  }
  const zhodny = zapnuta ? stav.vyskyty.find((v) => Object.entries(volby).every(([pid, h]) => hodnota(v, pid) === h)) : undefined
  if (zapnuta && !zhodny && dl.opakovanie === null) return { ok: false, dovod: 'inaVolba' }
  let ciel: Vyskyt
  if (zhodny) ciel = sRozmiestnenim(zhodny, k.miestnosti)
  else {
    const novy = novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: k.noveId(), prvy: !zapnuta })
    ciel = { ...novy, parametre: { ...novy.parametre, ...volby }, rozmiestnenie: BEZ_KUSOV }
    // predvolené miesto nového výskytu (ďalší výskyt do miestnosti, kde kus dlaždice ešte nie je)
    miesta ??= [[Object.keys((novy.rozmiestnenie as Rozmiestnenie).miestnosti)[0] ?? null, n]]
  }
  miesta ??= [[miestoKusu((dl.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>).predvolene, k.miestnosti), n]]
  let r = ciel.rozmiestnenie as Rozmiestnenie
  for (const [kod, x] of miesta) r = pripocitajKusy(r, kod, x)
  const vysledny: Vyskyt = { ...ciel, rozmiestnenie: r }
  const novyKonfig = zhodny
    ? zmenVyskyt(konfig, id, zhodny.id, () => vysledny)
    : sDlazdicou(konfig, id, { zapnuta: true, vyskyty: zapnuta ? [...stav.vyskyty, vysledny] : [vysledny] })
  return { ok: true, konfig: novyKonfig, vyskyt: vysledny.id, novyVyskyt: !zhodny, pridane: miesta.map(([kod, x]) => ({ kod, kusy: String(x) })) }
}

/**
 * Čip „Zmeniť na …“ (J-N2-5 zúžené, docs/KOLO-K17.md K9): všetky miestnosti výskytu patria do jedného iného pásma
 * (`navrhPodlaPlochy`) – výskyt dostane jeho voľbu. Inak bez zmeny.
 */
export function zmenPodlaPlochy(k: Pick<KontextAkcie, 'definicia' | 'miestnosti' | 'vypocet'>, konfig: KonfigModulu, id: Id, vyskyt: string): KonfigModulu {
  const dl = najdiDlazdicu(k.definicia, id)
  const v = konfig.dlazdice[id]?.vyskyty.find((x) => x.id === vyskyt)
  const navrh = dl && v ? navrhPodlaPlochy(dl, v, k.miestnosti, k.vypocet, vykonNaM3Modulu(k.definicia, konfig)) : null
  return navrh === null ? konfig : zvolParameter(konfig, id, vyskyt, navrh.parameter, navrh.volba)
}

// ---------------------------------------------------------------------------------------------------------------
// Mriežka miestností a zvyčajné počty (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.2)
// ---------------------------------------------------------------------------------------------------------------

/** Nastaví počet kusov na mieste presne na `n` (null = „Inde“). */
function nastavMiesto(r: Rozmiestnenie, kod: string | null, n: number): Rozmiestnenie {
  if (kod === null) return { miestnosti: { ...r.miestnosti }, inde: String(n) }
  const miestnosti = { ...r.miestnosti }
  if (n > 0) miestnosti[kod] = String(n)
  else delete miestnosti[kod]
  return { miestnosti, inde: r.inde }
}

/** Výsledok zmeny počtu v mriežke: voľby, výskyt (nový pri stĺpci bez výskytu) a čo sa odobralo (mimo mriežky). */
export type VysledokPoctu = { konfig: KonfigModulu; vyskyt: string | null; odobrate: OdobratieKusu }

/**
 * Počet kusov veci na mieste presne na `n` (0 – 9 999, celé; null = „Inde“) – bunka mriežky, napísané číslo, „+“ a „−“
 * (n ± 1), AI s cieľovým počtom. Najprv zlúči zaniknuté miestnosti do „Inde“. `vyskyt: null` = stĺpec bez výskytu:
 * zapne vec s novým výskytom s predvolenými voľbami (zapamätané výskyty vypnutej veci nahradí – ako `pridajKusy`);
 * 0 tam nič nemení. V mriežke výskyt pri 0 ostane; mimo mriežky klesnutie na 0 ako „−“ pri poslednom kuse (výskyt
 * odoberie, posledný vypne dlaždicu – `odobrate`). Miestnosť, ktorá v zákazke nie je, neznámy výskyt a dlaždica, ktorá
 * nie je vec, = bez zmeny.
 */
export function nastavKusyVMiestnosti(k: KontextAkcie, konfig: KonfigModulu, id: Id, vyskyt: string | null, kod: string | null, n: number): VysledokPoctu {
  const bez: VysledokPoctu = { konfig, vyskyt, odobrate: null }
  const dl = najdiDlazdicu(k.definicia, id)
  if (!dl || dl.mnozstvo.druh !== 'kusyVMiestnostiach' || !Number.isFinite(n)) return bez
  if (kod !== null && !k.miestnosti.some((m) => m.kod === kod)) return bez
  const pocet = Math.min(Math.max(Math.round(n), 0), NAJVIAC_KUSOV)
  const stav = konfig.dlazdice[id]
  const zapnuta = stav !== undefined && jeZapnuta(konfig, id)
  const existujuci = vyskyt === null || !zapnuta ? undefined : stav.vyskyty.find((v) => v.id === vyskyt)
  if (vyskyt !== null && zapnuta && !existujuci) return bez
  if (!existujuci) {
    // stĺpec bez výskytu: 0 nič nepridá
    if (pocet === 0) return { ...bez, vyskyt: null }
    const v = prazdnyVyskyt(k, dl, konfig, true)
    const vysledny: Vyskyt = { ...v, rozmiestnenie: nastavMiesto(v.rozmiestnenie as Rozmiestnenie, kod, pocet) }
    // voľba podľa plochy miestnosti nového výskytu (J-N2-2)
    nastavPodlaPlochy(dl, vysledny, kod, k.miestnosti, k.vypocet, true, vykonNaM3Modulu(k.definicia, konfig))
    return { konfig: sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [vysledny] }), vyskyt: vysledny.id, odobrate: null }
  }
  const z = sRozmiestnenim(existujuci, k.miestnosti)
  const vysledny: Vyskyt = { ...z, rozmiestnenie: nastavMiesto(z.rozmiestnenie, kod, pocet) }
  if (d(sucetKusov(vysledny)).isZero() && !ostavaBezKusu(k.definicia, id)) {
    // mimo mriežky ako „−“ pri poslednom kuse: výskyt sa odoberie, posledný dlaždicu vypne (pamätá si kusy)
    if ((stav as KonfigModulu['dlazdice'][string]).vyskyty.length > 1) return { konfig: odoberVyskyt(konfig, id, existujuci.id), vyskyt: null, odobrate: 'vyskyt' }
    return { konfig: sDlazdicou(konfig, id, { zapnuta: false, vyskyty: [z] }), vyskyt: existujuci.id, odobrate: 'dlazdica' }
  }
  return { konfig: zmenVyskyt(konfig, id, existujuci.id, () => vysledny), vyskyt: existujuci.id, odobrate: null }
}

/**
 * Voľba parametra stĺpca mriežky (`zvolParameter`); stĺpec bez výskytu (`vyskyt: null`) najprv dostane prázdny výskyt
 * – voľba sa zapamätá, kus nepribudne (zapamätané výskyty vypnutej veci nahradí). Vráti výskyt, ktorému voľba patrí.
 */
export function zvolParameterStlpca(k: KontextAkcie, konfig: KonfigModulu, id: Id, vyskyt: string | null, parameter: Id, hodnota: HodnotaParametra): { konfig: KonfigModulu; vyskyt: string | null } {
  if (vyskyt !== null) return { konfig: zvolParameter(konfig, id, vyskyt, parameter, hodnota), vyskyt }
  const dl = najdiDlazdicu(k.definicia, id)
  if (!dl || dl.mnozstvo.druh !== 'kusyVMiestnostiach') return { konfig, vyskyt: null }
  if (jeZapnuta(konfig, id)) {
    const prvy = (konfig.dlazdice[id] as KonfigModulu['dlazdice'][string]).vyskyty[0] as Vyskyt
    return { konfig: zvolParameter(konfig, id, prvy.id, parameter, hodnota), vyskyt: prvy.id }
  }
  const v = prazdnyVyskyt(k, dl, konfig, true)
  const novy = sDlazdicou(konfig, id, { zapnuta: true, vyskyty: [{ ...v, parametre: { ...v.parametre, [parameter]: hodnota } }] })
  return { konfig: novy, vyskyt: v.id }
}

/** Čo „Vyplniť zvyčajné počty“ pridalo: vec a kusy spolu (oznam „Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov“). */
export type VysledokZvycajnych = { konfig: KonfigModulu; pridane: { dlazdica: Id; vyskyt: string; kusy: Cislo }[] }

/**
 * „Vyplniť zvyčajné počty“ (a „Navrhnúť“ v riadku miestnosti – `kody` s jednou miestnosťou): do miestností `kody`
 * (predvolene prázdne riadky mriežky kroku – `prazdneMiestnosti`) pridá do **prvého** výskytu každej veci kroku so
 * zvyčajnými počtami jej zvyčajný počet; miestnosti s počtom 0 sa preskočia. Vec bez výskytu (aj vypnutá – zapamätané
 * výskyty nahradí, ako `nastavKusyVMiestnosti`) dostane nový výskyt; skrytá vec iba keď je zapnutá. Jedna zmena volieb,
 * jedno Vrátiť; nič na vyplnenie = tie isté voľby a `pridane: []`.
 */
export function vyplnZvycajne(k: KontextAkcie, konfig: KonfigModulu, krok: Id, kody?: readonly string[]): VysledokZvycajnych {
  const kr = k.definicia.kroky.find((x) => x.id === krok)
  if (!kr) return { konfig, pridane: [] }
  const ciele = kody ?? prazdneMiestnosti(k.definicia, konfig, krok, k.miestnosti)
  let novy = konfig
  const pridane: VysledokZvycajnych['pridane'] = []
  for (const dl of veciKroku(kr)) {
    const zapnuta = jeZapnuta(novy, dl.id)
    if (!dl.zvycajne || (dl.skryta === true && !zapnuta)) continue
    const rozdelenie = Object.entries(rozdelenieZvycajne(dl, k.miestnosti, ciele))
    if (rozdelenie.length === 0) continue
    const prvy = zapnuta ? sRozmiestnenim((novy.dlazdice[dl.id] as KonfigModulu['dlazdice'][string]).vyskyty[0] as Vyskyt, k.miestnosti) : (prazdnyVyskyt(k, dl, novy, true) as Vyskyt & { rozmiestnenie: Rozmiestnenie })
    let r = prvy.rozmiestnenie
    for (const [kod, n] of rozdelenie) r = pripocitajKusy(r, kod, Number(n))
    const v: Vyskyt = { ...prvy, rozmiestnenie: r }
    // nový výskyt: voľba podľa plochy prvej miestnosti (J-N2-2)
    if (!zapnuta) nastavPodlaPlochy(dl, v, (rozdelenie[0] as [string, Cislo])[0], k.miestnosti, k.vypocet, true, vykonNaM3Modulu(k.definicia, novy))
    novy = zapnuta ? zmenVyskyt(novy, dl.id, v.id, () => v) : sDlazdicou(novy, dl.id, { zapnuta: true, vyskyty: [v] })
    pridane.push({ dlazdica: dl.id, vyskyt: v.id, kusy: cislo(rozdelenie.reduce((s, [, n]) => s.plus(d(n)), d('0'))) })
  }
  return { konfig: novy, pridane }
}

/** Pole čísla pravidla súčasti v zákazke: množstvo na kus, deliteľ (kusy na každé N / m² v balení / dĺžka lišty), rezerva. */
export type PoleCislaSucasti = 'krat' | 'delitel' | 'rezerva'

/**
 * Deliteľ pravidla ráta kusy (celé 1 – 999, ako 04): `kusyDlazdic` so `zRiadkov` alebo nad dlaždicami so zdrojom kusov;
 * deliteľ plochy („jedno vystačí na 15 m²“) a dĺžky (`hlavne.delitel` – „lišta má 2,4 m“) smie byť desatinný.
 */
function delitelKusov(definicia: DefiniciaKonfiguratora, s: Pick<Dlazdica['sucasti'][number], 'mnozstvo'>): boolean {
  const m = s.mnozstvo
  if (m.druh !== 'kusyDlazdic') return false
  if (m.zRiadkov === true) return true
  const kusove = new Set<Dlazdica['mnozstvo']['druh']>(['kusy', 'kusyVMiestnostiach', 'vypinac'])
  return definicia.kroky.every((kr) => [...kr.dlazdice, ...(kr.detaily?.dlazdice ?? [])].every((dl) => !(dl.znacky ?? []).includes(m.znacka) || kusove.has(dl.mnozstvo.druh)))
}

/**
 * „4 m na kus“ / „1 na každé [5]“ v zákazke (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.3 R4): prepis čísla pravidla
 * upraviteľnej súčasti – `hlavne.krat` (kladné číslo na presnosť množstva) alebo `kusyDlazdic.delitel` (celé 1 – 999);
 * null alebo hodnota z definície = „pôvodné“ (prepis zanikne). Súčasť bez takého čísla, neupraviteľná a neplatné číslo
 * = bez zmeny. Bez `pole` si pole vyberie podľa pravidla (`krat`, inak deliteľ kusov dlaždíc – ako 04).
 *
 * 05 (docs/KONFIGURATOR-PODLAHA.md §4.2): `pole` vyberie číslo pravidla s viacerými číslami (lišty: `rezerva` 0 – 100 %
 * a `delitel` – dĺžka lišty); deliteľ plochy a dĺžky je kladné číslo do 999 na presnosť množstva (deliteľ kusov ostáva
 * celé 1 – 999).
 */
export function nastavCisloSucasti(
  k: Pick<KontextAkcie, 'definicia'>,
  konfig: KonfigModulu,
  id: Id,
  vyskyt: string,
  sucast: Id,
  hodnota: Cislo | null,
  vybrane?: PoleCislaSucasti,
): KonfigModulu {
  const s = najdiDlazdicu(k.definicia, id)?.sucasti.find((x) => x.id === sucast)
  if (!s?.upravitelna) return konfig
  const m = s.mnozstvo
  const pole: PoleCislaSucasti | null = vybrane ?? (m.druh === 'hlavne' && m.krat !== undefined ? 'krat' : m.druh === 'kusyDlazdic' && m.delitel !== undefined ? 'delitel' : null)
  const povodne = pole === null ? undefined : m.druh === 'hlavne' ? m[pole] : m.druh === 'kusyDlazdic' && pole === 'delitel' ? m.delitel : undefined
  if (pole === null || povodne === undefined) return konfig
  let nove: Cislo | null = null
  if (hodnota !== null) {
    if (!/^\d+(?:\.\d+)?$/.test(hodnota)) return konfig
    if (pole === 'krat') {
      if (!kladne(hodnota)) return konfig
      nove = naPresnost(hodnota, 'mnozstvo')
    } else if (pole === 'rezerva') {
      if (d(hodnota).gt(100)) return konfig
      nove = naPresnost(hodnota, 'mnozstvo')
    } else if (delitelKusov(k.definicia, s)) {
      if (!vRozsahu(hodnota, 'mnozstvo')) return konfig
      const n = d(hodnota).toDecimalPlaces(0, D.ROUND_HALF_UP)
      if (n.lt(1) || n.gt(999)) return konfig
      nove = cislo(n)
    } else {
      const n = naPresnost(hodnota, 'mnozstvo')
      if (!d(n).gt(0) || d(n).gt(999)) return konfig
      nove = n
    }
    if (d(nove).eq(d(povodne))) nove = null
  }
  return zmenVyskyt(konfig, id, vyskyt, (v) =>
    sSucastou(v, sucast, (st) => {
      const x: StavSucasti = { ...st }
      delete x[pole]
      if (nove !== null) x[pole] = nove
      return x
    }),
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Presun miest do iného výskytu (agent – „zmeň batériu v kúpeľni na podomietkovú“, kolo k18 R1)
// ---------------------------------------------------------------------------------------------------------------

/** Čo sa presúva: miestnosti (vec – všetky jej kusy v nich, inak kód miestnosti výskytu) a plochy práce. */
export type MiestaPresunu = { kody?: readonly string[]; plochy?: readonly string[] }

/** Kam: existujúci výskyt tej istej dlaždice, alebo nový – kópia výskytu s týmito parametrami navyše. */
export type CielPresunu = { vyskyt: string } | { parametre: Readonly<Record<Id, HodnotaParametra>> }

/**
 * Presun miest výskytu do iného výskytu tej istej dlaždice (agent „zmeň batériu v kúpeľni na podomietkovú“, „laminát
 * v obývačke zmeň na vinyl“, kolo k18 R1 – obrazovka ho robí dvoma klikmi: miesto preč tu, pridať tam). Vec: kusy
 * v miestnostiach `kody` (zaniknuté miestnosti sa najprv zlúčia do „Inde“) sa pripočítajú v cieli; výskyt
 * z miestností: kódy miestností (vlastné množstvo sa nepresúva); plochy práce: plochy `plochy`. Nový cieľ = kópia
 * výskytu (parametre, súčasti) s `parametre` navyše a **iba** s presunutými miestami, za ostatnými výskytmi. Zdroj, ktorý
 * po presune nemá nič, ostáva – odoberie ho volajúci, ak treba. Jedna zmena volieb; neznámy výskyt, neznámy cieľ alebo
 * nič na presun = tie isté voľby (`vyskyt: null`).
 */
export function presunDoVyskytu(
  k: Pick<KontextAkcie, 'miestnosti' | 'noveId'>,
  konfig: KonfigModulu,
  id: Id,
  z: string,
  miesta: MiestaPresunu,
  ciel: CielPresunu,
): { konfig: KonfigModulu; vyskyt: string | null } {
  const stav = konfig.dlazdice[id]
  const zdroj = stav?.vyskyty.find((v) => v.id === z)
  if (!stav || !zdroj) return { konfig, vyskyt: null }
  const kody = new Set(miesta.kody ?? [])
  const plochy = new Set(miesta.plochy ?? [])
  // čo z výskytu odíde: kusy po miestnostiach, kódy miestností, plochy
  const src = zdroj.rozmiestnenie ? sRozmiestnenim(zdroj, k.miestnosti) : zdroj
  const kusy = src.rozmiestnenie ? Object.entries(src.rozmiestnenie.miestnosti).filter(([kod, n]) => kody.has(kod) && d(n).gt(0)) : []
  const miestnosti = src.vlastne === null ? src.miestnosti.filter((kod) => kody.has(kod)) : []
  const ploch = (src.plochy ?? []).filter((p) => plochy.has(p))
  if (kusy.length + miestnosti.length + ploch.length === 0) return { konfig, vyskyt: null }
  const bez = (x: Vyskyt): Vyskyt => {
    const out: Vyskyt = { ...x, miestnosti: x.miestnosti.filter((kod) => !miestnosti.includes(kod)) }
    if (x.rozmiestnenie) out.rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(x.rozmiestnenie.miestnosti).filter(([kod]) => !kusy.some(([m]) => m === kod))), inde: x.rozmiestnenie.inde }
    if (x.plochy) {
      out.plochy = x.plochy.filter((p) => !ploch.includes(p))
      if (out.plochy.length === 0) delete out.plochy
    }
    return out
  }
  const s: (x: Vyskyt) => Vyskyt = (x) => {
    const zx = x.rozmiestnenie || kusy.length > 0 ? sRozmiestnenim(x, k.miestnosti) : x
    let r = zx.rozmiestnenie
    if (r) for (const [kod, n] of kusy) r = pripocitajKusy(r, kod, Number(n))
    const out: Vyskyt = { ...zx, vlastne: miestnosti.length > 0 ? null : zx.vlastne, miestnosti: [...zx.miestnosti, ...miestnosti.filter((kod) => !zx.miestnosti.includes(kod))] }
    if (r) out.rozmiestnenie = r
    if (ploch.length > 0) out.plochy = [...new Set([...(zx.plochy ?? []), ...ploch])].sort()
    return out
  }
  if ('vyskyt' in ciel) {
    const t = stav.vyskyty.find((v) => v.id === ciel.vyskyt)
    if (!t || t.id === z) return { konfig, vyskyt: null }
    return { konfig: sDlazdicou(konfig, id, { ...stav, vyskyty: stav.vyskyty.map((v) => (v.id === z ? bez(src) : v.id === t.id ? s(v) : v)) }), vyskyt: t.id }
  }
  const prazdna: Vyskyt = { ...src, id: k.noveId(), parametre: { ...src.parametre, ...ciel.parametre }, miestnosti: [], vlastne: null }
  if (src.rozmiestnenie) prazdna.rozmiestnenie = bezKusov()
  delete prazdna.plochy
  const kopia = s(prazdna)
  return { konfig: sDlazdicou(konfig, id, { ...stav, vyskyty: [...stav.vyskyty.map((v) => (v.id === z ? bez(src) : v)), kopia] }), vyskyt: kopia.id }
}
