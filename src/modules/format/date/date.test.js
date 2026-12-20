import { describe, it, expect } from 'vitest'
import { shortDate, longDate, monthDate, parseDate } from '.'

describe('date formats on date-fns 4', () => {
	it('formats ISO dates', () => {
		expect(parseDate('2026-12-08T10:00:00Z').getUTCFullYear()).toBe(2026)
		expect(shortDate('2020-12-08T10:00:00Z')).toMatch(/2020/)
		expect(longDate('2026-12-08T10:00:00Z')).toMatch(/2026/)
		expect(monthDate('2020-12-08T10:00:00Z')).toMatch(/2020/)
	})
})
