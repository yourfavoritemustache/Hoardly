import { describe, expect, it } from 'vitest'
import { normalizeItems } from './normalizeItems'

describe('normalizeItems', () => {
	it('suggests the accessed: values that find Bookmarks', () => {
		const accessed = [
			{ _id: 'never', count: 4 },
			{ _id: '<24h', count: 0 },
			{ _id: '<7d', count: 2 },
			{ _id: '>30d', count: 0 },
		]
		expect(normalizeItems({ accessed })).toEqual([
			{ _id: 'accessed', count: 2, query: 'accessed:', top: true },
			{ _id: 'never', count: 4, query: 'accessed:never ' },
			{ _id: '<7d', count: 2, query: 'accessed:<7d ' },
		])
		expect(normalizeItems({ accessed: accessed.map((a) => ({ ...a, count: 0 })) })).toEqual([])
	})
})
