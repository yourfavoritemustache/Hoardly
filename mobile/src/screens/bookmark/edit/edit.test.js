import { Alert, Linking, NativeModules, PermissionsAndroid } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import Share from 'react-native-share'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import NavigationContainer from 'co/navigation/container'
import Stack from 'co/navigation/stack'
import { Bootstrap } from '../../../index'
import { account, data, signed } from '../../../test/supabase'
import { Edit, Tags } from '..'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

beforeEach(() => {
	account.level = 'aal1'
	account.factors = []
	data.get_bookmark = [
		{
			id: 7,
			title: 'Example',
			description: 'About it',
			url: 'https://example.com/a',
			domain: 'example.com',
			cover_url: null,
			favicon_url: null,
			images: [],
			note: '',
			favorite: false,
			type: 'article',
			position: null,
			created_at: '2026-12-08T10:00:00+00:00',
			updated_at: '2026-12-08T11:00:00+00:00',
			collection_id: null,
			deleted_at: null,
			remind_at: null,
			needs_details: false,
			tags: [],
			issues: [],
		},
	]
})

// The fake's answers before any test adds its own
const original = { ...data }
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
	Share.open.mockClear()
	DateTimePickerAndroid.open.mockReset()
})

const renderEdit = async (params = {}) => {
	const Root = Bootstrap(() => (
		<NavigationContainer>
			<Stack.Navigator>
				<Stack.Screen name='bookmark/edit' component={Edit} initialParams={{ _id: 7, ...params }} />
				<Stack.Screen name='bookmark/tags' component={Tags} />
			</Stack.Navigator>
		</NavigationContainer>
	))
	await render(<Root />)
}

it('opens a Bookmark with its reminder, without Pro, highlights or AI suggestions', async () => {
	await renderEdit()

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(screen.getByText('Reminders')).toBeTruthy()
	expect(screen.queryByText('Only available with PRO account')).toBeNull()
	expect(screen.queryByText('Highlights')).toBeNull()
})

// 2026-12-09, at an hour and minute of the phone's time zone
const at = (hours, minutes) => new Date(2026, 11, 9, hours, minutes).toISOString()

it('shows when it was last accessed and how many times, and counts its opening as one', async () => {
	const accesses = []
	data.record_access = ({ id }) => (accesses.push(id), null)
	data.get_bookmark = [{ ...data.get_bookmark[0], accessed_at: at(8, 5), access_count: 3 }]
	await renderEdit()

	expect(await screen.findByText('Last accessed Dec 9, 2026, 8:05 AM')).toBeTruthy()
	expect(screen.getByText('Times accessed 3')).toBeTruthy()
	// Recorded before the Bookmark loaded, so the counts shown include this opening
	expect(accesses).toEqual([7])
})

it('shows a Bookmark never accessed as such', async () => {
	data.record_access = null
	await renderEdit()

	expect(await screen.findByText('Never accessed')).toBeTruthy()
	expect(screen.getByText('Times accessed 0')).toBeTruthy()
})

it('counts no access when it opens right after saving', async () => {
	const accesses = []
	data.record_access = ({ id }) => (accesses.push(id), null)
	await renderEdit({ saved: true })

	expect(await screen.findByText('Times accessed 0')).toBeTruthy()
	expect(accesses).toEqual([])
})

it('shows a placeholder where a Bookmark has no cover', async () => {
	await renderEdit()

	expect(await screen.findByLabelText('No cover')).toBeTruthy()
})

it('shows the cover, not the placeholder, when a Bookmark has one', async () => {
	data.get_bookmark = [{ ...data.get_bookmark[0], cover_url: 'https://example.com/a.png' }]
	await renderEdit()

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(screen.queryByLabelText('No cover')).toBeNull()
})

it('scrolls a Note taller than its field, and leaves the drag to the page for a shorter one', async () => {
	data.get_bookmark = [{ ...data.get_bookmark[0], note: 'A long note' }]
	await renderEdit()
	await screen.findByDisplayValue('A long note')

	// What the phone reports once the text is laid out
	const layOut = (height) =>
		fireEvent(screen.getByDisplayValue('A long note'), 'contentSizeChange', {
			nativeEvent: { contentSize: { width: 300, height } },
		})
	const note = () => screen.getByDisplayValue('A long note').props

	await layOut(400)
	expect(note()).toMatchObject({ disallowInterruption: true, shouldCancelWhenOutside: false })

	await layOut(60)
	expect(note()).toMatchObject({ disallowInterruption: false, shouldCancelWhenOutside: true })
})

