import { store } from 'data'
import { oneAccess } from 'data/actions/bookmarks'
import chrome from './chrome'
import system from './system'

// Opens a Bookmark in the browser chosen in Settings (the in-app reader by default), an access; an uploaded file
// always opens in the app Android picks for it
export default async function ({ navigation, bookmark }) {
	const { browser } = store.getState().local
	store.dispatch(oneAccess(bookmark._id))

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
