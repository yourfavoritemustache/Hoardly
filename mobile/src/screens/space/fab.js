import t from 't'
import { Alert } from 'react-native'
import { useSelector } from 'react-redux'
import { useRoute } from '@react-navigation/native'

import { Fab } from 'co/button'

export default function SpaceFab({ navigation, spaceId }) {
	const selectModeEnabled = useSelector((state) => state.bookmarks.selectMode.enabled)
	const route = useRoute()

	// An Android alert holds three buttons: the last one is the main choice
	const onFabTap = () =>
		Alert.alert(t.s('create'), undefined, [
			{ text: t.s('cancel'), style: 'cancel' },
			{ text: t.s('reportProblem'), onPress: () => navigation.navigate('report', { page: route.name }) },
			{
				text: t.s('newBookmark'),
				onPress: () => navigation.navigate('bookmark/add', { collectionId: spaceId || -1 }),
			},
		])

	if (selectModeEnabled) return null

	return <Fab icon='add' accessibilityLabel={t.s('add')} onPress={onFabTap} />
}
