import { store } from 'data'
import chrome from './chrome'
import system from './system'

// Opens a Bookmark in the browser chosen in Settings; an uploaded file always opens in the app Android picks for it
export default async function ({ navigation, bookmark }) {
	const { browser } = store.getState().local

	if (bookmark.fileType) return system({ bookmark })

	switch (browser) {
		case 'chrome':
			return chrome({ bookmark })
		case 'system':
			return system({ bookmark })
		default:
			navigation.navigate('browser/internal', { bookmark })
	}
}
