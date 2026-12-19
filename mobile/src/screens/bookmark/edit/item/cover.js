import { Tap, Placeholder } from './cover.style'
import Cover from 'co/bookmarks/item/view/cover'
import Icon from 'co/icon'
import { constants } from 'co/bookmarks/item/view/style'

export default function BookmarkEditCover({ _id = 0, item: { cover, link, domain }, navigation }) {
	const onPress = () => navigation.navigate('bookmark/cover', { _id })
	const src = cover == '<screenshot>' ? '' : cover
	const { coverWidth: width, coverHeight: height } = constants.list

	return (
		<Tap onPress={onPress} accessibilityLabel={src ? undefined : 'No cover'}>
			{src ? (
				<Cover src={src} link={link} domain={domain} width={width} height={height} />
			) : (
				<Placeholder width={width} height={height}>
					<Icon name='image' />
				</Placeholder>
			)}
		</Tap>
	)
}