it('saves an edited title and Tags through the adapter', async () => {
	const patches = []
	data.update_bookmark = ({ patch }) => {
		patches.push(patch)
		return [{ ...data.get_bookmark[0], ...patch }]
	}
	await renderEdit()

	await fireEvent.changeText(await screen.findByDisplayValue('Example'), 'Renamed')
	await fireEvent.press(screen.getByText('Tags'))
	const field = await screen.findByPlaceholderText('Add tags...')
	// A comma adds the Tag typed
	await fireEvent.changeText(field, 'python,')
	// Submitting the empty field saves and goes back
	await fireEvent(field, 'submitEditing')

	await waitFor(() => expect(patches).toHaveLength(1))
	expect(patches[0]).toMatchObject({ title: 'Renamed', tags: ['python'] })
	// Back on the edit screen, which lists the Tag
	await waitFor(() => expect(screen.queryByPlaceholderText('Add tags...')).toBeNull())
	expect(screen.getByText('python')).toBeTruthy()
})

it('sets a Reminder from the date, then the time, picked', async () => {
	const patches = []
	data.update_bookmark = ({ patch }) => {
		patches.push(patch)
		return [{ ...data.get_bookmark[0], ...patch }]
	}
	// The owner picks 20 December, then 09:30
	DateTimePickerAndroid.open.mockImplementation(({ mode, value, onValueChange }) => {
		const picked = new Date(value)
		if (mode == 'date') picked.setFullYear(2026, 11, 20)
		else picked.setHours(9, 30, 0, 0)
		onValueChange({ type: 'set' }, picked)
	})
	await renderEdit()

	await fireEvent.press(await screen.findByText('Reminders'))
	await fireEvent.press(screen.getByText('Custom date'))
	expect(screen.getByLabelText('Clear reminder')).toBeTruthy()
	await screen.unmount()

	await waitFor(() => expect(patches).toHaveLength(1))
	const date = new Date(patches[0].remind_at)
	expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()]).toEqual([
		2026, 11, 20, 9, 30,
	])
})

it('sets a Reminder from a preset, keeping the time of day', async () => {
	const patches = []
	data.update_bookmark = ({ patch }) => {
		patches.push(patch)
		return [{ ...data.get_bookmark[0], ...patch }]
	}
	await renderEdit()

	const before = new Date()
	await fireEvent.press(await screen.findByText('Reminders'))
	for (const preset of ['Tonight', 'Tomorrow', 'Next week', 'In 1 month', 'Custom date'])
		expect(screen.getByText(preset)).toBeTruthy()
	await fireEvent.press(screen.getByText('Tomorrow'))
	expect(screen.queryByText('Next week')).toBeNull()
	await screen.unmount()

	await waitFor(() => expect(patches).toHaveLength(1))
	// A day after the presets showed, give or take the test's own time
	const tomorrow = new Date(before)
	tomorrow.setDate(tomorrow.getDate() + 1)
	expect(Date.parse(patches[0].remind_at) - tomorrow).toBeGreaterThanOrEqual(-1000)
	expect(Date.parse(patches[0].remind_at) - tomorrow).toBeLessThan(60000)
})

it('clears a Reminder', async () => {
	data.get_bookmark[0].remind_at = '2026-12-20T09:00:00+00:00'
	const patches = []
	data.update_bookmark = ({ patch }) => {
		patches.push(patch)
		return [{ ...data.get_bookmark[0], ...patch }]
	}
	await renderEdit()

	await fireEvent.press(await screen.findByLabelText('Clear reminder'))
	// The edit screen saves as it closes
	await screen.unmount()

	await waitFor(() => expect(patches).toEqual([expect.objectContaining({ remind_at: null })]))
})

