import { Alert, Linking } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import { pick } from '@react-native-documents/picker'
import { act, screen, fireEvent, waitFor } from '@testing-library/react-native'
import { account, data, client } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const openSettings = async () => fireEvent.press(await screen.findByLabelText('Settings'))

// Picks one of an Alert's buttons by its text
const choose = (text) =>
	jest
		.spyOn(Alert, 'alert')
		.mockImplementation((title, message, buttons) => buttons.find((b) => b.text == text).onPress?.())

const authCalls = (name) => client.calls.filter(([n]) => n == name).map(([, args]) => args)

beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	account.pending = null
	client.calls.length = 0
	await renderApp()
	await openSettings()
})

// The fake's answers before any test adds its own
const original = { ...data }
const fetch = global.fetch
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	global.fetch = fetch
	jest.restoreAllMocks()
})

it('lists only the entries Hoardly has', async () => {
	expect(await screen.findByText('Log out')).toBeTruthy()
	for (const gone of ['Help', 'Support', 'Backups', 'Used space', 'Blog']) expect(screen.queryByText(gone)).toBeNull()
})

it('shows the signed-in account', async () => {
	expect(await screen.findByText('me@test.local')).toBeTruthy()
})

it('turns Reminder emails off, on by default, saying when only email reaches the owner', async () => {
	const patches = []
	data.update_settings = ({ patch }) => (patches.push(patch), [{ ...original.get_settings[0], ...patch }])
	const toggle = await screen.findByLabelText('Email me Reminders')
	expect(toggle.props.value).toBe(true)
	expect(screen.getByText(/doesn't sync within a day/)).toBeTruthy()

	await fireEvent(toggle, 'valueChange', false)

	await waitFor(() => expect(patches).toEqual([{ reminder_email: false }]))
	expect(screen.getByLabelText('Email me Reminders').props.value).toBe(false)
})

it.each([
	['Open in browser', 'Chrome'],
	['Theme', 'Midnight'],
	['Language', 'Italiano'],
	['Share extension', 'Save automatically'],
	['Import bookmarks', 'Upload bookmarks file'],
])('%s opens its screen', async (entry, content) => {
	await fireEvent.press(await screen.findByText(entry))
	expect(await screen.findByText(content)).toBeTruthy()
})

it('keeps the browser, theme and language after the app restarts', async () => {
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	for (const [entry, choice] of [
		['Open in browser', 'Chrome'],
		['Theme', 'Midnight'],
		['Language', 'Italiano'],
	]) {
		await fireEvent.press(await screen.findByText(entry))
		await fireEvent.press(await screen.findByText(choice))
		// redux-persist writes to the phone a moment after a change
		await act(() => new Promise((resolve) => setTimeout(resolve, 500)))
		await screen.unmount()
		await renderApp()
		await openSettings()
	}

	for (const choice of ['Chrome', 'Midnight', 'Italiano']) expect(await screen.findByText(choice)).toBeTruthy()
})

it('imports a bookmarks HTML file, skipping Duplicates', async () => {
	const html =
		'<DL><p><DT><H3>Reading</H3><DL><p>' +
		'<DT><A HREF="https://a.test/">A</A><DT><A HREF="https://b.test/">B</A></DL></DL>'
	global.fetch = jest.fn(async () => ({ text: async () => html }))
	pick.mockResolvedValue([{ uri: 'content://docs/1', name: 'bookmarks.html', type: 'text/html' }])
	data.find_urls = ['https://a.test/']
	const saved = { collections: [], bookmarks: [] }
	data.save_collection = ({ item }) => {
		saved.collections.push(item)
		return [{ ...original.list_collections[0], id: 5, name: item.name }]
	}
	data.save_bookmarks = (args) => {
		saved.bookmarks.push(args)
		return []
	}

	await fireEvent.press(await screen.findByText('Import bookmarks'))
	await fireEvent.press(await screen.findByText('Upload bookmarks file'))

	expect(global.fetch).toHaveBeenCalledWith('content://docs/1')
	expect(await screen.findByText(/1 duplicates are skipped: 1 will be imported/)).toBeTruthy()
	await fireEvent.press(screen.getByText('Import all'))

	expect(await screen.findByText('Import completed!')).toBeTruthy()
	expect(saved.collections).toMatchObject([{ name: 'Reading' }])
	// The server skips the Duplicate: import_mode
	expect(saved.bookmarks).toMatchObject([
		{ import_mode: true, items: [{ url: 'https://a.test/', collection_id: 5 }, { url: 'https://b.test/' }] },
	])
})

it('imports a customized file: folders excluded, renamed, sent to a Group or an existing Collection, no Tags', async () => {
	const html =
		'<DL><p><DT><H3>Reading</H3><DL><p><DT><A HREF="https://a.test/" TAGS="x">A</A>' +
		'<DT><H3>Old</H3><DL><p><DT><A HREF="https://b.test/">B</A></DL></DL>' +
		'<DT><H3>News</H3><DL><p><DT><A HREF="https://c.test/">C</A><DT><H3>Daily</H3><DL><p></DL></DL>' +
		'<DT><H3>Video</H3><DL><p><DT><A HREF="https://d.test/">D</A></DL>' +
		'<DT><A HREF="https://e.test/">E</A></DL>'
	global.fetch = jest.fn(async () => ({ text: async () => html }))
	pick.mockResolvedValue([{ uri: 'content://docs/1', name: 'bookmarks.html', type: 'text/html' }])
	data.find_urls = []
	const saved = { collections: [], bookmarks: [], groups: [] }
	let id = 10
	data.save_collection = ({ item }) => {
		saved.collections.push(item)
		return [{ ...original.list_collections[0], id: ++id, name: item.name, parent_id: item.parent_id ?? null }]
	}
	data.save_bookmarks = (args) => {
		saved.bookmarks.push(args)
		return []
	}
	data.set_groups = ({ groups }) => {
		saved.groups.push(groups)
		return []
	}
	// A new nested Collection expands its parent
	data.update_collection = ({ id, patch }) => [{ ...original.list_collections[0], id, ...patch }]

	await fireEvent.press(await screen.findByText('Import bookmarks'))
	await fireEvent.press(await screen.findByText('Upload bookmarks file'))
	await fireEvent.press(await screen.findByText('Customize'))

	// Subfolders show once their folder is expanded; an excluded folder hides them
	expect(screen.queryByLabelText('News / Daily')).toBeNull()
	await fireEvent.press(screen.getByLabelText('Expand News'))
	expect(screen.getByLabelText('News / Daily')).toBeTruthy()
	await fireEvent(screen.getByLabelText('News'), 'valueChange', false)
	expect(screen.queryByLabelText('News / Daily')).toBeNull()

	await fireEvent.press(screen.getByLabelText('Expand Reading'))
	await fireEvent.changeText(screen.getByLabelText('Rename Reading / Old'), 'Archive')
	await fireEvent.press(screen.getByLabelText('Collection: Reading'))
	await fireEvent.press(await screen.findByText('Projects'))
	// Merged into Projects, Reading's name is not asked; the target goes back to the default
	expect(await screen.findByLabelText('Collection: Reading')).toBeTruthy()
	expect(screen.queryByLabelText('Rename Reading')).toBeNull()
	await fireEvent.press(screen.getByLabelText('Same name, or new'))
	expect(screen.getByLabelText('Rename Reading')).toBeTruthy()

	await fireEvent.press(screen.getByLabelText('Collection: Reading'))
	await fireEvent.press(await screen.findByText('Work'))
	expect(await screen.findByText('Work')).toBeTruthy()
	await fireEvent.press(screen.getByLabelText('Collection: Video'))
	await fireEvent.press(await screen.findByText('Projects'))
	expect(await screen.findByText('Projects')).toBeTruthy()
	expect(screen.queryByLabelText('Rename Video')).toBeNull()
	await fireEvent(screen.getByLabelText("Don't import tags"), 'valueChange', true)
	await fireEvent.press(screen.getByText('Start import'))

	expect(await screen.findByText('Import completed!')).toBeTruthy()
	expect(saved.collections.map((c) => [c.name, c.parent_id ?? null])).toEqual([
		['Reading', null],
		['Archive', 11],
	])
	// Reading joins the Work Group
	expect(saved.groups.at(-1)).toMatchObject([{ name: 'Work', collections: [1, 11] }])
	expect(saved.bookmarks.flatMap((b) => b.items).map((b) => [b.url, b.collection_id ?? null, b.tags ?? []])).toEqual([
		['https://a.test/', 11, []],
		['https://b.test/', 12, []],
		['https://d.test/', 1, []],
		['https://e.test/', null, []],
	])
})

describe('Customize import', () => {
	const saved = { collections: [], bookmarks: [] }
	beforeEach(async () => {
		const html =
			'<DL><p><DT><H3>Projects</H3><DL><p><DT><A HREF="https://a.test/">A</A></DL>' +
			'<DT><H3>Video</H3><DL><p><DT><A HREF="https://b.test/">B</A></DL></DL>'
		global.fetch = jest.fn(async () => ({ text: async () => html }))
		pick.mockResolvedValue([{ uri: 'content://docs/1', name: 'bookmarks.html', type: 'text/html' }])
		data.find_urls = []
		saved.collections = []
		saved.bookmarks = []
		data.save_collection = ({ item }) => (saved.collections.push(item), [{ ...original.list_collections[0], id: 9 }])
		data.save_bookmarks = (args) => (saved.bookmarks.push(...args.items), [])

		await fireEvent.press(await screen.findByText('Import bookmarks'))
		await fireEvent.press(await screen.findByText('Upload bookmarks file'))
		await fireEvent.press(await screen.findByText('Customize'))
	})

	it('reuses the Collection of the same name in the chosen Group', async () => {
		await fireEvent(screen.getByLabelText('Video'), 'valueChange', false)
		await fireEvent.press(screen.getByLabelText('Collection: Projects'))
		await fireEvent.press(await screen.findByText('Work'))
		await fireEvent.press(await screen.findByText('Start import'))

		expect(await screen.findByText('Import completed!')).toBeTruthy()
		expect(saved.collections).toEqual([])
		expect(saved.bookmarks).toMatchObject([{ url: 'https://a.test/', collection_id: 1 }])
	})

	it('saves nothing when a Collection to merge into is gone', async () => {
		jest.spyOn(Alert, 'alert').mockImplementation(() => {})
		await fireEvent.press(screen.getByLabelText('Collection: Video'))
		await fireEvent.press(await screen.findByText('Drafts'))
		data.list_collections = [original.list_collections[0]]
		await fireEvent.press(await screen.findByText('Start import'))

		expect(await screen.findByText('Upload error. Try again!')).toBeTruthy()
		expect(Alert.alert).toHaveBeenCalledWith('Error', 'Video: its Collection is gone or read-only, pick another')
		expect(saved).toEqual({ collections: [], bookmarks: [] })
	})
})

describe('Account', () => {
	const openAccount = async () => fireEvent.press(await screen.findByText('me@test.local'))

	it('turns two-factor authentication on with the secret, copied or opened in the authenticator app', async () => {
		jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		jest.spyOn(Clipboard, 'setString')
		await openAccount()
		expect(await screen.findByText('Off')).toBeTruthy()

		await fireEvent.press(screen.getByText('Turn on'))
		expect(await screen.findByText('ABCDSECRET')).toBeTruthy()
		await fireEvent.press(screen.getByText('Copy secret'))
		expect(Clipboard.setString).toHaveBeenCalledWith('ABCDSECRET')
		await fireEvent.press(screen.getByText('Open authenticator app'))
		expect(Linking.openURL).toHaveBeenCalledWith(
			'otpauth://totp/Hoardly:me%40test.local?secret=ABCDSECRET&issuer=Hoardly',
		)

		await fireEvent.changeText(screen.getByPlaceholderText('Enter an authenticator app code'), '123456')
		await fireEvent.press(screen.getByText('Continue'))

		expect(await screen.findByText('On')).toBeTruthy()
		expect(authCalls('challengeAndVerify')).toEqual([{ factorId: 'f-new', code: '123456' }])
	})

	it('turns two-factor authentication off with a code', async () => {
		account.level = 'aal2'
		account.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
		await screen.unmount()
		await renderApp()
		await openSettings()
		await openAccount()
		expect(await screen.findByText('On')).toBeTruthy()

		await fireEvent.changeText(screen.getByPlaceholderText('Enter an authenticator app code'), '654321')
		await fireEvent.press(screen.getByText('Disable'))

		expect(await screen.findByText('Off')).toBeTruthy()
		expect(authCalls('unenroll')).toEqual([{ factorId: 'f1' }])
	})

	it('logs out of all devices', async () => {
		await openAccount()
		await fireEvent.press(await screen.findByText('Log out of all devices'))

		expect(await screen.findByText('Sign in')).toBeTruthy()
		expect(authCalls('signOut')).toEqual([{ scope: 'global' }])
	})
})

describe('Personal tokens', () => {
	const token = (id, name) => ({ id, name, created_at: '2026-12-01T10:00:00Z', last_used_at: null })

	it('lists, creates (shown once) and revokes Personal tokens', async () => {
		let tokens = [token(1, 'backup script')]
		data.list_tokens = () => tokens
		data.create_token = ({ name }) => ((tokens = [...tokens, token(2, name)]), [{ id: 2, name, token: 'hrd_abc' }])
		const revoked = []
		data.revoke_token = ({ id }) => (revoked.push(id), (tokens = tokens.filter((t) => t.id != id)), 1)
		jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => buttons.at(-1).onPress())

		await fireEvent.press(await screen.findByText('Personal tokens'))
		expect(await screen.findByText('backup script')).toBeTruthy()

		await fireEvent.changeText(screen.getByPlaceholderText('Name'), 'phone')
		await fireEvent.press(screen.getByText('Create'))
		expect(await screen.findByText('hrd_abc')).toBeTruthy()
		// In the list and above the new token
		expect(await screen.findAllByText('phone')).toHaveLength(2)

		await fireEvent.press(screen.getByLabelText('Delete backup script'))
		await waitFor(() => expect(revoked).toEqual([1]))
		await waitFor(() => expect(screen.queryByText('backup script')).toBeNull())
	})
})

describe('Views and sorts', () => {
	const openDefaults = async () => fireEvent.press(await screen.findByText('Views and sorts'))
	let patches, collectionsPatches
	beforeEach(() => {
		patches = []
		collectionsPatches = []
		data.update_settings = ({ patch }) => (patches.push(patch), [{ ...original.get_settings[0], ...patch }])
		data.update_collections = ({ patch }) => (collectionsPatches.push(patch), 2)
	})

	it("sets the default view, and on Update all, every Collection's", async () => {
		choose('Update all')
		await openDefaults()
		await fireEvent.press(await screen.findByText('Cards'))

		await waitFor(() => expect(patches).toContainEqual({ view: 'grid' }))
		await waitFor(() => expect(collectionsPatches).toEqual([{ view_settings: { view: 'grid' } }]))
	})

	it('keeps Collections untouched on Remain untouched', async () => {
		choose('Remain untouched')
		await openDefaults()
		await fireEvent.press(await screen.findByText('Headlines'))

		await waitFor(() => expect(patches).toContainEqual({ view: 'headlines' }))
		expect(collectionsPatches).toEqual([])
	})

	it('sets the default sort', async () => {
		await openDefaults()
		await fireEvent.press(await screen.findByText('By name (A-Z)'))

		await waitFor(() => expect(patches).toEqual([{ sort: 'name' }]))
	})

	it('sorts Tags by count, kept in the settings', async () => {
		const sorts = []
		data.list_tags = ({ sort }) => (sorts.push(sort), [])
		await openDefaults()
		await fireEvent.press(await screen.findByText('By number of bookmarks'))
		await waitFor(() => expect(patches).toEqual([{ tags_sort: 'count' }]))
		await screen.unmount()
		sorts.length = 0
		// Another device sorted by count: the phone takes the settings' sort
		data.get_settings = [{ ...original.get_settings[0], tags_sort: 'count' }]

		await renderApp()
		await screen.findByText('Projects')

		await waitFor(() => expect(sorts).toContain('count'))
		expect(sorts).not.toContain('name')
	})

	it('turns sorting searches by relevance off', async () => {
		await openDefaults()
		const toggle = await screen.findByLabelText('Sort by relevance')
		expect(toggle.props.value).toBe(true)

		await fireEvent(toggle, 'valueChange', false)

		await waitFor(() => expect(patches).toEqual([{ search_by_relevance: false }]))
		expect(screen.getByLabelText('Sort by relevance').props.value).toBe(false)
	})
})
