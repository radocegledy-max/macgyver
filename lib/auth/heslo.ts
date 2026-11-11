import { randomInt } from 'node:crypto'

/**
 * Dočasné heslo pre nového používateľa a po resete adminom.
 * 16 znakov z abecedy bez zameniteľných znakov (0/O, 1/l/I) v skupinách po štyroch
 * (≈ 92 bitov náhodnosti), napr. `k7Rm-Xp4t-Qa9z-Hd3W`. Používateľ ho musí pri prvom prihlásení zmeniť.
 */
const ABECEDA = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function vygenerujDocasneHeslo(): string {
  const skupiny: string[] = []
  for (let s = 0; s < 4; s++) {
    let skupina = ''
    // randomInt je kryptograficky bezpečné a bez skreslenia modulom
    for (let i = 0; i < 4; i++) skupina += ABECEDA[randomInt(ABECEDA.length)]
    skupiny.push(skupina)
  }
  return skupiny.join('-')
}
