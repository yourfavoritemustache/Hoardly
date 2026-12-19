import { describe, expect, it } from 'vitest'
import Immutable from 'seamless-immutable'
import { normalizeCollections } from './collections'

describe('normalizeCollections', () => {
	// The signed-in user's Groups reach it already Immutable, from the persisted user state
	it('numbers Groups that have no id, Immutable ones too', () => {
		const groups = Immutable([
			{ title: 'Work', hidden: false, sort: 0, collections: [1] },
			{ title: 'Home', hidden: false, sort: 1, collections: [] },
		])

		const clean = normalizeCollections([{ _id: 1, title: 'Projects' }], groups).groups

		expect(clean.map((g) => g._id)).toEqual(['g1', 'g2'])
	})

	it('keeps the id a Group has', () => {
		const groups = Immutable([{ _id: 'g7', title: 'Work', sort: 0, collections: [] }])

		expect(normalizeCollections([], groups).groups[0]._id).toBe('g7')
	})
})
