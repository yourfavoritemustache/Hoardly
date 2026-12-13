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
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn(), types: {} }))
jest.mock('@react-native-community/datetimepicker', () => ({
	__esModule: true,
	default: () => null,
	DateTimePickerAndroid: { open: jest.fn() },
}))
jest.mock('@react-native-community/progress-view', () => ({ ProgressView: () => null }))
jest.mock('react-native-config', () => ({}))

// The app's own Kotlin modules
require('react-native').NativeModules.NativeBridge = { isTablet: false, appVersion: '0.0.0', openFileUrl: jest.fn() }
require('react-native').NativeModules.ShareViewController = { close: jest.fn(), getData: jest.fn() }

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
				clearAll: () => store.clear(),
			}
		},
		__wipe: () => stores.forEach((store) => store.clear()),
	}
})
beforeEach(() => require('react-native-mmkv').__wipe())
