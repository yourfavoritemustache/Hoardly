import { describe, expect, it } from 'vitest'
import { accessLines, accessedTitle } from './access'

const t = {
	s: (key) =>
		({ lastAccessed: 'Last accessed', neverAccessed: 'Never accessed', timesAccessed: 'Times accessed' })[key],
}

describe('access', () => {
	it('shows the last access as yyyy-mm-dd hh:mm in the device time zone, and the count', () => {
		const at = new Date(2026, 11, 9, 8, 5)
		expect(accessLines(t, { lastAccess: at.toISOString(), accessCount: 3 })).toEqual([
			'Last accessed 2026-12-09 08:05',
			'Times accessed 3',
		])
	})

	it('shows a Bookmark never accessed as such, accessed 0 times', () => {
		expect(accessLines(t, { lastAccess: null })).toEqual(['Never accessed', 'Times accessed 0'])
	})

	it('titles each accessed: suggestion', () => {
		expect(accessedTitle('<7d')).toBe('accessedWeek')
		expect(accessedTitle('soon')).toBeUndefined()
	})
})
