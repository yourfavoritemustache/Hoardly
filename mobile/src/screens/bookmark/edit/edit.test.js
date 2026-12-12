import { render, screen } from '@testing-library/react-native'
import NavigationContainer from 'co/navigation/container'
import Stack from 'co/navigation/stack'
import { Bootstrap } from '../../../index'
import { account, data } from '../../../test/supabase'
import { Edit } from '..'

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

it('opens a Bookmark with its reminder, without Pro, highlights or AI suggestions', async () => {
	const Root = Bootstrap(() => (
		<NavigationContainer>
			<Stack.Navigator>
				<Stack.Screen name='bookmark/edit' component={Edit} initialParams={{ _id: 7 }} />
			</Stack.Navigator>
		</NavigationContainer>
	))
	await render(<Root />)

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(screen.getByText('Reminders')).toBeTruthy()
	expect(screen.queryByText('Only available with PRO account')).toBeNull()
	expect(screen.queryByText('Highlights')).toBeNull()
})
