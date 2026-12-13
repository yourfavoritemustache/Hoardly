import { NativeModules } from 'react-native'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Bootstrap } from '../../index'
import ExtensionRegistry from '../../extension'
import { account, data } from '../../test/supabase'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const { ShareViewController } = NativeModules

const row = (fields) => ({
	id: 7,
	title: 'Saved before',
	description: '',
	url: 'https://example.com/a',
	domain: 'example.com',
	cover_url: null,
	favicon_url: null,
	images: [],
	note: '',
	favorite: false,
	type: 'link',
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T10:00:00+00:00',
	collection_id: null,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags: [],
	issues: [],
	...fields,
})

let saved
const original = { ...data }
const fetch = global.fetch
beforeEach(() => {
	account.level = 'aal1'
	account.factors = []
	saved = []
	data.save_bookmarks = ({ items }) => {
		saved.push(...items)
		data.get_bookmark = items.map((item) => row({ id: 9, title: item.title, url: item.url }))
		return data.get_bookmark
	}
	data.get_bookmark = [row()]
	// YouTube shares the link inside free text, the video's name as subject
	ShareViewController.data.mockResolvedValue({
		text: 'Watch "Cats" on YouTube: https://youtu.be/cats',
		subject: 'Cats',
		files: [],
	})
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	global.fetch = fetch
	jest.clearAllMocks()
})

const renderShare = async () => {
	const Root = Bootstrap(ExtensionRegistry)
	await render(<Root />)
}

it('shows the shared title and URL, and saves the Bookmark', async () => {
	await renderShare()

	expect(await screen.findByDisplayValue('Cats')).toBeTruthy()
	expect(screen.getByText('https://youtu.be/cats')).toBeTruthy()
	expect(saved).toEqual([])

	await fireEvent.press(screen.getByText('Save'))

	await waitFor(() => expect(saved).toMatchObject([{ url: 'https://youtu.be/cats', title: 'Cats' }]))
	await waitFor(() => expect(ShareViewController.close).toHaveBeenCalled())
})

it('opens the existing Bookmark for a link already saved, saving no Duplicate', async () => {
	data.find_bookmarks = [7]
	await renderShare()

	expect(await screen.findByDisplayValue('Saved before')).toBeTruthy()
	expect(screen.queryByText('Save')).toBeNull()
	expect(saved).toEqual([])
})

it('saves into the default Collection set for shares', async () => {
	data.get_settings = [{ ...original.get_settings[0], last_collection: false, collection_id: 2 }]
	await renderShare()

	await fireEvent.press(await screen.findByText('Save'))

	await waitFor(() => expect(saved).toMatchObject([{ collection_id: 2 }]))
})

it('saves each file of a multiple share', async () => {
	global.fetch = jest.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1]).buffer }))
	ShareViewController.data.mockResolvedValue({
		text: '',
		subject: '',
		files: [
			{ uri: 'content://media/1', type: 'image/jpeg', name: 'a.jpg' },
			{ uri: 'content://docs/2', type: 'application/pdf', name: 'b.pdf' },
		],
	})
	await renderShare()

	await waitFor(() => expect(saved).toMatchObject([{ file_name: 'a.jpg' }, { file_name: 'b.pdf' }]))
})

it('asks a signed-out owner to sign in, then carries on with the share', async () => {
	account.level = null
	await renderShare()

	await fireEvent.press(await screen.findByText('Sign in'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Email'), 'me@test.local')
	await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret')
	await fireEvent.press(screen.getAllByText('Sign in').at(-1))

	expect(await screen.findByDisplayValue('Cats')).toBeTruthy()
})
