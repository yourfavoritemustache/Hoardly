import { View } from 'react-native'
import t from 't'
import Swipeable, { Button } from 'co/list/swipeable'
import { Touchable } from 'react-native-gesture-handler'

import ListView from './list'
import SimpleView from './simple'
import GridView from './grid'

const flexOne = { flex: 1 }

export default function BookmarkView({ view, onItemPress, viewHide = [], highlight = {}, ...props }) {
	const etc = { ...props, viewHide, highlight }

	const leftActions = () => [
		<Button
			key='select'
			icon='checkbox-multiple'
			background='color.yellow'
			color='black'
			accessibilityLabel={t.s('select')}
			onPress={etc.onSelect}
		/>,

		// A Bookmark in Trash can't be edited
		...(etc.item.collectionId != -99
			? [
					<Button
						key='reminder'
						icon='notification-4'
						background='color.reminder'
						accessibilityLabel={t.s('addReminder')}
						onPress={etc.onReminder}
					/>,
				]
			: []),
	]

	const rightActions = () => [
		<Button
			key='offline'
			icon='download-cloud-2'
			background='color.green'
			accessibilityLabel={t.s('downloadOffline') + ' ' + etc.item.title}
			onPress={etc.onDownload}
		/>,

		<Button key='share' icon='share' accessibilityLabel={t.s('share')} onPress={etc.onShare} />,

		<Button
			key='move'
			icon='folder-shared'
			background='color.purple'
			accessibilityLabel={t.s('move')}
			onPress={etc.onMove}
		/>,

		<Button
			key='remove'
			icon='delete-bin'
			background='color.danger'
			accessibilityLabel={t.s('remove')}
			onPress={etc.onRemove}
		/>,
	]

	switch (view) {
		case 'grid':
		case 'masonry': {
			return (
				<View style={flexOne}>
					<Touchable androidRipple={{}} onPress={onItemPress}>
						<GridView {...etc} />
					</Touchable>
				</View>
			)
		}

		default: {
			return (
				<Swipeable
					left={etc.showActions && !etc.selectModeEnabled ? leftActions : undefined}
					right={etc.showActions && !etc.selectModeEnabled ? rightActions : undefined}
				>
					<Touchable androidRipple={{}} onPress={onItemPress}>
						{view == 'simple' ? SimpleView(etc) : ListView(etc)}
					</Touchable>
				</Swipeable>
			)
		}
	}
}
