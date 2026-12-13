import { InAppBrowser } from 'react-native-inappbrowser-reborn'
import system from './system'

// A Chrome custom tab; without one, the system browser
export default async function ChromeBrowser({ bookmark }) {
	try {
		return await InAppBrowser.open(bookmark.link, {
			enableUrlBarHiding: true,
			showTitle: true,
			enableDefaultShare: true,
			hasBackButton: true,
			forceCloseOnRedirection: false,
			showInRecents: true,
		})
	} catch (e) {
		return system({ bookmark })
	}
}
