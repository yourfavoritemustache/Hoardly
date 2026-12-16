import t from 't'
import { Alert } from 'react-native'
import { useDispatch } from 'react-redux'
import { oneReparse } from 'data/actions/bookmarks'

import Goto from 'co/goto'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// As the web's Refresh: image only, or all fields; it saves unsaved edits first, as the answer replaces the draft
export default function BookmarkEditActionRefresh({ item: { _id, type, reparse }, save }) {
	const dispatch = useDispatch()

	if (type == 'file') return null

	const refresh = async (imageOnly) => {
		if (await save()) dispatch(oneReparse(_id, undefined, showError, imageOnly))
	}

	const onPress = () =>
		Alert.alert(t.s('refresh'), '', [
			{ text: t.s('cancel'), style: 'cancel' },
			{ text: t.s('refreshImage'), onPress: () => refresh(true) },
			{ text: t.s('refreshAllFields'), onPress: () => refresh(false) },
		])

	return (
		<Goto
			label={t.s('refresh')}
			subLabel={reparse ? t.s('refreshing') : ''}
			icon='refresh'
			action=''
			onPress={reparse ? undefined : onPress}
		/>
	)
}
