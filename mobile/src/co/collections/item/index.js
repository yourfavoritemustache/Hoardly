import { memo } from 'react'
import t from 't'
import { mediumFade } from 'co/style/animation'
import Swipeable, { Button } from 'co/list/swipeable'
import { Touchable } from 'react-native-gesture-handler'
import { useDispatch } from 'react-redux'
import { downloadOffline } from 'modules/offline'

import View from './view'

function CollectionItemContainer(props) {
	const { item, expandable, expandEmpty, navigation, onItemPress, onToggle } = props
	const dispatch = useDispatch()

	const onToggleTap = () => {
		mediumFade()
		onToggle(item._id)
	}

	const onPress = () => (expandEmpty && expandable && !item.count ? onToggleTap() : onItemPress(item))

	const onAddNestedTap = () => navigation.navigate('collection/add', { parentId: item._id })

	const onEditTap = () => navigation.navigate('collection/edit', item)

	const onRemoveCollectionTap = () => navigation.navigate('collection/remove', item)

	const onDownloadTap = () => dispatch(downloadOffline({ collectionIds: [item._id] }))

	const rightActions = () => {
		const {
			access: { level },
		} = item

		return [
			<Button
				key='offline'
				icon='download-cloud-2'
				accessibilityLabel={t.s('downloadOffline') + ' ' + item.title}
				background='color.green'
				onPress={onDownloadTap}
			/>,

			...(level >= 3
				? [
						<Button
							key='add'
							icon='folder-add'
							accessibilityLabel={t.s('createSubFolder') + ' ' + item.title}
							onPress={onAddNestedTap}
						/>,

						<Button
							key='edit'
							icon='edit-box'
							accessibilityLabel={t.s('edit') + ' ' + item.title}
							background='color.blue'
							onPress={onEditTap}
						/>,
					]
				: []),

			<Button
				key='remove'
				icon='delete-bin'
				accessibilityLabel={t.s('remove') + ' ' + item.title}
				background='color.danger'
				onPress={onRemoveCollectionTap}
			/>,
		]
	}

	return (
		<Swipeable right={item._id > 0 ? rightActions : undefined}>
			<Touchable androidRipple={{}} onPress={onPress}>
				<View {...props} onToggle={onToggleTap} />
			</Touchable>
		</Swipeable>
	)
}

export default memo(CollectionItemContainer)
