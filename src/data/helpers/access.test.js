import { describe, expect, it } from 'vitest'
import { accessLines, accessedTitle } from './access'

const t = {
	s: (key) =>
		({ lastAccessed: 'Last accessed', neverAccessed: 'Never accessed', timesAccessed: 'Times accessed' })[key],
}

describe('access', () => {
	it("shows the last access in the app's date format, and the count", () => {
		const dates = { '2026-12-09T08:05:00Z': 'Dec 9, 2026, 8:05 AM' }
		const formatDate = (date) => dates[date]
		expect(accessLines(t, { lastAccess: '2026-12-09T08:05:00Z', accessCount: 3 }, formatDate)).toEqual([
			'Last accessed Dec 9, 2026, 8:05 AM',
			'Times accessed 3',
		])
	})

	it('shows a Bookmark never accessed as such, accessed 0 times', () => {
		expect(accessLines(t, { lastAccess: null }, String)).toEqual(['Never accessed', 'Times accessed 0'])
	})

	it('titles each accessed: suggestion', () => {
		expect(accessedTitle('<7d')).toBe('accessedWeek')
		expect(accessedTitle('soon')).toBeUndefined()
	})
})
