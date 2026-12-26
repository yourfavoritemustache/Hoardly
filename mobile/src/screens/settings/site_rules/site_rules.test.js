import { Alert } from 'react-native'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, client, data } from '../../../test/supabase'
import { renderApp } from '../../../test/render'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

const shipped = {
	instagram: { name: 'Instagram', pieces: ['name', 'handle'], title: '{handle}', description: '{name} {handle}' },
	github: { name: 'GitHub', pieces: ['repo', 'username'], title: '{repo}', description: '{username}' },
}
// The user's own formats by Site, as the server keeps them for every app
let saved
const rules = () =>
	Object.entries(shipped).map(([site, rule]) => ({ site, ...rule, ...saved[site], changed: site in saved }))

const original = { ...data }
const onlineRpc = client.rpc
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	saved = {}
	data.get_site_rules = rules
	data.save_site_rule = ({ site, ...formats }) => ((saved[site] = formats), rules())
	data.reset_site_rule = ({ site }) => (delete saved[site], rules())
	data.preview_site_rule = ({ title, description }) => ({
		title: `Title of ${title}`,
		description: `Description of ${description}`,
	})
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Settings'))
	await fireEvent.press(await screen.findByText('Site rules'))
})
afterEach(() => {
	client.rpc = onlineRpc
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
})

// The server refuses `name`, or never answers it (status 0), as supabase-js reports both
const fail = (name, status, message) => {
	client.rpc = async (fn, args) =>
		fn == name ? { data: null, error: { message, code: '' }, status } : onlineRpc(fn, args)
}

const openGitHub = async () => {
	await fireEvent.press(await screen.findByText('GitHub'))
	return screen.findByLabelText('Title')
}

it('lists the Sites, marking the changed ones', async () => {
	expect(await screen.findByText('Instagram')).toBeTruthy()
	expect(screen.getByText('GitHub')).toBeTruthy()
	expect(screen.queryByText('Changed')).toBeNull()

	await fireEvent.changeText(await openGitHub(), 'Repo {repo}')
	await fireEvent.press(screen.getByText('Save'))
	await waitFor(() => expect(saved.github).toBeTruthy())
	// Back to the list, as the phone's back gesture reports it
	await fireEvent(screen.getByLabelText('Title'), 'dismissed', { nativeEvent: { dismissCount: 1 } })

	expect(await screen.findByText('Changed')).toBeTruthy()
})

it('saves typed formats and shows them as saved by any app', async () => {
	saved.github = { title: 'Web {repo}', description: '{username}' }
	const title = await openGitHub()
	expect(title.props.value).toBe('Web {repo}')
	expect(screen.getByLabelText('Description').props.value).toBe('{username}')

	await fireEvent.changeText(title, 'Phone {repo}')
	await fireEvent.changeText(screen.getByLabelText('Description'), 'By {username}')
	await fireEvent.press(screen.getByText('Save'))

	await waitFor(() => expect(saved.github).toEqual({ title: 'Phone {repo}', description: 'By {username}' }))
	expect(Alert.alert).not.toHaveBeenCalled()
})

it('puts a tapped piece at the cursor, at the end of a format never focused', async () => {
	const title = await openGitHub()
	const [inTitle, inDescription] = screen.getAllByText('{username}')

	await fireEvent.press(inDescription)
	expect(screen.getByLabelText('Description').props.value).toBe('{username}{username}')

	await fireEvent.changeText(title, 'A  B')
	// Android reports where the tap put the cursor before the focus
	await fireEvent(title, 'selectionChange', { nativeEvent: { selection: { start: 2, end: 2 } } })
	await fireEvent(title, 'focus')
	await fireEvent.press(inTitle)
	expect(screen.getByLabelText('Title').props.value).toBe('A {username} B')
	expect(screen.getByLabelText('Title').props.selection).toEqual({ start: 12, end: 12 })

	// A second one follows the first
	await fireEvent.press(screen.getAllByText('{repo}')[0])
	expect(screen.getByLabelText('Title').props.value).toBe('A {username}{repo} B')
})

