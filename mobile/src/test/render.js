import { render } from '@testing-library/react-native'
import { Bootstrap } from '../index'
import App from '../app'

// The whole app with a fresh Redux store, as src/index.js starts it
export async function renderApp() {
	const Root = Bootstrap(App)
	return await render(<Root />)
}
