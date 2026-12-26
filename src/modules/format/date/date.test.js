import { describe, it, expect, vi } from 'vitest'
import t from '~t'
import { shortDate, shortDateTime, longDate, monthDate, parseDate } from '.'

vi.mock('~t', () => ({ default: { currentLang: 'en' } }))

describe('date formats on date-fns 4', () => {
	it('formats ISO dates', () => {
		expect(parseDate('2026-12-08T10:00:00Z').getUTCFullYear()).toBe(2026)
		expect(shortDate('2020-12-08T10:00:00Z')).toMatch(/2020/)
		expect(longDate('2026-12-08T10:00:00Z')).toMatch(/2026/)
		expect(monthDate('2020-12-08T10:00:00Z')).toMatch(/2020/)
	})
})

describe('shortDateTime', () => {
	it("follows the app's language, also after it changes, in the device's time zone", () => {
		const at = new Date(2026, 11, 8, 10, 5).toISOString()
		t.currentLang = 'en'
		expect(shortDateTime(at)).toMatch(/^Dec 8, 2026, 10:05/)

		t.currentLang = 'it'
		expect(shortDateTime(at)).toMatch(/^8 dic 2026, 10:05/)
	})
})
