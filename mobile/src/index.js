//polyfills: first, before supabase-js loads
import 'react-native-url-polyfill/auto'

//react + navigation
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { AppRegistry, AppState, I18nManager } from 'react-native'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { enableFreeze } from 'react-native-screens'

//redux
import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/es/integration/react'
import { withLocalReducer } from 'data'
import supabase from 'data/modules/supabase'
import localReducers from 'local/reducers'
import reminders from 'modules/reminders/saga'
import { syncReminders } from 'modules/reminders'

//styles
import Appearance from 'modules/appearance'
import Translate from 'modules/translate/component'

enableFreeze()

//refresh the Supabase token only while the app is in the foreground
AppState.addEventListener('change', (state) =>
	state == 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
)

//disable RTL
I18nManager.allowRTL(false)

//common bootstrap logic
const flexOne = { flex: 1 }
export function Bootstrap(Component) {
	//init redux
	const storage = withLocalReducer(localReducers, reminders)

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

//the periodic background sync (reminders/ReminderSyncJob.kt), on the session kept in MMKV
AppRegistry.registerHeadlessTask('ReminderSync', () => syncReminders)
