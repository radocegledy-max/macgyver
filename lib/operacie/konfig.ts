/**
 * Kanonický tvar volieb dynamického konfigurátora (`KonfigModulu`) a miestností: pevné poradie polí, kľúče záznamov
 * zoradené, čísla v kanonickom tvare. Ten istý objekt tak vyjde z operácie `konfig.nastav`, z databázy (jsonb poradie
 * kľúčov nezachová) aj z JSON – porovnanie (`rovnake`, `JSON.stringify`) nehlási zmenu tam, kde nie je.
 */
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import type {
  KonfigModulu,
  PrepisCeny,
  PrepisSpotreby,
  SnimkaCeny,
  StavSucasti,
  VlastnaDlazdica,
  VolbaCeny,
  VolbaZakazky,
  Vyskyt,
} from '@/lib/kalkulacia/konfigurator/typy'

import { kanonicke, kanonickeN } from './cisla'

/** Záznam so zoradenými kľúčmi a upravenými hodnotami. */
export function zoradenyZaznam<T, U>(zaznam: Readonly<Record<string, T>>, hodnota: (x: T) => U): Record<string, U> {
  const out: Record<string, U> = {}
  for (const k of Object.keys(zaznam).sort()) out[k] = hodnota(zaznam[k] as T)
  return out
}

function prepisSpotreby(p: PrepisSpotreby): PrepisSpotreby {
  const out: PrepisSpotreby = {}
  if (p.spotreba !== undefined) out.spotreba = kanonicke(p.spotreba)
  if (p.balenie !== undefined) out.balenie = kanonicke(p.balenie)
  return out
}

function stavSucasti(s: StavSucasti): StavSucasti {
  const out: StavSucasti = {}
  if (s.zapnuta !== undefined) out.zapnuta = s.zapnuta
  if (s.mnozstvo !== undefined) out.mnozstvo = kanonicke(s.mnozstvo)
  if (s.ako !== undefined) out.ako = zoradenyZaznam(s.ako, prepisSpotreby)
  // množstvo na kus a deliteľ v zákazke (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.4) – bez nich by ich operácia zahodila
  if (s.krat !== undefined) out.krat = kanonicke(s.krat)
  if (s.delitel !== undefined) out.delitel = kanonicke(s.delitel)
  // rezerva pravidla v zákazke (docs/KONFIGURATOR-PODLAHA.md §2.4)
  if (s.rezerva !== undefined) out.rezerva = kanonicke(s.rezerva)
  return out
}

export function normalizujVyskyt(v: Vyskyt): Vyskyt {
  const out: Vyskyt = {
    id: v.id,
    parametre: zoradenyZaznam(v.parametre, (x) => x),
    miestnosti: [...v.miestnosti],
    vlastne: kanonickeN(v.vlastne),
    kusy: kanonickeN(v.kusy),
    rozmer: v.rozmer && { dlzka: kanonicke(v.rozmer.dlzka), vyska: kanonicke(v.rozmer.vyska) },
    sucasti: zoradenyZaznam(v.sucasti, stavSucasti),
  }
  // kusy po miestnostiach (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.3) – kódy zoradené, počty kanonicky
  if (v.rozmiestnenie !== undefined) out.rozmiestnenie = { miestnosti: zoradenyZaznam(v.rozmiestnenie.miestnosti, kanonicke), inde: kanonicke(v.rozmiestnenie.inde) }
  // vypnutý hlavný riadok a vynechané miestnosti (docs/KONFIGURATOR-PODLAHA.md §2.4) – kódy zoradené, bez duplicít;
  // prázdne pole zanikne
  if (v.hlavnyVypnuty === true) out.hlavnyVypnuty = true
  if (v.vynechane !== undefined && v.vynechane.length > 0) out.vynechane = [...new Set(v.vynechane)].sort()
  // plochy práce iného konfigurátora (docs/KONFIGURATOR-SANITA.md J-N1-1) – id zoradené, bez duplicít; prázdne pole zanikne
  if (v.plochy !== undefined && v.plochy.length > 0) out.plochy = [...new Set(v.plochy)].sort()
  return out
}

