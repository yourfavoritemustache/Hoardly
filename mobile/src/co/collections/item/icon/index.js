import { Image, Text } from 'react-native'
import { iconOf } from 'data/modules/icons'
import _size from 'modules/appearance/size'
import Icon from 'co/icon'

const icons = {
	0: 'cloud',
	'-1': 'inbox',
	'-2': 'download-cloud-2',
	'-99': 'delete-bin',
	'-100': 'add',
	default: 'folder',
}

let _styles = {}
function getStyle(size) {
	if (!_styles[size])
		_styles[size] = { width: (size || _size.height.icon) + 4, height: (size || _size.height.icon) + 4 }
	return _styles[size]
}

const emojiStyle = (size = _size.height.icon) => ({
	fontSize: size * 0.85,
	lineHeight: size + 4,
	textAlign: 'center',
	includeFontPadding: false,
})

const defaultSource = require('./defaultSource.png')

export default ({ collectionId, src, size, color, ...original }) => {
	// Hoardly's icons are emoji in SVG data URLs, which Android's Image can't draw
	const emoji = iconOf(src)
	if (emoji)
		return (
			<Text style={[getStyle(size), emojiStyle(size)]} {...original}>
				{emoji}
			</Text>
		)

	if (src)
		return (
			<Image
				source={{ uri: src }}
				resizeMethod='resize'
				// defaultSource={defaultSource}
				fadeDuration={0}
				style={getStyle(size)}
				{...original}
			/>
		)

	return (
		<Icon name={icons[collectionId] || icons.default} variant='fill' size={size || _size.height.icon} color={color} />
	)
}
