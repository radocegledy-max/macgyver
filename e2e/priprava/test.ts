import { expect, test as zaklad } from '@playwright/test'

/**
 * `test` pre E2E:
 * - každý test sa tvári, že prišiel z inej IP (X-Forwarded-For ako od nginx). Better Auth obmedzuje pokusy
 *   o prihlásenie podľa IP; bez toho by sa všetky testy delili o jedno počítadlo a prihlásenia by po chvíli vracali 429;
 * - stráž každej stránky (automaticky, po teste): žiadne porušenie CSP, žiadna požiadavka na cudziu doménu a v DOM
 *   žiadny odkaz na súbory prototypu (Koncept 3 – v aplikácii nesmie byť cudzia doména ani odkaz z predlohy).
 */
export const test = zaklad.extend<{ strazStranky: void }>({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, pouzi) => {
    const bajt = () => Math.floor(Math.random() * 254) + 1
    await pouzi({ ...extraHTTPHeaders, 'x-forwarded-for': `10.${bajt()}.${bajt()}.${bajt()}` })
  },
  strazStranky: [
    async ({ page, baseURL }, pouzi) => {
      const domov = new URL(baseURL ?? 'http://127.0.0.1').origin
      const porusenia: string[] = []
      const cudzie: string[] = []
      page.on('request', (r) => {
        const u = r.url()
        if (/^(https?|wss?):/.test(u) && new URL(u).origin !== domov) cudzie.push(u)
      })
      await page.exposeFunction('__e2ePorusenieCsp', (text: string) => porusenia.push(text))
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          const hlas = (window as unknown as { __e2ePorusenieCsp?: (t: string) => void }).__e2ePorusenieCsp
          hlas?.(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
        })
      })
      await pouzi()
      // vzor poskladaný z častí – tento súbor (a stráž lib/assety.test.ts) ho tak nenájde ako odkaz z prototypu
      const vzorPrototypu = ['/_', 'blob/'].join('')
      let blob = false
      try {
        if (!page.isClosed()) blob = await page.evaluate((v) => document.documentElement.outerHTML.includes(v), vzorPrototypu)
      } catch {
        // stránka medzitým zanikla alebo je to PDF – nie je čo kontrolovať
      }
      expect(porusenia, 'porušenia CSP').toEqual([])
      expect(cudzie, 'požiadavky na cudziu doménu').toEqual([])
      expect(blob, 'odkaz na prototyp (_blob) v DOM').toBe(false)
    },
    { auto: true },
  ],
})

export { expect } from '@playwright/test'
