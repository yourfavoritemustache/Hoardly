import { configDefaults, defineConfig } from 'vitest/config'

// mobile/ has its own Jest tests (npm test in mobile/)
export default defineConfig({ test: { exclude: [...configDefaults.exclude, 'mobile/**'] } })