it('puts a piece at the start when the first tap leaves the cursor there', async () => {
	// Android reports no cursor move then: it was at the start already
	await fireEvent(await openGitHub(), 'focus')
	await fireEvent.press(screen.getAllByText('{username}')[0])
	expect(screen.getByLabelText('Title').props.value).toBe('{username}{repo}')
})

it('forgets the cursor of the replaced text after a reset', async () => {
	const title = await openGitHub()
	await fireEvent.changeText(title, 'Repo {repo}')
	await fireEvent(title, 'selectionChange', { nativeEvent: { selection: { start: 3, end: 3 } } })
	await fireEvent(title, 'focus')

	await fireEvent.press(screen.getByText('Reset to default'))
	await waitFor(() => expect(screen.getByLabelText('Title').props.value).toBe('{repo}'))
	await fireEvent.press(screen.getAllByText('{username}')[0])

	expect(screen.getByLabelText('Title').props.value).toBe('{repo}{username}')
})

it('updates the preview while typing', async () => {
	const title = await openGitHub()
	expect(await screen.findByText('Title of {repo}')).toBeTruthy()

	await fireEvent.changeText(title, 'Repo {repo}')

	expect(await screen.findByText('Title of Repo {repo}')).toBeTruthy()
	expect(screen.getByText('Description of {username}')).toBeTruthy()
	expect(saved).toEqual({})
})

it('refuses an unknown piece, naming the ones the Site has', async () => {
	await fireEvent.changeText(await openGitHub(), '{repo} {foo}')

	expect(
		await screen.findByText("Can't be saved: this Site has no piece {foo}. Its pieces: {repo}, {username}"),
	).toBeTruthy()
	await fireEvent.press(screen.getByText('Save'))
	expect(saved).toEqual({})
})

it('resets to the shipped formats', async () => {
	saved.github = { title: 'Mine', description: 'Mine too' }
	await openGitHub()

	await fireEvent.press(screen.getByText('Reset to default'))

	await waitFor(() => expect(screen.getByLabelText('Title').props.value).toBe('{repo}'))
	expect(screen.getByLabelText('Description').props.value).toBe('{username}')
	expect(saved).toEqual({})
})

it.each([
	['Save', 'save_site_rule'],
	['Reset to default', 'reset_site_rule'],
])('%s without a connection says the change was not saved and keeps what was typed', async (button, fn) => {
	await fireEvent.changeText(await openGitHub(), 'Repo {repo}')
	fail(fn, 0, 'TypeError: Network request failed')

	await fireEvent.press(screen.getByText(button))

	await waitFor(() =>
		expect(Alert.alert).toHaveBeenCalledWith("The change wasn't saved", 'No connection. Try again when online.'),
	)
	expect(screen.getByLabelText('Title').props.value).toBe('Repo {repo}')

	// Back online, the same text can be saved
	client.rpc = onlineRpc
	await fireEvent.press(screen.getByText('Save'))
	await waitFor(() => expect(saved.github?.title).toBe('Repo {repo}'))
})

it('says why the server refused a format', async () => {
	await fireEvent.changeText(await openGitHub(), 'Repo {repo}')
	fail('save_site_rule', 400, 'A format can have up to 500 characters')

	await fireEvent.press(screen.getByText('Save'))

	await waitFor(() =>
		expect(Alert.alert).toHaveBeenCalledWith("The change wasn't saved", 'A format can have up to 500 characters'),
	)
})

it('says when the formats of a Site can’t be loaded without a connection', async () => {
	await screen.findByText('GitHub')
	fail('get_site_rules', 0, 'TypeError: Network request failed')

	await fireEvent.press(screen.getByText('GitHub'))

	expect(await screen.findByText('No connection. Try again when online.')).toBeTruthy()
	expect(screen.queryByLabelText('Title')).toBeNull()
})
