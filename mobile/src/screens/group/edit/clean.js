import t from 't'
import { Alert } from 'react-native'
import { useDispatch } from 'react-redux'
import { clean } from 'data/actions/collections'

import Goto from 'co/goto'

// As the web's Group menu: every Collection holding no Bookmark outside Trash, in any Group
export default function EditGroupClean({ navigation }) {
	const dispatch = useDispatch()

	const onPress = () =>
		Alert.alert(t.s('removeAllEmptyCollections'), t.s('areYouSure'), [
			{ text: t.s('cancel'), style: 'cancel' },
			{
				text: t.s('remove'),
				style: 'destructive',
				onPress: () => {
					dispatch(clean(undefined, (error) => Alert.alert(t.s('error'), error?.message)))
					navigation.goBack()
				},
			},
		])

	return <Goto last icon='delete-bin' label={t.s('removeAllEmptyCollections')} action='' onPress={onPress} />
}
