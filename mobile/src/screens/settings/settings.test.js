import { screen, fireEvent } from '@testing-library/react-native'
import { account } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Settings'))
})

it('lists only the entries Hoardly has', async () => {
	expect(await screen.findByText('Log out')).toBeTruthy()
	for (const gone of ['Help', 'Support', 'Backups', 'Import', 'Used space', 'Blog'])
		expect(screen.queryByText(gone)).toBeNull()
})

// Language is left out: the menu shows it on Android only and Jest renders as iOS
it.each([
	['Open in browser', 'Chrome'],
	['Theme', 'Midnight'],
	['Share extension', 'Save automatically'],
])('%s opens its screen', async (entry, content) => {
	await fireEvent.press(await screen.findByText(entry))
	expect(await screen.findByText(content)).toBeTruthy()
})
