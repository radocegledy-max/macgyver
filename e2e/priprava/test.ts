import { test as zaklad } from '@playwright/test'

/**
 * `test` pre E2E: každý test sa tvári, že prišiel z inej IP (X-Forwarded-For ako od nginx).
 * Better Auth obmedzuje pokusy o prihlásenie podľa IP; bez toho by sa všetky testy delili
 * o jedno počítadlo a prihlásenia by po chvíli vracali 429.
 */
export const test = zaklad.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, pouzi) => {
    const bajt = () => Math.floor(Math.random() * 254) + 1
    await pouzi({ ...extraHTTPHeaders, 'x-forwarded-for': `10.${bajt()}.${bajt()}.${bajt()}` })
  },
})

export { expect } from '@playwright/test'
