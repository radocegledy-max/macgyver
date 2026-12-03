import type { ReactNode } from 'react'
import { ZnakLoga } from '@/components/ram/Logo'
import { PrepinacTemy } from './PrepinacTemy'

/**
 * Rám prihlásenia, 2FA a zmeny hesla v štýle Geppetto split-hero (`.login`):
 * - Vľavo (na mobile ako kompaktný horný pás) značkový hero panel v akcentovej farbe MacGyver by Správcovia
 *   s veľkou zaoblenou aplikačnou ikonou (`96×96 r24`), logotypom MacGyver, claimom „Od prvej výmery k hotovej ponuke.“,
 *   dekoratívnymi geometrickými oblúkmi v pravom dolnom rohu (odkaz na Geppetto `.wood-lines`) a podpisom SPRÁVCOVIA.
 * - Vpravo čistý biely formulár (v tmavom režime tmavá karta) s prepínačom témy hore vpravo.
 * Logo nie je odkaz – neprihláseného by vrátil späť sem.
 */
export function RamUctu({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[auto_1fr] bg-card lg:grid-cols-2 lg:grid-rows-1">
      {/* Značkový hero panel (Geppetto .login-brand) v palete Správcovia */}
      <aside
        aria-label="MacGyver"
        className="relative flex flex-col justify-between overflow-hidden bg-[#4F65AB] px-6 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-white lg:px-[10%] lg:py-[9vh] dark:bg-[#242B45]"
      >
        {/* Jemné sústredné oblúky v pravom dolnom rohu (Geppetto geometrický motív vo farbách Správcovia) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block"
        >
          <span className="absolute -bottom-24 -right-24 h-[260px] w-[420px] -rotate-[24deg] rounded-[50%] border border-white/25" />
          <span className="absolute -bottom-28 -right-28 h-[304px] w-[464px] -rotate-[24deg] rounded-[50%] border border-[#F6B4C0]/45" />
          <span className="absolute -bottom-32 -right-32 h-[352px] w-[512px] -rotate-[24deg] rounded-[50%] border border-white/20" />
          <span className="absolute -bottom-36 -right-36 h-[404px] w-[564px] -rotate-[24deg] rounded-[50%] border border-[#8496CC]/55" />
        </div>

        {/* Hlavný lockup: zaoblená aplikačná ikona + názov MacGyver + claim */}
        <div className="relative z-10 flex items-center gap-4 lg:my-auto lg:gap-6">
          <span
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-[16px] border-2 border-white/60 bg-white lg:size-24 lg:rounded-[24px]"
          >
            <ZnakLoga tmave={false} className="size-11 text-[#2B2B30] lg:size-16" />
          </span>
          <div className="min-w-0">
            <span className="block text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-white lg:text-[clamp(42px,4vw,56px)]">
              MacGyver
            </span>
            <p className="mt-1.5 hidden text-[21px] font-medium leading-[1.32] text-white/90 lg:block">
              Od prvej výmery
              <br />k hotovej ponuke.
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-[0.14em] text-white/85 lg:hidden">
              by Správcovia
            </p>
          </div>
        </div>

        {/* Spodná linka tvorcu (Geppetto .login-maker) */}
        <div className="relative z-10 mt-6 hidden items-center gap-2.5 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-white/85 lg:flex">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[#F6B4C0]" />
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[#8496CC]" />
          <span>by Správcovia · RSNET s.r.o.</span>
        </div>
      </aside>

      {/* Pravý čistý panel s formulárom */}
      <div className="flex min-w-0 flex-1 flex-col bg-card">
        <header className="flex justify-end px-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-6">
          <PrepinacTemy />
        </header>
        <main className="mx-auto flex w-full max-w-[448px] flex-1 flex-col justify-center px-6 pb-14 pt-4 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
