import { shortDate, shortDateTime } from './short'
import { monthDate } from './month'

it('formats ISO dates', () => {
	expect(shortDate('2026-12-08T10:00:00Z')).toMatch(/Dec 8, 2026/)
	expect(shortDateTime('2026-12-08T10:00:00Z')).toMatch(/2026/)
	expect(shortDate(new Date().toISOString())).toMatch(/today/)
	expect(monthDate('2026-12-08T10:00:00Z')).toMatch(/December 2026/)
})
