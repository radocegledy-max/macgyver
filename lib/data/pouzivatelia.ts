'use server'

/**
 * Používatelia (R20) – server actions obrazovky /nastavenia/pouzivatelia. **Iba rola Admin** (`akciaAdmina`):
 * ostatní dostanú `pristup` so zrozumiteľnou hláškou. Samotné operácie robí plugin admin Better Auth cez
 * `lib/auth/sprava.ts` (tá oprávnenie overí znova); tu sa pridá AuditLog (entita `pouzivatel`, bez hesiel) a čerstvý
 * zoznam pre obrazovku.
 *
 * Dočasné heslo (založenie, reset) sa vráti **iba raz** v odpovedi akcie – nikde sa neukladá ani nezapisuje do logu.
 * Poistky: vlastný účet admin nedeaktivuje ani si neresetuje heslo, rolu admina si odoberie iba pri inom aktívnom
 * adminovi (sprava.ts + trigger `strazit_admina`).
 */
import { asc, eq } from 'drizzle-orm'
import { z } from '@/lib/zod'
import { ROLY, type Rola } from '@/lib/auth/role'
import {
  aktivujPouzivatela,
  ChybaSpravyPouzivatelov,
  deaktivujPouzivatela,
  resetujHeslo,
  zalozPouzivatela,
  zmenRolu,
} from '@/lib/auth/sprava'
import { ChybaPristupu } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { pouzivatel } from '@/lib/db/schema'
import { zapisAudit, type ZaznamAuditu } from './jadro/audit'
import { chyba, IBA_ADMIN, type ChybaOdpovede, type Odpoved } from './odpovede'
import { akciaAdmina } from './spolocne'

export type PouzivatelVSprave = {
  id: string
  meno: string
  email: string
  rola: Rola
  aktivny: boolean
  dvojfaktor: boolean
  /** ešte sa neprihlásil s vlastným heslom (dočasné heslo po založení alebo resete) */
  musiZmenitHeslo: boolean
  /** ISO 8601 */
  vytvorene: string
  /** ISO 8601; null = neznáme (ešte sa neprihlásil alebo pred migráciou 0005) */
  poslednePrihlasenie: string | null
  /** prihlásený admin */
  ja: boolean
}

type Zoznam = { pouzivatelia: PouzivatelVSprave[] }

/** Chyby správy používateľov → odpoveď (sprava.ts hádže výnimky so slovenskou hláškou). */
function prelozChybu(e: unknown): ChybaOdpovede | null {
  if (e instanceof ChybaSpravyPouzivatelov) return chyba('neplatne', e.message)
  if (e instanceof ChybaPristupu) return IBA_ADMIN
  if (e instanceof z.ZodError) return chyba('neexistuje', 'Používateľ neexistuje.')
  return null
}

async function zoznam(jaId: string): Promise<PouzivatelVSprave[]> {
  const riadky = await db().select().from(pouzivatel).orderBy(asc(pouzivatel.name))
  return riadky
    .map((p) => ({
      id: p.id,
      meno: p.name,
      email: p.email,
      rola: (ROLY as readonly string[]).includes(p.role) ? (p.role as Rola) : 'citatel',
      aktivny: !p.banned,
      dvojfaktor: p.twoFactorEnabled,
      musiZmenitHeslo: p.musiZmenitHeslo,
      vytvorene: p.createdAt.toISOString(),
      poslednePrihlasenie: p.poslednePrihlasenie?.toISOString() ?? null,
      ja: p.id === jaId,
    }))
    .sort((a, b) => Number(b.aktivny) - Number(a.aktivny) || a.meno.localeCompare(b.meno, 'sk') || a.email.localeCompare(b.email))
}

async function riadok(id: string) {
  const [p] = await db().select().from(pouzivatel).where(eq(pouzivatel.id, id))
  return p
}

function zaznam(ktoId: string, id: string, operacia: string, pole: string | null, stara: unknown, nova: unknown): ZaznamAuditu {
  return {
    ktoId,
    zakazkaId: null,
    verziaId: null,
    entita: 'pouzivatel',
    entitaId: id,
    pole,
    staraHodnota: stara,
    novaHodnota: nova,
    zdroj: 'rucne',
    operacia,
  }
}

const NEEXISTUJE = chyba('neexistuje', 'Používateľ neexistuje. Načítajte stránku znova.')

/** Zoznam používateľov (meno, e-mail, rola, stav, 2FA, posledné prihlásenie). */
export async function zoznamPouzivatelov(): Promise<Odpoved<Zoznam>> {
  return akciaAdmina('zoznamPouzivatelov', async (admin) => ({ ok: true, pouzivatelia: await zoznam(admin.id) }), { obnovit: false })
}

