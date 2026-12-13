import { describe, it, expect } from 'vitest'
import Immutable from 'seamless-immutable'
import groups from './groups'
import { normalizeGroups } from '../../helpers/collections'
import { GROUP_CREATE } from '../../constants/collections'

describe('GROUP_CREATE', () => {
	it('gives the new Group an id and position of its own, before the server answers', () => {
		const state = Immutable({ groups: normalizeGroups([{ title: 'Work' }, { title: 'Home' }]) })

		const { groups: after } = groups(state, { type: GROUP_CREATE, title: 'Hobbies' })

		expect(after.map((g) => [g._id, g.title, g.sort])).toEqual([
			['g1', 'Work', 0],
			['g2', 'Home', 1],
			['g3', 'Hobbies', 2],
		])
	})
})
