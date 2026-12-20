import { memo } from 'react'
import t from 't'
import { useDispatch } from 'react-redux'
import { mediumFade } from 'co/style/animation'
import Swipeable, { Button } from 'co/list/swipeable'
import { downloadOffline } from 'modules/offline'

import View from './view'

function GroupItemContainer(props) {
	const { _id, title, navigation, groupToggle, onItemPress } = props
	const dispatch = useDispatch()

	const onPress = () => onItemPress(props)

	const onToggle = () => {
		mediumFade()
		groupToggle(_id)
	}

	const onAdd = () =>
		navigation.navigate('collection/add', {
			parentId: _id,
			onSuccess: onItemPress,
		})

	const onMore = () => navigation.navigate('group/edit', { _id })

	const rightActions = () => (
		<Button
			icon='download-cloud-2'
			accessibilityLabel={t.s('downloadOffline') + ' ' + title}
			background='color.green'
			onPress={() => dispatch(downloadOffline({ groupId: _id }))}
		/>
	)

	return (
		<Swipeable right={rightActions}>
			<View {...props} onToggle={onToggle} onAdd={onAdd} onMore={onMore} onItemPress={onPress} />
		</Swipeable>
	)
}

export default memo(GroupItemContainer)
