import { screen } from '@testing-library/react-native'
import { account } from '../../../test/supabase'
import { renderApp } from '../../../test/render'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

// Signed in already: the fake has the Work Group with Projects (3) and Drafts (2) inside, and 7 Bookmarks in each of
// All, Unsorted and Trash
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	await renderApp()
})

it('lists the Groups and their Collections with counts', async () => {
	expect(await screen.findByText('Work')).toBeTruthy()
	expect(screen.getByText('Projects')).toBeTruthy()
	expect(screen.getByText('3')).toBeTruthy()
	expect(screen.getByText('Drafts')).toBeTruthy()
	expect(screen.getByText('2')).toBeTruthy()
})

it('lists Unsorted, All and Trash', async () => {
	expect(await screen.findByText('Unsorted')).toBeTruthy()
	expect(screen.getByText('All bookmarks')).toBeTruthy()
	expect(screen.getByText('Trash')).toBeTruthy()
	expect(screen.getAllByText('7')).toHaveLength(3)
})
