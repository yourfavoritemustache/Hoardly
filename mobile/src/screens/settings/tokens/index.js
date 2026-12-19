import { useEffect, useState } from 'react'
import t from 't'
import { Alert } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import Api from 'data/modules/api'

import { shortDateTime } from 'modules/format/date'
import { Form, FormSection, Input, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'
import Button, { Buttons } from 'co/button'

const showError = (error) => Alert.alert(t.s('error'), error?.message)
const when = (date) => (date ? shortDateTime(date) : t.s('never'))

// Personal tokens for the owner's scripts, through the same endpoints as the web's Settings › Integrations
function SettingsTokens() {
	const [tokens, setTokens] = useState([])
	const [name, setName] = useState('')
	const [created, setCreated] = useState(null)
	const [loading, setLoading] = useState(false)

	const load = () => Api._get('tokens').then(({ items }) => setTokens(items), showError)
	useEffect(() => {
		load()
	}, [])

	const onCreate = () => {
		if (!name.trim()) return
		setLoading(true)
		Api._post('tokens', { name })
			.then(({ item }) => {
				setCreated(item)
				setName('')
				return load()
			}, showError)
			.finally(() => setLoading(false))
	}

	const onRevoke = ({ id, name }) =>
		Alert.alert(t.s('areYouSure'), '', [
			{ text: t.s('cancel'), style: 'cancel' },
			{
				text: `${t.s('remove')} ${name}`,
				style: 'destructive',
				onPress: () => {
					if (created?.id == id) setCreated(null)
					Api._del(`token/${id}`).then(load, showError)
				},
			},
		])

	return (
		<ScrollForm>
			<SectionText>{t.s('personalTokensInfo')}</SectionText>

			{tokens.length ? (
				<Form>
					{tokens.map((token, i) => (
						<Goto
							key={token.id}
							last={i == tokens.length - 1}
							icon='key-2'
							label={token.name}
							subLabel={t.format('personalTokenDates', when(token.created_at), when(token.last_used_at))}
							action='delete-bin'
							actionLabel={`${t.s('remove')} ${token.name}`}
							onActionPress={() => onRevoke(token)}
						/>
					))}
				</Form>
			) : null}

			{created ? (
				<>
					<FormSection>
						<SectionText>{created.name}</SectionText>
					</FormSection>
					<Form>
						<Goto icon='key-2' label={created.token} action='' />
						<Goto
							last
							icon='file-copy'
							label={t.s('personalTokenCopy')}
							action=''
							onPress={() => Clipboard.setString(created.token)}
						/>
					</Form>
					<SectionText>{t.s('personalTokenShownOnce')}</SectionText>
				</>
			) : null}

			<FormSection />
			<Form>
				<Input
					last
					editable={!loading}
					value={name}
					placeholder={t.s('name')}
					returnKeyType='done'
					onChangeText={setName}
					onSubmitEditing={onCreate}
				/>
			</Form>
			<Buttons vertical>
				<Button
					bold
					background='color.accent'
					disabled={!name.trim() || loading}
					onPress={onCreate}
					title={t.s('create')}
				/>
			</Buttons>
		</ScrollForm>
	)
}

SettingsTokens.options = {
	title: t.s('personalTokens'),
}

export default SettingsTokens
