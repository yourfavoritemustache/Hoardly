import { useState } from 'react'
import t from 't'
import { Alert, Linking } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import { useSelector, useDispatch } from 'react-redux'
import { user as getUser } from 'data/selectors/user'
import { logout, tfaConfigure, tfaVerify, tfaRevoke } from 'data/actions/user'

import { Form, FormSection, Input, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'
import Button, { Buttons } from 'co/button'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// Two-factor authentication and signing out everywhere, as the web's Settings › Account and 2FA
function SettingsAccount() {
	const dispatch = useDispatch()
	const {
		email,
		tfa: { enabled },
	} = useSelector(getUser)
	const [secret, setSecret] = useState('')
	const [code, setCode] = useState('')
	const [loading, setLoading] = useState(false)

	const done = () => {
		setSecret('')
		setCode('')
		setLoading(false)
	}
	const fail = (error) => {
		setLoading(false)
		showError(error)
	}

	const onTurnOn = () => {
		setLoading(true)
		dispatch(
			tfaConfigure(({ secret }) => {
				setSecret(secret)
				setLoading(false)
			}, fail),
		)
	}

	const onSubmit = () => {
		setLoading(true)
		dispatch(enabled ? tfaRevoke({ code }, done, fail) : tfaVerify({ code }, done, fail))
	}

	// The phone can't scan its own QR code: authenticator apps open otpauth links instead
	const onOpenApp = () =>
		Linking.openURL(`otpauth://totp/Hoardly:${encodeURIComponent(email)}?secret=${secret}&issuer=Hoardly`).catch(
			showError,
		)

	const codeInput = (
		<Form>
			<Input
				last
				editable={!loading}
				value={code}
				placeholder={t.s('enterTotp')}
				keyboardType='numeric'
				autoComplete='one-time-code'
				onChangeText={setCode}
				onSubmitEditing={onSubmit}
			/>
		</Form>
	)

	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{t.s('tfa')}</SectionText>
			</FormSection>
			<Form>
				<Goto
					last={enabled || secret}
					icon='shield-keyhole'
					label={t.s('tfa')}
					subLabel={t.s(enabled ? 'tfaOn' : 'tfaOff')}
					action=''
				/>
				{!enabled && !secret ? (
					<Goto last icon='add' label={t.s('tfaTurnOn')} action='' onPress={loading ? undefined : onTurnOn} />
				) : null}
			</Form>

			{secret ? (
				<>
					<SectionText>{t.s('tfaSecretInfo')}</SectionText>
					<Form>
						<Goto icon='key-2' label={secret} action='' />
						<Goto icon='file-copy' label={t.s('tfaCopySecret')} action='' onPress={() => Clipboard.setString(secret)} />
						<Goto last icon='external-link' label={t.s('tfaOpenApp')} onPress={onOpenApp} />
					</Form>
				</>
			) : null}

			{enabled || secret ? (
				<>
					{codeInput}
					<Buttons vertical>
						<Button
							bold
							background={enabled ? 'color.danger' : 'color.accent'}
							disabled={!code || loading}
							onPress={onSubmit}
							title={t.s(enabled ? 'disable' : 'continue')}
						/>
					</Buttons>
				</>
			) : null}

			<FormSection />
			<Form>
				<Goto
					last
					icon='logout-box'
					label={t.s('logOutOfAllDevices')}
					action=''
					onPress={() => dispatch(logout(true))}
				/>
			</Form>
		</ScrollForm>
	)
}

SettingsAccount.options = {
	title: t.s('account'),
}

export default SettingsAccount
