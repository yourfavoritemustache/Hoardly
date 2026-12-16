import t from 't'
import { Alert, Linking } from 'react-native'
import Api from 'data/modules/api'

import Goto from 'co/goto'

// As the web's Download: a one-minute link named after the file, which the browser saves
export default function BookmarkEditActionDownload({ item: { _id, type } }) {
	if (type != 'file') return null

	const onPress = () =>
		Api._get(`raindrop/${_id}/file?download`)
			.then(({ url }) => Linking.openURL(url))
			.catch((error) => Alert.alert(t.s('error'), error?.message))

	return <Goto label={t.s('download')} icon='download-2' action='' onPress={onPress} />
}
