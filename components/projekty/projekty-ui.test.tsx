import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { naPrehladProjektu, vytvorPredvoleneRozsiahleProjekty } from '@/lib/projekty'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/projekty',
}))

import { ArchivProjektov } from './ArchivProjektov'
import { DetailProjektu } from './DetailProjektu'

describe('UI Rozsiahle projekty (Archív a Detail)', () => {
  const projekty = vytvorPredvoleneRozsiahleProjekty()
  const prehlady = projekty.map(naPrehladProjektu)

  it('vykreslí Archív rozsiahlych projektov s Heksovým rohom, Poliklinikou Lučenec a KPI pásom', () => {
    const html = renderToStaticMarkup(<ArchivProjektov projekty={prehlady} firmy={[]} upravy />)
    expect(html).toContain('Rozsiahle projekty')
    expect(html).toContain('Heksov roh')
    expect(html).toContain('Poliklinika Lučenec')
    expect(html).toContain('Nový projekt')
    expect(html).toContain('3D prehliadka')
  })

  it('vykreslí Detail projektu s rozpočtom, zdrojmi cien a tlačidlom Agent Milan', () => {
    const html = renderToStaticMarkup(<DetailProjektu pociatocnyProjekt={projekty[0]!} upravy />)
    expect(html).toContain('Heksov roh')
    expect(html).toContain('PROJ-2026-001')
    expect(html).toContain('Agent Milan')
    expect(html).toContain('Rozpočet a nacenenie')
    expect(html).toContain('Podlažia a miestnosti')
    expect(html).toContain('Podklady a technický audit')
    expect(html).toContain('Cenník MacGyver')
  })
})
