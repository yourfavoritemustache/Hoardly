import { Alert } from 'react-native'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, functionAnswers, invoked } from '../../test/supabase'
import { renderApp } from '../../test/render'
// The release PR bumps it
import { version } from '../../../package.json'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

// Picks one of an Alert's buttons by its text
const choose = (text) =>
	jest
		.spyOn(Alert, 'alert')
		.mockImplementation((title, message, buttons) => buttons.find((b) => b.text == text).onPress?.())

const openReport = async () => {
	choose('Report a problem')
	await fireEvent.press(await screen.findByLabelText('Add'))
	await screen.findByPlaceholderText('Title (required)')
}

beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	invoked.length = 0
	await renderApp()
})

afterEach(() => {
	delete functionAnswers['create-issue']
	jest.restoreAllMocks()
})

it('offers New bookmark or Report a problem on the + button', async () => {
	choose('New bookmark')
	await fireEvent.press(await screen.findByLabelText('Add'))
	expect(await screen.findByPlaceholderText('Enter URL')).toBeTruthy()
	expect(Alert.alert.mock.calls[0][2].map((b) => b.text)).toEqual(['Cancel', 'Report a problem', 'New bookmark'])
})

it('files a report with where it comes from, then links the issue', async () => {
	functionAnswers['create-issue'] = { data: { number: 7, url: 'https://github.com/o/r/issues/7' }, error: null }
	await openReport()

	await fireEvent.changeText(screen.getByPlaceholderText('Title (required)'), 'Cover missing')
	await fireEvent.changeText(screen.getByPlaceholderText('Description (optional)'), 'Blank cover')
	await fireEvent.press(screen.getByText('Send'))

	expect(await screen.findByText('Report filed: issue #7')).toBeTruthy()
	expect(invoked).toEqual([
		[
			'create-issue',
			{
				title: 'Cover missing',
				description: 'Blank cover',
				context: expect.objectContaining({ platform: 'Android', page: 'space/home', appVersion: version }),
			},
		],
	])
	expect(invoked[0][1].context.window).toMatch(/^\d+x\d+$/)
})

it('keeps what was typed when the report fails', async () => {
	functionAnswers['create-issue'] = { data: null, error: { message: 'Edge Function returned a non-2xx status code' } }
	await openReport()

	await fireEvent.changeText(screen.getByPlaceholderText('Title (required)'), 'Cover missing')
	await fireEvent.press(screen.getByText('Send'))

	expect(await screen.findByText("Couldn't file the report. Try again.")).toBeTruthy()
	expect(screen.getByPlaceholderText('Title (required)').props.value).toBe('Cover missing')
})

it('sends nothing without a title', async () => {
	await openReport()
	await fireEvent.press(screen.getByText('Send'))
	await waitFor(() => expect(invoked).toEqual([]))
})
