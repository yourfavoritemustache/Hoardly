import t from 't'
import { Linking, Alert } from 'react-native'
import Api from 'data/modules/api'

export default async function SystemBrowser({ bookmark }) {
	try {
		// An uploaded file opens through a link the session makes, valid for a minute
		const link = bookmark.fileType ? (await Api._get(`raindrop/${bookmark._id}/file`)).url : bookmark.link

		return await Linking.openURL(link)
	} catch (e) {
		Alert.alert(t.s('error'), e?.message || e.toString())
	}
}
