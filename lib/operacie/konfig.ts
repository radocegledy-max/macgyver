/**
 * Kanonický tvar volieb dynamického konfigurátora (`KonfigModulu`) a miestností: pevné poradie polí, kľúče záznamov
 * zoradené, čísla v kanonickom tvare. Ten istý objekt tak vyjde z operácie `konfig.nastav`, z databázy (jsonb poradie
 * kľúčov nezachová) aj z JSON – porovnanie (`rovnake`, `JSON.stringify`) nehlási zmenu tam, kde nie je.
 */
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import type {
  KonfigModulu,
  PrepisCeny,
  SnimkaCeny,
  StavSucasti,
  VlastnaDlazdica,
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

function stavSucasti(s: StavSucasti): StavSucasti {
  const out: StavSucasti = {}
  if (s.zapnuta !== undefined) out.zapnuta = s.zapnuta
  if (s.mnozstvo !== undefined) out.mnozstvo = kanonicke(s.mnozstvo)
  return out
}

export function normalizujVyskyt(v: Vyskyt): Vyskyt {
  return {
    id: v.id,
    parametre: zoradenyZaznam(v.parametre, (x) => x),
    miestnosti: [...v.miestnosti],
    vlastne: kanonickeN(v.vlastne),
    kusy: kanonickeN(v.kusy),
    rozmer: v.rozmer && { dlzka: kanonicke(v.rozmer.dlzka), vyska: kanonicke(v.rozmer.vyska) },
    sucasti: zoradenyZaznam(v.sucasti, stavSucasti),
  }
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
  return { ...zaklad, katalog: o.katalog, rozmer: o.rozmer && { a: kanonicke(o.rozmer.a), b: kanonicke(o.rozmer.b) } }
}

function vlastnaDlazdica(x: VlastnaDlazdica): VlastnaDlazdica {
  return {
    id: x.id,
    krok: x.krok,
    nazov: x.nazov,
    mj: x.mj,
    katalog: x.katalog,
    mnozstvo: typeof x.mnozstvo === 'string' ? x.mnozstvo : { velicina: x.mnozstvo.velicina },
  }
}

function prepis(p: PrepisCeny): PrepisCeny {
  return { predajMj: kanonicke(p.predajMj), nakupMj: kanonickeN(p.nakupMj) }
}

function snimka(c: SnimkaCeny): SnimkaCeny {
  return {
    nakupMj: kanonickeN(c.nakupMj),
    cennikovaCena: kanonickeN(c.cennikovaCena),
    rabat: kanonickeN(c.rabat),
    platnostOd: c.platnostOd,
    priklad: c.priklad,
  }
}

/** Voľby modulu v kanonickom tvare (nový objekt; vstup sa nemení). */
export function normalizujKonfig(k: KonfigModulu): KonfigModulu {
  return {
    definiciaId: k.definiciaId,
    dlazdice: zoradenyZaznam(k.dlazdice, (s) => ({ zapnuta: s.zapnuta, vyskyty: s.vyskyty.map(normalizujVyskyt) })),
    vlastneVolby: zoradenyZaznam(k.vlastneVolby, (vs) => vs.map(volbaZakazky)),
    vlastneDlazdice: k.vlastneDlazdice.map(vlastnaDlazdica),
    prepisyCien: zoradenyZaznam(k.prepisyCien, prepis),
    ceny: zoradenyZaznam(k.ceny, snimka),
  }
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
