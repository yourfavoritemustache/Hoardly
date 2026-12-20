//polyfills: first, before supabase-js loads
import 'react-native-url-polyfill/auto'

//react + navigation
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { AppRegistry, AppState, I18nManager, LogBox } from 'react-native'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { enableFreeze } from 'react-native-screens'

//redux
import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/es/integration/react'
import { withLocalReducer } from 'data'
import supabase from 'data/modules/supabase'
import localReducers from 'local/reducers'
import { all } from 'redux-saga/effects'
import { setStandIn } from 'data/modules/api'
import reminders from 'modules/reminders/saga'
import { syncReminders } from 'modules/reminders'
import offline from 'modules/offline/saga'
import { standIn } from 'modules/offline'
import { flush } from 'modules/offline/queue'

//styles
import Appearance from 'modules/appearance'
import Translate from 'modules/translate/component'

enableFreeze()

//refresh the Supabase token only while the app is in the foreground
AppState.addEventListener('change', (state) =>
	state == 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
)

//without a network, Bookmarks come from the downloads
setStandIn(standIn)

//disable RTL
I18nManager.allowRTL(false)

//some screens take a callback param (collection/add, collection/cover, collection/path): fine while the
//navigation state is never persisted and deep links reach only screens without one (app.js linking)
LogBox.ignoreLogs(['Non-serializable values were found in the navigation state'])

//common bootstrap logic
const flexOne = { flex: 1 }
export function Bootstrap(Component) {
	//init redux
	const storage = withLocalReducer(localReducers, function* () {
		yield all([reminders(), offline()])
	})

	//do not use <StrictMode> here, otherwise whole app re-renders twice O_o
	return () => (
		<Provider store={storage.store}>
			<PersistGate persistor={storage.persistor}>
				<Translate>
					<Appearance>
						<SafeAreaProvider style={flexOne} initialMetrics={initialWindowMetrics}>
							<GestureHandlerRootView style={flexOne}>
								<KeyboardProvider>
									<Component />
								</KeyboardProvider>
							</GestureHandlerRootView>
						</SafeAreaProvider>
					</Appearance>
				</Translate>
			</PersistGate>
		</Provider>
	)
}

//register targets
AppRegistry.registerComponent('app', () => Bootstrap(require('./app').default))

AppRegistry.registerComponent('extension', () => Bootstrap(require('./extension').default))

//the periodic background sync (reminders/ReminderSyncJob.kt), on the session kept in MMKV: changes made offline are
//sent first, so the Reminders they set are scheduled
AppRegistry.registerHeadlessTask('ReminderSync', () => () => flush().then(syncReminders))
