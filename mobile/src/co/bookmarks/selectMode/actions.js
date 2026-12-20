import { useMemo } from 'react'
import t from 't'
import { Alert } from 'react-native'
import { useSelector, useDispatch } from 'react-redux'
import { makeSelectMode } from 'data/selectors/bookmarks'
import { removeSelected } from 'data/actions/bookmarks'
import { downloadOffline } from 'modules/offline'

import { Wrap } from './actions.style'
import Action from './action'

export default function SelectModeActions({ spaceId, navigation }) {
	const dispatch = useDispatch()
	const getSelectMode = useMemo(() => makeSelectMode(), [])
	const { all, ids } = useSelector((state) => getSelectMode(state, spaceId))
	const count = ids.length

	const countLabel = all ? t.format('bookmarksCount', t.s('all')) : t.plural('bookmarksCount', count)

	const onRemove = () =>
		Alert.alert(`${t.s('remove')} ${countLabel}?`, '', [
			{
				text: t.s('remove') + ' ' + countLabel,
				style: 'destructive',
				onPress: () => dispatch(removeSelected(spaceId)),
			},
			{
				text: t.s('cancel'),
				style: 'cancel',
			},
		])

	const disabled = !all && !count

	return (
		<Wrap>
			<Action
				disabled={disabled}
				icon='folder-transfer'
				title={t.s('move')}
				onPress={() => navigation.navigate('bookmarks/move', { spaceId })}
			/>

			<Action
				disabled={disabled}
				icon='hashtag'
				title={t.s('addTags')}
				onPress={() => navigation.navigate('bookmarks/tag', { spaceId })}
			/>

			<Action
				disabled={disabled}
				icon='download-cloud-2'
				title={t.s('offline')}
				onPress={() => dispatch(downloadOffline(all ? { spaceId } : { ids }))}
			/>

			<Action disabled={disabled} icon='delete-bin' title={t.s('remove')} onPress={onRemove} />

			<Action
				disabled={disabled}
				icon='more'
				title={t.s('more')}
				onPress={() => navigation.navigate('bookmarks/more', { spaceId })}
			/>
		</Wrap>
	)
}
