import React, { useState, useCallback } from 'react'
import t from '~t'
import { useDispatch } from 'react-redux'
import { loginWithTFA } from '~data/actions/user'

import { Link, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet'
import { Layout, Text, Buttons } from '~co/common/form'
import Button from '~co/common/button'
import Header, { Title } from '~co/common/header'
import Alert from '~co/common/alert'

// token is the TOTP factor id from sign-in. Lost authenticator: delete the factor in the Supabase dashboard.
export default function PageAccountTfaLogin() {
	const { token } = useParams()
	const dispatch = useDispatch()
	const [code, setCode] = useState('')
	const [valid, setValid] = useState(false)
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState('')

	const onChangeCodeField = useCallback((e) => {
		setCode(e.target.value)
		setValid(e.target.validity.valid)

		if (e.target.value.length == 6) e.target.closest('form').requestSubmit()
	}, [])

	const onSubmit = useCallback(
		(e) => {
			e.preventDefault()
			setLoading(true)
			setError('')
			dispatch(
				loginWithTFA({ token, code }, undefined, (e) => {
					setLoading(false)
					setError(e.message)
				}),
			)
		},
		[token, code],
	)

	return (
		<>
			<Helmet>
				<title>{t.s('tfa')}</title>
			</Helmet>

			<form onSubmit={onSubmit}>
				<Header data-no-shadow>
					<Title>{t.s('tfa')}</Title>
				</Header>

				<Layout>
					{error ? <Alert variant='danger'>{error}</Alert> : null}

					<Text
						autoFocus
						required
						type='text'
						inputMode='numeric'
						pattern='[0-9]*'
						autoComplete='one-time-code'
						name='code'
						placeholder={t.s('enterTotp')}
						value={code}
						onChange={onChangeCodeField}
					/>

					<Buttons>
						<Button as='input' type='submit' variant='primary' value={t.s('signIn')} disabled={!valid || loading} />

						<Button as={Link} variant='outline' to='/account/login'>
							{t.s('cancel')}
						</Button>
					</Buttons>
				</Layout>
			</form>
		</>
	)
}
