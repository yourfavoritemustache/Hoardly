import React, { useState, useCallback } from 'react'
import t from '~t'
import { useDispatch } from 'react-redux'
import { loginWithPassword } from '~data/actions/user'

import { Helmet } from 'react-helmet'
import { useNavigate } from 'react-router-dom'
import { Layout, Text, Label } from '~co/common/form'
import Button from '~co/common/button'
import Alert from '~co/common/alert'

export default function AccountLogin() {
	const dispatch = useDispatch()
	const navigate = useNavigate()
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState('')

	const onChangeEmailField = useCallback((e) => setEmail(e.target.value), [])
	const onChangePasswordField = useCallback((e) => setPassword(e.target.value), [])

	// Once signed in, the account Redirect leaves this page; { tfa } means a TOTP code is still needed
	const onSubmit = useCallback(
		(e) => {
			e.preventDefault()
			setLoading(true)
			setError('')
			dispatch(
				loginWithPassword(
					{ email, password },
					(res) => res?.tfa && navigate(`/account/tfa/login/${res.tfa}`),
					(e) => {
						setLoading(false)
						setError(e.message)
					},
				),
			)
		},
		[email, password],
	)

	return (
		<form onSubmit={onSubmit}>
			<Helmet>
				<title>{t.s('signIn')}</title>
			</Helmet>

			<Layout>
				{error ? <Alert variant='danger'>{error}</Alert> : null}

				<Label>{t.s('email')}</Label>
				<Text
					type='email'
					name='email'
					autoFocus
					required
					autoComplete='username'
					autoCapitalize='none'
					spellCheck='false'
					value={email}
					onChange={onChangeEmailField}
				/>

				<Label>{t.s('password')}</Label>
				<Text
					type='password'
					name='password'
					required
					autoComplete='current-password'
					value={password}
					onChange={onChangePasswordField}
				/>

				<Button as='input' type='submit' variant='primary' data-block disabled={loading} value={t.s('signIn')} />
			</Layout>
		</form>
	)
}
