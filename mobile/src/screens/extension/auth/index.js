import { useEffect } from 'react'
import t from 't'
import { useSelector } from 'react-redux'
import { userStatus } from 'data/selectors/user'
import { Wrap, Message } from './style'
import Button, { Buttons } from 'co/button'

function ExtensionAuth({ navigation }) {
	const authorized = useSelector((state) => userStatus(state).authorized)

	//signed in (on login or tfa above): carry on with the share
	useEffect(() => {
		if (authorized == 'yes') navigation.reset({ index: 0, routes: [{ name: 'extension/init' }] })
	}, [authorized, navigation])

	return (
		<Wrap>
			<Message>{t.s('startToSave')}</Message>

			<Buttons vertical>
				<Button background='color.accent' bold onPress={() => navigation.navigate('login')} title={t.s('signIn')} />
				<Button onPress={navigation.goBack} title={t.s('close')} />
			</Buttons>
		</Wrap>
	)
}
ExtensionAuth.options = {
	animation: 'fade',
	headerShown: false,
}

export default ExtensionAuth
