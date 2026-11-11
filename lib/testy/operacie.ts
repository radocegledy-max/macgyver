/**
 * Podklady pre testy operácií a obchodu (iba pre testy).
 */
import { vytvorVzorovuZakazku } from '@/lib/import'
import type { Rozpocet } from '@/lib/kalkulacia'

import { fixturaPrototypu, rozpocetZMapovania } from './data'
import { novaPolozka, novyModul, novyRozpocet } from './tvorba'

/** Rekurzívne zmrazí objekt – test tak zistí každú mutáciu vstupu (moduly sú v strict mode). */
export function zmraz<T>(x: T): T {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const v of Object.values(x)) zmraz(v)
  }
  return x
}

let vzor: Rozpocet | undefined

/** Vzorová zákazka (Excel + výmery a väzby Stavby), zmrazená. */
export function vzorovaZakazka(): Rozpocet {
  vzor ??= zmraz(vytvorVzorovuZakazku(rozpocetZMapovania()))
  return vzor
}

/** Fixtúra prototypu (r25 prerušená väzba, r42 pevná cena, r94 vlastná prirážka), zmrazená. */
export function fixturaZPrototypu(): Rozpocet {
  return zmraz(fixturaPrototypu(vzorovaZakazka()))
}

/**
 * Malý rozpočet: výmery a, b, c = a + b; modul m1 so sekciami s1 (p1, p2, p3), s2 (q1, naviazaná na „a“) a prázdnou s3;
 * modul m2 so sekciou t1 (x1). Zmrazený.
 */
export function malyRozpocet(): Rozpocet {
  return zmraz(
    novyRozpocet({
      vymery: [
        { kod: 'a', nazov: 'Výmera A', mj: 'm2', poradie: 1, hodnota: '10', vyraz: null },
        { kod: 'b', nazov: 'Výmera B', mj: 'm2', poradie: 2, hodnota: '5', vyraz: null },
        { kod: 'c', nazov: 'Výmera C', mj: 'm2', poradie: 3, hodnota: null, vyraz: 'a + b' },
      ],
      moduly: [
        novyModul({
          kod: 'm1',
          nazov: 'Modul 1',
          sekcie: [
            { id: 's1', nazov: 'Prvá', poradie: 1 },
            { id: 's2', nazov: 'Druhá', poradie: 2 },
            { id: 's3', nazov: 'Tretia', poradie: 3 },
          ],
          polozky: [
            novaPolozka({ id: 'p1', sekciaId: 's1', poradie: 1, predmet: 'P1' }),
            novaPolozka({ id: 'p2', sekciaId: 's1', poradie: 2, predmet: 'P2', nakupMj: null }),
            novaPolozka({ id: 'p3', sekciaId: 's1', poradie: 3, predmet: 'P3', rezim: 'fixed', pevnaCena: '15' }),
            novaPolozka({ id: 'q1', sekciaId: 's2', poradie: 4, predmet: 'Q1', vazba: 'a', mnozstvo: '10' }),
          ],
        }),
        novyModul({
          kod: 'm2',
          poradie: 2,
          nazov: 'Modul 2',
          skupina: 'interier',
          sekcie: [{ id: 't1', nazov: 'Jediná', poradie: 1 }],
          polozky: [novaPolozka({ id: 'x1', sekciaId: 't1', poradie: 1, predmet: 'X1' })],
        }),
      ],
    }),
  )
}
