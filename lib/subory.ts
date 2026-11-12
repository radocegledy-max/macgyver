/**
 * Najväčšie nahrávané súbory importu (bez serverových závislostí – kontroluje ich klient pred odoslaním aj server).
 *
 * Import Excelu (server action) a PDF dodávateľa či výkres sprievodcu (route handlery) smú mať najviac 10 MB.
 * Next.js má predvolený limit tela server action 1 MB a proxy (proxy.ts) bufferuje najviac 10 MB – oba limity sú
 * v next.config.ts zvýšené na {@link LIMIT_TELA_NEXT} (súbor + polia formulára), nginx pred aplikáciou púšťa 50 MB.
 * Väčší súbor odmietne klient aj server vlastnou slovenskou hláškou skôr, než by narazil na limit Next.js.
 */
export const MAX_SUBOR_B = 10 * 1024 * 1024

/** „10 MB“ do hlášok a popisov. */
export const MAX_SUBOR_TEXT = '10 MB'

/** Limit tela požiadavky v Next.js (server actions aj proxy): súbor + rezerva na multipart a ďalšie polia. */
export const LIMIT_TELA_NEXT = '11mb'

/** Hláška pri prekročení: „Súbor je väčší ako 10 MB.“ */
export const HLASKA_VELKY_SUBOR = `Súbor je väčší ako ${MAX_SUBOR_TEXT}.`
