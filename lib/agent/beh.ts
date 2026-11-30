/**
 * Jeden beh príkazu panela Agent naraz (kolo k23 a-B5): dvojťuk na Spustiť, Enter alebo čip počas behu (aj pri pomalej
 * sieti – čakanie na server, skript, AI) príkaz nespustí druhýkrát. Stráž je mimo Reactu: druhý ťuk príde skôr, než sa
 * panel prekreslí s nečinným tlačidlom.
 */

export type StrazBehu = {
  /** príkaz práve beží */
  readonly bezi: boolean
  /** spustí `fn`, ak nič nebeží; true = spustil (a dobehol), false = beh už bol, ťuk sa zahodil */
  spusti: (fn: () => Promise<void>) => Promise<boolean>
}

/** Stráž behu; `onZmena` dostane true na začiatku a false na konci behu (aj po chybe) – stav tlačidla Spustiť. */
export function strazBehu(onZmena: (bezi: boolean) => void = () => {}): StrazBehu {
  let bezi = false
  return {
    get bezi() {
      return bezi
    },
    async spusti(fn) {
      if (bezi) return false
      bezi = true
      onZmena(true)
      try {
        await fn()
      } finally {
        bezi = false
        onZmena(false)
      }
      return true
    },
  }
}

/**
 * Po behu príkazu: pole sa vyprázdni a príkaz ide do vety výsledku iba vtedy, keď príkaz zákazku zmenil – v histórii je
 * nový krok (`pred` ≠ `po`, `Obchod.poslednyKrok`). Otázka čipmi, „Nič sa nezmenilo“ ani návrh AI pole nemenia (text sa
 * dá opraviť).
 */
export function poBehuPrikazu(pred: number | null, po: number | null): { vyprazdnit: boolean } {
  return { vyprazdnit: po !== pred }
}