describe('Refresh', () => {
	const refreshes = []
	const patches = []
	beforeEach(() => {
		refreshes.length = patches.length = 0
		data.update_bookmark = ({ patch }) => (patches.push(patch), [{ ...data.get_bookmark[0], ...patch }])
		// Waiting for the page's details until the server has them
		data.refresh_bookmark = (args) => (refreshes.push(args), [{ ...data.get_bookmark[0], needs_details: true }])
	})

	it.each([
		['Refresh image', true],
		['Refresh all fields', false],
	])('%s saves first, then asks the server', async (choice, image_only) => {
		const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
		await renderEdit()

		await fireEvent.changeText(await screen.findByDisplayValue('Example'), 'Renamed')
		await fireEvent.press(screen.getByText('Refresh'))
		await alert.mock.calls[0][2].find((b) => b.text == choice).onPress()

		await waitFor(() => expect(refreshes).toEqual([{ id: 7, image_only }]))
		expect(patches[0]).toMatchObject({ title: 'Renamed' })
		// Refresh all fields empties what the page fills again
		if (!image_only) expect(patches[1]).toMatchObject({ title: 'https://example.com/a', description: '' })
		expect(await screen.findByText('Refreshing…')).toBeTruthy()
	})

	it('downloads an uploaded file instead', async () => {
		jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		signed.length = 0
		Object.assign(data.get_bookmark[0], { type: 'file', url: null, file_path: 'u1/a.pdf', file_name: 'a.pdf' })
		await renderEdit()

		await fireEvent.press(await screen.findByText('Download'))

		// A link named after the file, so the browser saves it
		await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith('https://files.test/signed'))
		expect(signed).toEqual([['u1/a.pdf', { download: 'a.pdf' }]])
	})

	it('is not offered for an uploaded file', async () => {
		Object.assign(data.get_bookmark[0], { type: 'file', url: null, file_path: 'u1/a.pdf', file_name: 'a.pdf' })
		await renderEdit()

		expect(await screen.findByText('Copy link to clipboard')).toBeTruthy()
		expect(screen.queryByText('Refresh')).toBeNull()
	})
})

it('shows the Issue log, its dates in the format of the saved date', async () => {
	data.get_bookmark[0].created_at = at(10, 0)
	data.get_bookmark[0].issues = [
		{
			reason: 'Page answered 503 (server error)',
			retry_at: at(10, 5),
			created_at: at(10, 1),
		},
	]
	await renderEdit()

	expect(
		await screen.findByText('Page answered 503 (server error) · Dec 9, 2026, 10:01 AM, retrying Dec 9, 2026, 10:05 AM'),
	).toBeTruthy()
	expect(screen.getByText('Saved Dec 9, 2026, 10:00 AM')).toBeTruthy()
})

it('marks a Duplicate and opens the original', async () => {
	const copy = data.get_bookmark[0]
	data.get_bookmark = ({ id }) => [id == 3 ? { ...copy, id: 3, title: 'Original' } : copy]
	data.find_bookmarks = [3, 7]
	await renderEdit()

	await fireEvent.press(await screen.findByText('Open original'))

	expect(await screen.findByDisplayValue('Original')).toBeTruthy()
})

it('shows no Duplicate marker on the original', async () => {
	data.find_bookmarks = [7, 9]
	await renderEdit()

	await screen.findByDisplayValue('Example')
	expect(screen.queryByText('Open original')).toBeNull()
})

it('copies the link', async () => {
	const setString = jest.spyOn(Clipboard, 'setString').mockImplementation(() => {})
	await renderEdit()

	await fireEvent.press(await screen.findByText('Copy link to clipboard'))

	expect(setString).toHaveBeenCalledWith('https://example.com/a')
})

it('shares the link to another app', async () => {
	await renderEdit()

	await fireEvent.press(await screen.findByText('Share'))

	await waitFor(() =>
		expect(Share.open).toHaveBeenCalledWith(
			expect.objectContaining({ url: 'https://example.com/a', title: 'Example' }),
		),
	)
})

