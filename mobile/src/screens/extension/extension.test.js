import { useEffect } from 'react'
import { AppState, NativeModules } from 'react-native'
import { useDispatch, useSelector } from 'react-redux'
import { set } from 'data/actions/config'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Bootstrap } from '../../index'
import ExtensionRegistry from '../../extension'
import { account, client, data, recordSaves } from '../../test/supabase'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const { ShareViewController } = NativeModules

let saved
const original = { ...data }
const fetch = global.fetch
beforeEach(() => {
	account.level = 'aal1'
	account.factors = []
	saved = recordSaves()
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

const renderShare = async (Component = ExtensionRegistry) => {
	const Root = Bootstrap(Component)
	await render(<Root />)
}

// The share sheet with Settings › Share extension › Save automatically on
function AutoSave() {
	const dispatch = useDispatch()
	const on = useSelector((state) => state.config.mobile_add_auto_save)
	useEffect(() => {
		dispatch(set({ mobile_add_auto_save: true }))
	}, [dispatch])
	return on ? <ExtensionRegistry /> : null
}

const fakeUpload = () => (global.fetch = jest.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1]).buffer })))

it('shows the shared title and URL, and saves the Bookmark', async () => {
	await renderShare()

	expect(await screen.findByDisplayValue('Cats')).toBeTruthy()
	expect(screen.getByText('https://youtu.be/cats')).toBeTruthy()
	expect(saved).toEqual([])

	await fireEvent.press(screen.getByText('Save'))

	await waitFor(() => expect(saved).toMatchObject([{ url: 'https://youtu.be/cats', title: 'Cats' }]))
	await waitFor(() => expect(ShareViewController.close).toHaveBeenCalled())
})

it('sends the shared title apart for a Site whose title the server writes', async () => {
	ShareViewController.data.mockResolvedValue({ text: 'https://lnkd.in/abc', subject: 'See this post', files: [] })
	await renderShare()

	expect(await screen.findByText('Save')).toBeTruthy()
	expect(screen.queryByDisplayValue('See this post')).toBeNull()
	await fireEvent.press(screen.getByText('Save'))
	await waitFor(() =>
		expect(saved).toMatchObject([{ url: 'https://lnkd.in/abc', title: '', page_title: 'See this post' }]),
	)
})

it('opens the existing Bookmark for a link already saved, saving no Duplicate', async () => {
	data.find_bookmarks = [7]
	await renderShare()

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(screen.queryByText('Save')).toBeNull()
	expect(saved).toEqual([])
})

it('saves into the default Collection set for shares', async () => {
	data.get_settings = [{ ...original.get_settings[0], last_collection: false, collection_id: 2 }]
	await renderShare()

	await fireEvent.press(await screen.findByText('Save'))

	await waitFor(() => expect(saved).toMatchObject([{ collection_id: 2 }]))
})

it('saves into Unsorted when that is the default Collection for shares', async () => {
	data.get_settings = [{ ...original.get_settings[0], last_collection: false, collection_id: null }]
	await renderShare()

	await fireEvent.press(await screen.findByText('Save'))

	await waitFor(() => expect(saved).toMatchObject([{ collection_id: null }]))
})

it('with Save automatically, saves a new link and closes', async () => {
	await renderShare(AutoSave)

	await waitFor(() => expect(saved).toMatchObject([{ url: 'https://youtu.be/cats' }]))
	await waitFor(() => expect(ShareViewController.close).toHaveBeenCalled(), { timeout: 3000 })
	expect(screen.queryByDisplayValue('Cats')).toBeNull()
})

it('with Save automatically, opens the existing Bookmark for a link already saved', async () => {
	data.find_bookmarks = [7]
	await renderShare(AutoSave)

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(saved).toEqual([])
})

it('uploads one shared photo, then opens its edit sheet', async () => {
	fakeUpload()
	ShareViewController.data.mockResolvedValue({
		text: '',
		subject: '',
		files: [{ uri: 'content://media/1', type: 'image/jpeg', name: 'a.jpg' }],
	})
	await renderShare()

	expect(await screen.findByDisplayValue('a.jpg')).toBeTruthy()
	expect(saved).toMatchObject([{ type: 'file', file_name: 'a.jpg' }])
})

it('saves each file of a multiple share', async () => {
	fakeUpload()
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
	await waitFor(() => expect(ShareViewController.close).toHaveBeenCalled(), { timeout: 3000 })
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

it('carries on with the share after a two-factor sign-in', async () => {
	account.level = null
	account.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
	await renderShare()

	await fireEvent.press(await screen.findByText('Sign in'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Email'), 'me@test.local')
	await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret')
	await fireEvent.press(screen.getAllByText('Sign in').at(-1))
	await fireEvent.changeText(await screen.findByPlaceholderText('Enter an authenticator app code'), '123456')

	expect(await screen.findByDisplayValue('Cats')).toBeTruthy()
})

// No answer from the server, as supabase-js reports a failed fetch
const noAnswer = { data: null, error: { message: 'TypeError: Network request failed', code: '' }, status: 0 }

// RN's AppState mock records listeners only (the first, index.js's, needs a real client)
const backOnline = (rpc) => {
	client.rpc = rpc
	return act(async () => {
		for (const [event, listener] of AppState.addEventListener.mock.calls.slice(1))
			if (event == 'change') listener('active')
	})
}

it('saves a shared link offline, and sends it once back online', async () => {
	// Signed in on an earlier share; the phone keeps the session
	await renderShare()
	await screen.findByText('Save')
	await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
	await screen.unmount()
	const online = client.rpc
	client.rpc = async () => noAnswer
	try {
		await renderShare()
		await fireEvent.press(await screen.findByText('Save'))

		await waitFor(() => expect(ShareViewController.close).toHaveBeenCalled())
		expect(saved).toEqual([])

		await backOnline(online)

		await waitFor(() => expect(saved).toMatchObject([{ url: 'https://youtu.be/cats', title: 'Cats' }]))
	} finally {
		client.rpc = online
	}
})
