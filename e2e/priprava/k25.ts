import { randomUUID } from 'node:crypto'
import { inArray } from 'drizzle-orm'
import { vlozCenuDb, zalozPolozkuCennikaDb, type KontextZapisu } from '../../lib/data/sprava/cennik.ts'
import { ulozDefiniciuDb } from '../../lib/data/sprava/definicie.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { katalogPolozka } from '../../lib/db/schema/katalog.ts'
import { nastavenieModulu } from '../../lib/db/schema/sprava.ts'
import type { KonfigModulu, Vyskyt } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { polozkaCennikaSchema } from '../../lib/sprava/vstupy.ts'
import { CENY_K25, definiciaK25Kurenie, definiciaK25Material, definiciaK25Prace, KATALOG_K25 } from '../../lib/testy/jadro-k25.ts'
import { vratDefinicie, type ZruseneDefinicie } from '../../lib/db/testy/bez-definicie.ts'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './k7.ts'
import { rychlyStart02 } from './k13-skladanie.ts'

/**
 * Príprava E2E kola k25 (docs/KOLO-K25.md R3 – R7) – testovacie definície `lib/testy/jadro-k25.ts` ako nové revízie
 * 01 / 02 / 03 v testovacej DB (seed definície v kóde sa nemenia):
 *
 * ```ts
 * let obnov: (() => Promise<void>) | null = null
 * test.beforeAll(async () => { obnov = await pripravDefinicieK25() })   // položky cenníka k25, revízie 01 – 03
 * test.afterAll(async () => { await obnov?.() })                        // ukazovatele späť na pôvodné revízie
 * const id = await zakazkaK25(nazov, { hrubka: '10' })                   // obývačka 5 × 4 m, poter, SDK, materiál, radiátor
 * ```
 *
 * Položky cenníka majú pevné id `k25(n)` a ceny podľa ukážky (poter 3,3333 € bez DPH, rabat 10 % …). Ukladá sa tou
 * istou cestou ako editor Správy (`ulozDefiniciuDb` – overenie na serveri, nová revízia).
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k25' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

const KONTEXT: KontextZapisu = { ktoId: null, zdroj: 'rucne', operacia: 'e2e.k25' }

/** Konfigurátor a MJ položky cenníka k25. */
const MIESTO: Readonly<Record<keyof typeof KATALOG_K25, { modulKod: string; mj: string }>> = {
  estrich: { modulKod: 'stavba-material', mj: 'vrece' },
  nivelacka: { modulKod: 'stavba-material', mj: 'vrece' },
  ud: { modulKod: 'stavba-material', mj: 'bm' },
  paska: { modulKod: 'stavba-material', mj: 'rol' },
  cd: { modulKod: 'stavba-material', mj: 'bm' },
  zaves: { modulKod: 'stavba-material', mj: 'ks' },
  platna: { modulKod: 'stavba-material', mj: 'platňa' },
  r700: { modulKod: 'zdravotechnika', mj: 'ks' },
  r1000: { modulKod: 'zdravotechnika', mj: 'ks' },
  r1400: { modulKod: 'zdravotechnika', mj: 'ks' },
  r2000: { modulKod: 'zdravotechnika', mj: 'ks' },
  pracaPoter: { modulKod: 'stavba-praca', mj: 'm²' },
  pracaNivelacia: { modulKod: 'stavba-praca', mj: 'm²' },
  pracaSdk: { modulKod: 'stavba-praca', mj: 'm²' },
}

const KODY = ['stavba-praca', 'stavba-material', 'zdravotechnika'] as const

/**
 * Založí chýbajúce položky cenníka k25 s cenami a uloží testovacie definície 01, 02, 03 ako nové revízie. Vráti funkciu,
 * ktorá vráti ukazovatele aktívnych definícií na pôvodné revízie (nové revízie ostanú – zákazky na nich sú pripnuté).
 */
export async function pripravDefinicieK25(): Promise<() => Promise<void>> {
  const povodne = await sDatabazou((databaza) =>
    databaza.transaction(async (tx) => {
      const pred = await tx.select({ modulKod: nastavenieModulu.modulKod, definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(inArray(nastavenieModulu.modulKod, [...KODY]))
      const ids = Object.values(KATALOG_K25)
      const su = new Set((await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(inArray(katalogPolozka.id, ids))).map((r) => r.id))
      for (const [kluc, id] of Object.entries(KATALOG_K25) as [keyof typeof KATALOG_K25, string][]) {
        if (su.has(id)) continue
        const c = CENY_K25[kluc]
        const m = MIESTO[kluc]
        await zalozPolozkuCennikaDb(tx, polozkaCennikaSchema.parse({ nazov: c.nazov, mj: m.mj, modulKod: m.modulKod, sekcia: 'K25' }), KONTEXT, id)
        await vlozCenuDb(tx, id, { nakupMj: c.nakup, cennikovaCena: c.cennik, rabat: c.rabat, platnostOd: '2026-01-01', zdrojPopis: 'E2E k25', dodavatelId: null }, KONTEXT, 'rucne')
      }
      // 01 pred 02 – materiál overuje odkazy na práce aktívnej definície 01
      await ulozDefiniciuDb(tx, 'stavba-praca', definiciaK25Prace(), KONTEXT)
      await ulozDefiniciuDb(tx, 'stavba-material', definiciaK25Material(), KONTEXT)
      await ulozDefiniciuDb(tx, 'zdravotechnika', definiciaK25Kurenie(), KONTEXT)
      return pred.flatMap((r) => (r.definiciaId === null ? [] : [{ modulKod: r.modulKod, definiciaId: r.definiciaId }])) as ZruseneDefinicie
    }),
  )
  return () => sDatabazou((databaza) => vratDefinicie(databaza, povodne))
}

/** Obývačka 5 × 4 × 2,6 m s oknom a dverami (kód m1 – `zalozZakazkuSMiestnostami`). */
const OBYVACKA: MiestnostE2e = { nazov: 'Obývačka', dlzka: '5', sirka: '4', vyska: '2.6', dvere: 1, okna: 1, znacky: ['izba'] }

const vyskyt = (x: Partial<Vyskyt>): Vyskyt => ({ id: randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

/**
 * Zákazka kola k25: obývačka, 01 s Poterom (hrúbka `hrubka`, predvolene 5 cm) a SDK stropom, 02 „Materiál ku všetkým
 * prácam“, 03 s radiátorom v obývačke (typ `typ`, predvolene 22 600 × 1400). Vráti id zákazky.
 */
export async function zakazkaK25(nazov: string, { hrubka = '5', typ = 'r1400' }: { hrubka?: string; typ?: string } = {}): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, [OBYVACKA], [...KODY])
  await nastavVolbyModulu(id, 'stavba-praca', (k): KonfigModulu => ({
    ...k,
    dlazdice: {
      poter: { zapnuta: true, vyskyty: [vyskyt({ miestnosti: ['m1'], parametre: { hrubka } })] },
      sdk: { zapnuta: true, vyskyty: [vyskyt({ miestnosti: ['m1'] })] },
    },
  }))
  // materiál so stavom zdroja 01 (rýchly štart „Materiál ku všetkým prácam“)
  await rychlyStart02(id, 'vsetko')
  await nastavVolbyModulu(id, 'zdravotechnika', (k): KonfigModulu => ({
    ...k,
    dlazdice: { radiator: { zapnuta: true, vyskyty: [vyskyt({ parametre: { typ }, rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })] } },
  }))
  return id
}
