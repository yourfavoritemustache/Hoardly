import t from 't'
import { Alert } from 'react-native'
import { useDispatch, useStore } from 'react-redux'
import Api from 'data/modules/api'
import { refresh } from 'data/actions/collections'
import { refresh as refreshSpace } from 'data/actions/bookmarks'

import Goto from 'co/goto'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// The web merges the Collections selected into the outermost one; on the phone, this one into the one picked.
// Same endpoint (api.merge_collections): its Bookmarks and nested Collections move there, then it is deleted.
export default function CollectionMerge({ _id, title, navigation }) {
	const dispatch = useDispatch()
	const store = useStore()

	const merge = (to) =>
		Api._put('collections/merge', { ids: [_id], to }).then(() => {
			dispatch(refresh())
			dispatch(refreshSpace(String(to)))
			navigation.popToTop()
		}, showError)

	const onSelect = (to) => {
		// A Group is no Collection to merge into
		if (!(to > 0)) return
		const into = store.getState().collections.items[to]?.title
		Alert.alert(`${t.s('merge')} ${title} → ${into}?`, t.s('mergeInfo'), [
			{ text: t.s('cancel'), style: 'cancel' },
			{ text: t.s('merge'), style: 'destructive', onPress: () => merge(to) },
		])
	}

	return (
		<Goto
			last
			icon='git-merge'
			label={t.s('mergeInto')}
			action=''
			onPress={() => navigation.navigate('collection/path', { _id, onSelect })}
		/>
	)
}
