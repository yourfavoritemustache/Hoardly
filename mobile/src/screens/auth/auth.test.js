import { Alert } from 'react-native'
import { screen, fireEvent, waitFor } from '@testing-library/react-native'
import { account, errors, client } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

beforeEach(() => {
	account.level = null
	account.factors = []
	delete errors.signInWithPassword
	client.calls.length = 0
})

async function signIn(email, password) {
	await renderApp()
	await fireEvent.press(await screen.findByText('Sign in'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Email'), email)
	await fireEvent.changeText(screen.getByPlaceholderText('Password'), password)
	await fireEvent.press(screen.getAllByText('Sign in').at(-1))
}

const authCalls = (name) => client.calls.filter(([n]) => n == name).map(([, args]) => args)

it('signs in with email and password and shows the home screen', async () => {
	await signIn('me@test.local', 'secret')

	expect(await screen.findByText('Projects')).toBeTruthy()
	expect(authCalls('signInWithPassword')).toEqual([{ email: 'me@test.local', password: 'secret' }])
})

it('has no sign-up, Google or Apple sign-in', async () => {
	await renderApp()

	await screen.findByText('Sign in')
	expect(screen.queryByText(/register|sign up|google|apple/i)).toBeNull()
})

it('asks for the TOTP code when the account has a verified factor', async () => {
	account.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
	await signIn('me@test.local', 'secret')

	await fireEvent.changeText(await screen.findByPlaceholderText('Enter an authenticator app code'), '123456')

	expect(await screen.findByText('Projects')).toBeTruthy()
	expect(authCalls('challengeAndVerify')).toEqual([{ factorId: 'f1', code: '123456' }])
})

it('shows a readable error on a wrong password', async () => {
	const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	errors.signInWithPassword = { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' }
	await signIn('me@test.local', 'wrong')

	await waitFor(() => expect(alert).toHaveBeenCalledWith('Error', 'Invalid login credentials'))
	expect(screen.getByPlaceholderText('Email')).toBeTruthy()
	expect(screen.queryByText('Projects')).toBeNull()
})

it('stays signed in after the app restarts', async () => {
	await signIn('me@test.local', 'secret')
	await screen.findByText('Projects')
	await screen.unmount()

	await renderApp()

	expect(await screen.findByText('Projects')).toBeTruthy()
	expect(screen.queryByText('Sign in')).toBeNull()
})

it('signs out from Settings back to the sign-in screen', async () => {
	await signIn('me@test.local', 'secret')
	await fireEvent.press(await screen.findByLabelText('Settings'))
	await fireEvent.press(await screen.findByText('Log out'))

	expect(await screen.findByText('Sign in')).toBeTruthy()
	expect(authCalls('signOut')).toEqual([{ scope: 'local' }])
})
