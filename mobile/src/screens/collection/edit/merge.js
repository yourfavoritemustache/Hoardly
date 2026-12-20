import t from 't'
import { Alert } from 'react-native'
import { useDispatch, useStore } from 'react-redux'
import { unselectAll, selectOne, mergeSelected } from 'data/actions/collections'

import Goto from 'co/goto'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// The same merge of the selected Collections as the web, with this one alone selected:
// its Bookmarks and nested Collections move into the one picked, then it is deleted
export default function CollectionMerge({ _id, title, navigation }) {
	const dispatch = useDispatch()
	const store = useStore()

	const merge = (to) => {
		dispatch(unselectAll())
		dispatch(selectOne(_id, false))
		dispatch(
			mergeSelected(
				to,
				() => navigation.popToTop(),
				(error) => {
					dispatch(unselectAll())
					showError(error)
				},
			),
		)
	}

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
