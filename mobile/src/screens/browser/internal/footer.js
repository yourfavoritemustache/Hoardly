import t from 't'
import system from '../system'

import shareBookmark from 'co/bookmarks/item/share'
import Button from 'co/button'
import { Toolbar } from './style'

export default function OpenInternalFooter({ navigation, bookmark, reader, onReader }) {
	const onBack = () => navigation.pop()

	const onShare = () => shareBookmark(bookmark)

	const onOpen = () => system({ bookmark })

	const onEdit = () => navigation.navigate('bookmark/edit', { _id: bookmark._id })

	return (
		<Toolbar>
			<Button icon='arrow-left' color='text.secondary' onPress={onBack} />

			<Button
				icon='article'
				variant={reader ? 'fill' : 'line'}
				accessibilityLabel={t.s('reader')}
				accessibilityState={{ selected: reader }}
				onPress={onReader}
			/>

			<Button icon='share' accessibilityLabel={t.s('share')} onPress={onShare} />

			<Button icon='chrome' accessibilityLabel={t.s('openInBrowser')} onPress={onOpen} />

			<Button icon='more' accessibilityLabel={t.s('edit')} onPress={onEdit} />
		</Toolbar>
	)
}
