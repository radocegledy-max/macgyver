/**
 * DPH a splátky (ANALYZA R3, R4).
 *
 * - základ = zaokrúhlený súčet bez DPH,
 * - suma s DPH = zaokrúhlené (nezaokrúhlený základ × (1 + sadzba)),
 * - DPH = suma s DPH − základ (doklad vždy sedí),
 * - prenesenie daňovej povinnosti → sadzba 0,
 * - firma, ktorá ponuku vystavuje, nie je platiteľ DPH (kolo k10) → sadzba 0 a prenesenie sa neuplatní.
 *
 * Splátky: každá okrem poslednej = zaokrúhlený (podiel × nezaokrúhlená suma s DPH), posledná = zaokrúhlená suma
 * s DPH − súčet predchádzajúcich. Ak súčet podielov nie je presne 1, je to chyba a posledná sa počíta ako ostatné.
 */
import type { Desatinne } from './desatinne'
import { centy, cislo, d, JEDNA, NULA, STO, zaokruhli } from './desatinne'
import { fcislo } from './format'
import type { Cislo, Platba, SumaDph, VysledokSplatok } from './typy'

/**
 * Sadzba, ktorá sa naozaj použije: pri prenesení daňovej povinnosti 0, u neplatiteľa DPH 0 (sadzba a prenesenie
 * uložené na verzii sa nemenia – keď zákazku znova vystavuje platiteľ, platia).
 */
export function efektivnaSadzba(sadzbaDph: Cislo, prenesenieDanovejPovinnosti: boolean, platitelDph = true): Cislo {
  return prenesenieDanovejPovinnosti || !platitelDph ? '0' : cislo(d(sadzbaDph))
}

/** DPH zo súčtu bez DPH (nezaokrúhleného). */
export function vypocitajDph(zakladPresny: Cislo | Desatinne, sadzbaDph: Cislo): SumaDph {
  const zaklad = d(zakladPresny)
  const sadzba = d(sadzbaDph)
  const sDphPresne = zaklad.times(JEDNA.plus(sadzba))
  const zakladZ = zaokruhli(zaklad)
  const sDph = zaokruhli(sDphPresne)
  return {
    zaklad: centy(zakladZ),
    dph: centy(sDph.minus(zakladZ)),
    sDph: centy(sDph),
    sDphPresne: cislo(sDphPresne),
    sadzba: cislo(sadzba),
  }
}

/** Rozpočíta sumu s DPH (nezaokrúhlenú) na splátky podľa podielov 0–1. */
export function vypocitajSplatky(platby: Platba[], sDphPresne: Cislo): VysledokSplatok {
  const celkom = d(sDphPresne)
  const celkomZ = zaokruhli(celkom)
  const sucetPodielov = platby.reduce((s, p) => s.plus(d(p.podiel)), NULA)
  const ok = sucetPodielov.eq(JEDNA)
  let doteraz = NULA
  const splatky = platby.map((p, i) => {
    const zvysok = ok && i === platby.length - 1
    const suma = zvysok ? celkomZ.minus(doteraz) : zaokruhli(celkom.times(d(p.podiel)))
    doteraz = doteraz.plus(suma)
    return { podiel: cislo(d(p.podiel)), udalost: p.udalost, suma: centy(suma), zvysok }
  })
  return {
    splatky,
    sucetPodielov: cislo(sucetPodielov),
    ok,
    // text 1 : 1 z dizajnu (Main.dc.html, platErrT)
    chyba: ok ? null : `Súčet splátok je ${fcislo(sucetPodielov.times(STO), 0, 2)} %, musí byť 100 %.`,
  }
}