/** Založí používateľa s dočasným heslom (zobrazí sa raz; pri prvom prihlásení si ho musí zmeniť). */
export async function zalozNovehoPouzivatela(vstup: {
  meno: string
  email: string
  rola: Rola
}): Promise<Odpoved<Zoznam & { novy: { id: string; meno: string; email: string; rola: Rola }; docasneHeslo: string }>> {
  return akciaAdmina(
    'zalozNovehoPouzivatela',
    async (admin) => {
      const novy = await zalozPouzivatela({ meno: String(vstup?.meno ?? ''), email: String(vstup?.email ?? ''), rola: vstup?.rola })
      await zapisAudit(db(), [zaznam(admin.id, novy.id, 'pouzivatel.zaloz', null, null, { meno: novy.meno, email: novy.email, rola: novy.rola })])
      return {
        ok: true,
        novy: { id: novy.id, meno: novy.meno, email: novy.email, rola: novy.rola },
        docasneHeslo: novy.docasneHeslo,
        pouzivatelia: await zoznam(admin.id),
      }
    },
    { prelozit: prelozChybu },
  )
}

/** Zmena roly (vlastnú rolu admina iba pri inom aktívnom adminovi). */
export async function zmenRoluPouzivatela(id: string, rola: Rola): Promise<Odpoved<Zoznam>> {
  return akciaAdmina(
    'zmenRoluPouzivatela',
    async (admin) => {
      if (!(ROLY as readonly string[]).includes(rola)) return chyba('neplatne', 'Neznáma rola.')
      const p = await riadok(String(id))
      if (!p) return NEEXISTUJE
      if (p.role === rola) return { ok: true, pouzivatelia: await zoznam(admin.id) }
      await zmenRolu(p.id, rola)
      await zapisAudit(db(), [zaznam(admin.id, p.id, 'pouzivatel.rola', 'rola', p.role, rola)])
      return { ok: true, pouzivatelia: await zoznam(admin.id) }
    },
    { prelozit: prelozChybu },
  )
}

/** Reset hesla: nové dočasné heslo (zobrazí sa raz), relácie používateľa zaniknú, pri prihlásení ho musí zmeniť. */
export async function resetujHesloPouzivatela(id: string): Promise<Odpoved<Zoznam & { docasneHeslo: string }>> {
  return akciaAdmina(
    'resetujHesloPouzivatela',
    async (admin) => {
      const p = await riadok(String(id))
      if (!p) return NEEXISTUJE
      const { docasneHeslo } = await resetujHeslo(p.id)
      // heslo do auditu nikdy – iba udalosť
      await zapisAudit(db(), [zaznam(admin.id, p.id, 'pouzivatel.reset_hesla', 'heslo', null, 'dočasné heslo')])
      return { ok: true, docasneHeslo, pouzivatelia: await zoznam(admin.id) }
    },
    { prelozit: prelozChybu },
  )
}

/** Deaktivácia: neprihlási sa a jeho relácie zaniknú (vlastný účet nie). */
export async function deaktivujPouzivatelaVSprave(id: string): Promise<Odpoved<Zoznam>> {
  return akciaAdmina(
    'deaktivujPouzivatelaVSprave',
    async (admin) => {
      const p = await riadok(String(id))
      if (!p) return NEEXISTUJE
      if (p.banned) return { ok: true, pouzivatelia: await zoznam(admin.id) }
      await deaktivujPouzivatela(p.id)
      await zapisAudit(db(), [zaznam(admin.id, p.id, 'pouzivatel.deaktivuj', 'deaktivovany', false, true)])
      return { ok: true, pouzivatelia: await zoznam(admin.id) }
    },
    { prelozit: prelozChybu },
  )
}

/** Opätovná aktivácia deaktivovaného používateľa. */
export async function aktivujPouzivatelaVSprave(id: string): Promise<Odpoved<Zoznam>> {
  return akciaAdmina(
    'aktivujPouzivatelaVSprave',
    async (admin) => {
      const p = await riadok(String(id))
      if (!p) return NEEXISTUJE
      if (!p.banned) return { ok: true, pouzivatelia: await zoznam(admin.id) }
      await aktivujPouzivatela(p.id)
      await zapisAudit(db(), [zaznam(admin.id, p.id, 'pouzivatel.aktivuj', 'deaktivovany', true, false)])
      return { ok: true, pouzivatelia: await zoznam(admin.id) }
    },
    { prelozit: prelozChybu },
  )
}