describe('Reminder notifications', () => {
	const { Reminders } = NativeModules
	// The server keeps get_bookmark's row: changed by update_bookmark, Trashed, restored; reminder:true lists it while it
	// has a Reminder outside Trash
	const row = () => data.get_bookmark[0]
	beforeEach(() => {
		data.update_bookmark = ({ patch }) => (data.get_bookmark = [{ ...row(), ...patch }])
		data.delete_bookmarks = () => (data.get_bookmark = [{ ...row(), deleted_at: '2026-12-12T00:00:00+00:00' }])
		data.restore_bookmarks = () => (data.get_bookmark = [{ ...row(), deleted_at: null }])
		data.list_bookmarks = ({ search }) =>
			search != 'reminder:true'
				? original.list_bookmarks
				: [row()].filter((r) => r.remind_at && !r.deleted_at).map((r) => ({ ...r, count: 1 }))
		jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted')
	})
	afterEach(() => (Reminders.granted = { notifications: true, exactAlarms: true }))

	const pickDecember20 = () =>
		DateTimePickerAndroid.open.mockImplementation(({ mode, value, onValueChange }) => {
			const picked = new Date(value)
			if (mode == 'date') picked.setFullYear(2026, 11, 20)
			else picked.setHours(9, 30, 0, 0)
			onValueChange({ type: 'set' }, picked)
		})

	it('schedules a Reminder set here, asking for notifications', async () => {
		pickDecember20()
		await renderEdit()

		await fireEvent.press(await screen.findByText('Reminders'))
		await fireEvent.press(screen.getByText('Custom date'))
		await screen.unmount()

		await waitFor(() => expect(Reminders.alarms.get(7)).toMatchObject({ title: 'Example' }))
		expect(new Date(Reminders.alarms.get(7).at).getDate()).toBe(20)
		expect(PermissionsAndroid.request).toHaveBeenCalledWith('android.permission.POST_NOTIFICATIONS')
	})

	it.each([
		['notifications', { notifications: false, exactAlarms: true }],
		['exactAlarms', { notifications: true, exactAlarms: false }],
	])('says when %s are off, with a way to the setting', async (setting, granted) => {
		Reminders.granted = granted
		const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
		pickDecember20()
		await renderEdit()

		await fireEvent.press(await screen.findByText('Reminders'))
		await fireEvent.press(screen.getByText('Custom date'))

		await waitFor(() => expect(alert).toHaveBeenCalled())
		alert.mock.calls[0][2].find((b) => b.text == 'Open settings').onPress()
		expect(Reminders.openSettings).toHaveBeenCalledWith(setting)
	})

	it('says so only once, not at every Reminder', async () => {
		Reminders.granted = { notifications: false, exactAlarms: true }
		const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
		pickDecember20()
		await renderEdit()

		await fireEvent.press(await screen.findByText('Reminders'))
		await fireEvent.press(screen.getByText('Custom date'))
		await waitFor(() => expect(alert).toHaveBeenCalledTimes(1))
		await fireEvent.press(screen.getByText('Reminders'))
		await waitFor(() => expect(PermissionsAndroid.request).toHaveBeenCalledTimes(2))

		expect(alert).toHaveBeenCalledTimes(1)
	})

	it('cancels a cleared Reminder', async () => {
		row().remind_at = '2026-12-20T09:00:00+00:00'
		await Reminders.schedule(7, Date.parse('2026-12-20T09:00:00Z'), 'Example', '')
		await renderEdit()

		await fireEvent.press(await screen.findByLabelText('Clear reminder'))
		await screen.unmount()

		await waitFor(() => expect(Reminders.alarms.size).toBe(0))
	})

	it('cancels a Reminder moved to Trash, and schedules it again when restored', async () => {
		row().remind_at = '2026-12-20T09:00:00+00:00'
		await Reminders.schedule(7, Date.parse('2026-12-20T09:00:00Z'), 'Example', '')
		await renderEdit()

		await fireEvent.press(await screen.findByText('Move to Trash'))
		await waitFor(() => expect(Reminders.alarms.size).toBe(0))
		await screen.unmount()

		await renderEdit()
		await fireEvent.press(await screen.findByText('Restore'))
		await waitFor(() => expect(Reminders.alarms.has(7)).toBe(true))
	})
})

it('restores a Bookmark from Trash', async () => {
	const trashed = data.get_bookmark[0]
	trashed.deleted_at = '2026-12-12T00:00:00+00:00'
	const restored = []
	data.restore_bookmarks = ({ selection: { ids } }) => restored.push(...ids)
	data.update_bookmark = () => [{ ...trashed, deleted_at: null }]
	await renderEdit()

	await fireEvent.press(await screen.findByText('Restore'))

	await waitFor(() => expect(screen.queryByText('Restore')).toBeNull())
	expect(restored).toEqual([7])
})
