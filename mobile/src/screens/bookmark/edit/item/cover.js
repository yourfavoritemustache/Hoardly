import { Tap } from './cover.style'
import Cover from 'co/bookmarks/item/view/cover'
import { constants } from 'co/bookmarks/item/view/style'

export default function BookmarkEditCover({ _id = 0, item: { cover, link, domain }, navigation }) {
	const onPress = () => navigation.navigate('bookmark/cover', { _id })

	return (
		<Tap onPress={onPress}>
			<Cover
				src={cover == '<screenshot>' ? '' : cover}
				link={link}
				domain={domain}
				width={constants.list.coverWidth}
				height={constants.list.coverHeight}
			/>
		</Tap>
	)
}