function volbaZakazky(o: VolbaZakazky): VolbaZakazky {
  const zaklad = {
    id: o.id,
    nazov: o.nazov,
    kratko: o.kratko,
    nazovVRiadku: o.nazovVRiadku,
    neutralna: o.neutralna,
    znacky: [...o.znacky],
  }
  if ('percento' in o) return { ...zaklad, percento: kanonicke(o.percento) }
  if ('vyska' in o) return { ...zaklad, vyska: kanonickeN(o.vyska) }
  const cena: VolbaCeny = { ...zaklad, katalog: o.katalog, rozmer: o.rozmer && { a: kanonicke(o.rozmer.a), b: kanonicke(o.rozmer.b) } }
  // vlastný variant materiálu (spotreba a balenie)
  if (o.spotreba !== undefined) cena.spotreba = kanonicke(o.spotreba)
  if (o.balenie !== undefined) cena.balenie = kanonicke(o.balenie)
  return cena
}

function vlastnaDlazdica(x: VlastnaDlazdica): VlastnaDlazdica {
  const out: VlastnaDlazdica = {
    id: x.id,
    krok: x.krok,
    nazov: x.nazov,
    mj: x.mj,
    katalog: x.katalog,
    mnozstvo: typeof x.mnozstvo === 'string' ? x.mnozstvo : { velicina: x.mnozstvo.velicina },
  }
  if (x.skupina !== undefined) out.skupina = x.skupina
  if (x.vyskyt !== undefined) out.vyskyt = x.vyskyt
  return out
}

function prepis(p: PrepisCeny): PrepisCeny {
  return { predajMj: kanonicke(p.predajMj), nakupMj: kanonickeN(p.nakupMj) }
}

function snimka(c: SnimkaCeny): SnimkaCeny {
  const out: SnimkaCeny = {
    nakupMj: kanonickeN(c.nakupMj),
    cennikovaCena: kanonickeN(c.cennikovaCena),
    rabat: kanonickeN(c.rabat),
    platnostOd: c.platnostOd,
    priklad: c.priklad,
  }
  // predaj položky s vlastnou cenou (definícia s `predajZCennika`)
  if (c.predaj !== undefined) out.predaj = kanonicke(c.predaj)
  if (c.nazov !== undefined) out.nazov = c.nazov
  // údaje položky cenníka (definícia s `udajeDoRiadku`) – kľúče zoradené
  if (c.udaje !== undefined) out.udaje = zoradenyZaznam(c.udaje, (x) => x)
  return out
}

/** Voľby modulu v kanonickom tvare (nový objekt; vstup sa nemení). */
export function normalizujKonfig(k: KonfigModulu): KonfigModulu {
  const out: KonfigModulu = {
    definiciaId: k.definiciaId,
    dlazdice: zoradenyZaznam(k.dlazdice, (s) => ({ zapnuta: s.zapnuta, vyskyty: s.vyskyty.map(normalizujVyskyt) })),
    vlastneVolby: zoradenyZaznam(k.vlastneVolby, (vs) => vs.map(volbaZakazky)),
    vlastneDlazdice: k.vlastneDlazdice.map(vlastnaDlazdica),
    prepisyCien: zoradenyZaznam(k.prepisyCien, prepis),
    ceny: zoradenyZaznam(k.ceny, snimka),
  }
  // W na m³ zákazky (kolo k25 R7) – iba keď je zadaný (voľby bez neho ostávajú bajtovo rovnaké)
  if (k.vykonNaM3 !== undefined) out.vykonNaM3 = kanonicke(k.vykonNaM3)
  return out
}

/** Miestnosť v kanonickom tvare (pevné poradie polí, kanonické čísla, kópia značiek). */
export function normalizujMiestnost(m: Miestnost): Miestnost {
  return {
    kod: m.kod,
    nazov: m.nazov,
    poradie: m.poradie,
    dlzka: kanonickeN(m.dlzka),
    sirka: kanonickeN(m.sirka),
    vyska: kanonickeN(m.vyska),
    dvere: m.dvere,
    okna: m.okna,
    znacky: [...m.znacky],
  }
}

/** Konštanty výpočtu plôch v kanonickom tvare. */
export function normalizujVypocet(v: VypocetMiestnosti): VypocetMiestnosti {
  return {
    plochaDveri: kanonicke(v.plochaDveri),
    plochaOkna: kanonicke(v.plochaOkna),
    sirkaDveri: kanonicke(v.sirkaDveri),
    vyskaDveri: kanonicke(v.vyskaDveri),
    vyskaMiestnosti: kanonicke(v.vyskaMiestnosti),
  }
}
