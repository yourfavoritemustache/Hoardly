import { iconOf } from 'data/modules/icons'
import { Container, Press } from './style'
import CollectionIcon from 'co/collections/item/icon'
import { iconHeight } from '../config'

// png is an icon's image URL, or empty for the default folder icon
export default function CollectionCoverItem({ png, onSelect }) {
	const onPress = () => {
		onSelect(png)
	}

	return (
		<Container>
			<Press accessibilityLabel={iconOf(png)} onPress={onPress}>
				{/* The default folder icon keeps its own size */}
				<CollectionIcon src={png} size={png ? iconHeight : undefined} />
			</Press>
		</Container>
	)
}
