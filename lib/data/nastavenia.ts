'use server'

/**
 * Nastavenia aplikácie (R20) – server actions obrazovky Správa → AI (a čítanie nastavení). **Iba rola Admin**:
 * Rozpočtár a Len na čítanie dostanú odpoveď `pristup` so zrozumiteľnou hláškou (`akciaAdmina`), nikdy chybu servera.
 *
 * Každý zápis overí vstup Zod schémou (lib/nastavenia/vstupy.ts), skontroluje súbežnú úpravu (`ocakavanaVerzia` =
 * verzia riadku nastavení, ktorú admin videl), zapíše AuditLog (entita `nastavenia`) a vráti čerstvé nastavenia.
 * Údaje firmy, logo a texty ponuky sú od kola k9 pri firmách (`lib/data/firmy.ts`).
 */
import { db } from '@/lib/db/klient'
import { ziskajTransport } from '@/lib/ai/klient'
import { MODELY } from '@/lib/ai/konfiguracia'
import { stavAiPre } from '@/lib/ai/prevadzka'
import type { StavAi } from '@/lib/ai/typy'
import { aiSchema, prvaChybaVstupu, type NastaveniaAplikacie, type VstupAi } from '@/lib/nastavenia/vstupy'
import { nacitajNastaveniaDb, prehladSpotrebyDb, ulozNastaveniaDb, type PrehladSpotreby, type ZmenyNastaveni } from './jadro/nastavenia'
import { chyba, type Odpoved } from './odpovede'
import { akciaAdmina } from './spolocne'

export type StavAiNastaveni = Pick<StavAi, 'stav' | 'sprava'> & {
  /** `claude` = kľúč ANTHROPIC_API_KEY je nastavený, `mock` = testovacie odpovede (E2E), `ziadny` = bez kľúča */
  pripojenie: 'claude' | 'mock' | 'ziadny'
  /** názov modelu z `.env` (ANTHROPIC_MODEL) – hodnota kľúča sa nikdy nevracia */
  model: string
}

export type UdajeObrazovkyNastaveni = { nastavenia: NastaveniaAplikacie; ai: StavAiNastaveni; spotreba: PrehladSpotreby }

/** Overí `ocakavanaVerzia` (celé kladné číslo). */
function platnaVerzia(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0
}

const ZLA_VERZIA = chyba('neplatne', 'Chýba verzia nastavení. Načítajte stránku znova.')

/** Uloží zmeny a vráti čerstvé nastavenia (v jednej transakcii). */
async function uloz(zmeny: ZmenyNastaveni, ktoId: string, verzia: number, operacia: string): Promise<Odpoved<{ nastavenia: NastaveniaAplikacie }>> {
  const nastavenia = await db().transaction(async (tx) => {
    await ulozNastaveniaDb(tx, zmeny, ktoId, verzia, operacia)
    return nacitajNastaveniaDb(tx)
  })
  return { ok: true, nastavenia }
}

async function stavAiAdmina(adminId: string): Promise<StavAiNastaveni> {
  const s = await stavAiPre(db(), adminId, null)
  const transport = ziskajTransport()
  return {
    stav: s.stav,
    sprava: s.sprava,
    pripojenie: transport === null ? 'ziadny' : transport.druh,
    model: MODELY[s.model]?.nazov ?? s.model,
  }
}

/** Všetko pre obrazovku Nastavenia: nastavenia, stav AI a spotreba (dnes, 30 dní). */
export async function udajeNastaveni(): Promise<Odpoved<UdajeObrazovkyNastaveni>> {
  return akciaAdmina(
    'udajeNastaveni',
    async (admin) => {
      const [nastavenia, ai, spotreba] = await Promise.all([nacitajNastaveniaDb(db()), stavAiAdmina(admin.id), prehladSpotrebyDb(db())])
      return { ok: true, nastavenia, ai, spotreba }
    },
    { obnovit: false },
  )
}

/** AI pre celú aplikáciu a denné limity na používateľa (prázdne = bez limitu). */
export async function ulozNastaveniaAi(vstup: VstupAi, ocakavanaVerzia: number): Promise<Odpoved<{ nastavenia: NastaveniaAplikacie; ai: StavAiNastaveni }>> {
  return akciaAdmina('ulozNastaveniaAi', async (admin) => {
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = aiSchema.safeParse(vstup)
    if (!v.success) return chyba('neplatne', prvaChybaVstupu(v.error))
    const ulozene = await uloz(
      { aiZapnute: v.data.zapnute, aiDennyLimitTokenov: v.data.limitTokenov, aiDennyLimitNakladovUsd: v.data.limitNakladovUsd },
      admin.id,
      ocakavanaVerzia,
      'nastavenia.ai',
    )
    if (!ulozene.ok) return ulozene
    return { ...ulozene, ai: await stavAiAdmina(admin.id) }
  })
}
