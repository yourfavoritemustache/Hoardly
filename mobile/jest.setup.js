// Native modules Jest can't load, replaced by their own mocks or in-memory stand-ins
import 'react-native-gesture-handler/jestSetup'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'))
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'))
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'))

jest.mock('react-native-webview', () => ({ WebView: () => null }))
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: jest.fn() } }))
jest.mock('react-native-inappbrowser-reborn', () => {
	const InAppBrowser = { isAvailable: jest.fn(), open: jest.fn() }
	return { __esModule: true, default: InAppBrowser, InAppBrowser }
})
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn(), launchCamera: jest.fn() }))
jest.mock('@react-native-documents/picker', () => ({
	pick: jest.fn(),
	types: { csv: ['text/csv', 'text/comma-separated-values'] },
}))
jest.mock('@react-native-community/datetimepicker', () => ({
	__esModule: true,
	default: () => null,
	DateTimePickerAndroid: { open: jest.fn() },
}))
jest.mock('@react-native-community/progress-view', () => ({ ProgressView: () => null }))
jest.mock('react-native-config', () => ({}))
jest.mock('@react-native-clipboard/clipboard', () => require('@react-native-clipboard/clipboard/jest/clipboard-mock'))

// The app's own Kotlin modules
require('react-native').NativeModules.NativeBridge = { isTablet: false, appVersion: '0.0.0', openFileUrl: jest.fn() }
require('react-native').NativeModules.ShareViewController = { close: jest.fn(), data: jest.fn() }
// The phone's Reminder alarms, by Bookmark id; `granted` is what Android reports
const alarms = new Map()
require('react-native').NativeModules.Reminders = {
	alarms,
	granted: { notifications: true, exactAlarms: true },
	schedule: async (id, at, title, text) => void alarms.set(id, { id, at, title, text }),
	cancel: async (id) => void alarms.delete(id),
	cancelAll: async () => alarms.clear(),
	list: async () => [...alarms.values()],
	async permissions() {
		return this.granted
	},
	openSettings: jest.fn(),
}
beforeEach(() => alarms.clear())

jest.mock('react-native-localize', () => ({
	findBestLanguageTag: () => ({ languageTag: 'en', isRTL: false }),
	getLocales: () => [{ languageCode: 'en', languageTag: 'en', countryCode: 'US', isRTL: false }],
}))

// One in-memory store per MMKV id: the device storage, kept across app restarts within a test, wiped before each test
jest.mock('react-native-mmkv', () => {
	const stores = new Map()
	return {
		createMMKV: ({ id = 'default' } = {}) => {
			if (!stores.has(id)) stores.set(id, new Map())
			const store = stores.get(id)
			return {
				getString: (key) => store.get(key),
				set: (key, value) => store.set(key, value),
				remove: (key) => store.delete(key),
				getAllKeys: () => [...store.keys()],
				clearAll: () => store.clear(),
			}
		},
		__wipe: () => stores.forEach((store) => store.clear()),
	}
})
beforeEach(() => require('react-native-mmkv').__wipe())

// Each app render's Redux store keeps running after it unmounts, and would save its state into the next test's wiped
// storage. After each test, every store writes what it has pending and saves nothing more.
jest.mock('redux-persist', () => {
	const actual = jest.requireActual('redux-persist')
	const persistors = []
	return {
		...actual,
		persistStore: (...args) => {
			const persistor = actual.persistStore(...args)
			persistors.push(persistor)
			return persistor
		},
		__stopAll: async () => {
			for (const persistor of persistors.splice(0)) {
				await persistor.flush()
				persistor.pause()
			}
		},
	}
})
afterEach(() => require('redux-persist').__stopAll())
