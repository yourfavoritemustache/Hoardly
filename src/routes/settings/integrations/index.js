import React, { useEffect, useState } from 'react'
import t from '~t'
import Api from '~data/modules/api'

import { Helmet } from 'react-helmet'
import { Header } from '~co/screen/splitview/main'
import { Title } from '~co/common/header'
import { Layout, Label, SubLabel, Text, Buttons, Title as FormTitle } from '~co/common/form'
import { Item, ItemTitle, ItemInfo, ItemActions } from '~co/common/list'
import Button from '~co/common/button'
import Icon from '~co/common/icon'
import { Confirm, Error } from '~co/overlay/dialog'

const when = (date) => (date ? new Date(date).toLocaleString() : 'never')

// Personal tokens for the owner's scripts: the list, a form to make one (shown once) and revoke
export default function SettingsIntegrations() {
	const [tokens, setTokens] = useState([])
	const [name, setName] = useState('')
	const [created, setCreated] = useState(null)
	const [loading, setLoading] = useState(false)

	const load = () => Api._get('tokens').then(({ items }) => setTokens(items), Error)
	useEffect(() => {
		load()
	}, [])

	const onCreate = (e) => {
		e.preventDefault()
		setLoading(true)
		Api._post('tokens', { name })
			.then(({ item }) => {
				setCreated(item)
				setName('')
				return load()
			}, Error)
			.finally(() => setLoading(false))
	}

	const onRevoke = async ({ id, name }) => {
		if (!(await Confirm(t.s('areYouSure'), { ok: t.s('remove') + ' ' + name }))) return
		if (created?.id == id) setCreated(null)
		Api._del(`token/${id}`).then(load, Error)
	}

	return (
		<>
			<Helmet>
				<title>{t.s('integrations')}</title>
			</Helmet>
			<Header data-fancy>
				<Title>{t.s('integrations')}</Title>
			</Header>

			<Layout>
				<FormTitle>Personal tokens</FormTitle>
				<SubLabel>
					Scripts send the token as <code>X-Hoardly-Token</code>, beside the publishable key as <code>apikey</code>. A
					token has full access to your account.
				</SubLabel>

				{tokens.map((token) => (
					<Item key={token.id}>
						<ItemTitle>{token.name}</ItemTitle>
						<ItemInfo>
							Created {when(token.created_at)} · Last change {when(token.last_used_at)}
						</ItemInfo>
						<ItemActions>
							<Button title={t.s('remove')} onClick={() => onRevoke(token)}>
								<Icon name='trash' />
							</Button>
						</ItemActions>
					</Item>
				))}

				{created && (
					<>
						<Label>{created.name}</Label>
						<Text readOnly autoFocus value={created.token} onFocus={(e) => e.target.select()} />
						<SubLabel>Copy it now: it is not shown again.</SubLabel>
					</>
				)}

				<form onSubmit={onCreate}>
					<Layout>
						<Label>{t.s('name')}</Label>
						<Text required disabled={loading} value={name} onChange={(e) => setName(e.target.value)} />
						<Buttons>
							<Button as='input' type='submit' variant='primary' disabled={loading} value={t.s('create')} />
						</Buttons>
					</Layout>
				</form>
			</Layout>
		</>
	)
}
