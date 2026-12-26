import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

// mobile/ has its own Jest tests (npm test in mobile/)
export default defineConfig({
	resolve: { alias: { '~t': fileURLToPath(new URL('./src/modules/translate', import.meta.url)) } },
	test: { exclude: [...configDefaults.exclude, 'mobile/**'] },
})
