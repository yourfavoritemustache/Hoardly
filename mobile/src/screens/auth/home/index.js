import { Image } from 'react-native'
import t from 't'

import { Form } from 'co/form'
import Goto from 'co/goto'
import { WelcomeView, IntroView, IntroTitle, IntroSubtitle } from './style'

function AuthWelcome({ navigation }) {
	const onLogin = () => navigation.navigate('login')

	return (
		<WelcomeView>
			<IntroView>
				<Image source={require('./assets/logoBig.png')} fadeDuration={0} />
				<IntroTitle>{t.s('welcome')} Hoardly</IntroTitle>
				<IntroSubtitle>{t.s('raindropTagline')}</IntroSubtitle>
			</IntroView>

			<Form>
				<Goto last icon='mail' variant='fill' label={t.s('signIn')} onPress={onLogin} />
			</Form>
		</WelcomeView>
	)
}

AuthWelcome.options = {
	headerShown: false,
}

export default AuthWelcome
