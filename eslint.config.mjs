import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: {
      // useAnime(nastav, zavislosti) sa správa ako useEffect – kontrola úplnosti závislostí (lib/anim/useAnime.ts)
      'react-hooks': { additionalEffectHooks: '^useAnime$' },
    },
    rules: {
      // Prototyp odkazuje na assety cez cestu „_blob/<id>“; v aplikácii nesmie ostať ani jeden taký odkaz (docs/PRAVIDLA-VYVOJA.md).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/\\/_blob\\//]',
          message: 'Odkaz na _blob je z prototypu. Použi cestu z lib/assety.ts.',
        },
        {
          selector: 'TemplateElement[value.raw=/\\/_blob\\//]',
          message: 'Odkaz na _blob je z prototypu. Použi cestu z lib/assety.ts.',
        },
      ],
      // Zod iba cez lib/zod.ts (jitless pred prvou schémou – inak porušenie CSP v prehliadači).
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'zod', message: 'Importuj z „@/lib/zod“ (nastavuje jitless kvôli CSP).' }] },
      ],
    },
  },
  {
    files: ['lib/zod.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  globalIgnores([
    // predvolené ignorovania eslint-config-next
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // výstupy nástrojov
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    // podklady a cudzie nástroje (nie sú súčasťou aplikácie)
    'docs/**',
    'tools/dc-render/**',
    'public/**',
  ]),
])

export default eslintConfig
