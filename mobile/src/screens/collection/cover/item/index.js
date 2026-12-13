import { iconOf } from 'data/modules/icons'
import { Container, Press } from './style'
import CollectionIcon from 'co/collections/item/icon'
import { iconHeight } from '../config'

// png is an icon's data URL, or empty for the default folder icon
export default function CollectionCoverItem({ png, onSelect }) {
	const onPress = () => {
		onSelect(png)
	}

	return (
		<Container>
			<Press accessibilityLabel={iconOf(png)} onPress={onPress}>
				<CollectionIcon src={png} size={png ? iconHeight : undefined} />
			</Press>
		</Container>
	)
}
