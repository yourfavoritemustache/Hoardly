import system from '../system'

import shareBookmark from 'co/bookmarks/item/share'
import Button from 'co/button'
import { Toolbar } from './style'

export default function OpenInternalFooter({ navigation, bookmark, view }) {
	const onBack = () => navigation.pop()

	const onFont = () => navigation.navigate('browser/font')

	const onShare = () => shareBookmark(bookmark)

	const onOpen = () => system({ bookmark })

	const onEdit = () => navigation.navigate('bookmark/edit', { _id: bookmark._id })

	return (
		<Toolbar>
			<Button icon='arrow-left' color='text.secondary' onPress={onBack} />

			{view == 'article' ? <Button icon='font-size' onPress={onFont} /> : null}

			<Button icon='share' onPress={onShare} />

			<Button icon='chrome' onPress={onOpen} />

			<Button icon='more' onPress={onEdit} />
		</Toolbar>
	)
}
