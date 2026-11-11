import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Prototyp odkazuje na assety cez /_blob/<id>; v aplikácii nesmie ostať ani jeden (docs/PRAVIDLA-VYVOJA.md).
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
    },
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
