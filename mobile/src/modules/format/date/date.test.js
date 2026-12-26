import { shortDate, shortDateTime } from './short'
import { monthDate } from './month'
import t from 't'

afterEach(() => t.setLocale())

it('formats ISO dates', () => {
	expect(shortDate('2026-12-08T10:00:00Z')).toMatch(/Dec 8, 2026/)
	expect(shortDateTime('2026-12-08T10:00:00Z')).toMatch(/2026/)
	expect(shortDate(new Date().toISOString())).toMatch(/today/)
	expect(monthDate('2026-12-08T10:00:00Z')).toMatch(/December 2026/)
})

it("shows a date and time in the app's language and the phone's time zone, also after the language changes", () => {
	const at = new Date(2026, 11, 8, 14, 5).toISOString()
	expect(shortDateTime(at)).toBe('Dec 8, 2026, 2:05 PM')

	t.setLocale('it')
	expect(shortDateTime(at)).toBe('8 dic 2026 14:05')
})
