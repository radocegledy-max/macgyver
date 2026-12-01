'use client'

import { useEffect } from 'react'

/** Tlačidlo na obnovenie stránky po výpadku pripojenia + automatické načítanie po návrate siete. */
export function ZnovaNacitat() {
  useEffect(() => {
    const obnov = () => window.location.reload()
    window.addEventListener('online', obnov)
    return () => window.removeEventListener('online', obnov)
  }, [])

  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-[14px] font-bold text-na-akcente transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      Skúsiť znova
    </button>
  )
}
