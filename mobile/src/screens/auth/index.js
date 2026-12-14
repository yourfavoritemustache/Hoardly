import Stack from 'co/navigation/stack'
import Home from './home'
import Login from './login'
import TFA from './tfa'

export { Home, Login, TFA }

//the sign-in screens, for the app and the share sheet; call as {authScreens()}: a navigator takes only Screen elements
export const authScreens = () => (
	<>
		<Stack.Screen name='home' component={Home} options={Home.options} />
		<Stack.Screen name='login' component={Login} options={Login.options} />
		<Stack.Screen name='tfa' component={TFA} options={TFA.options} />
	</>
)
