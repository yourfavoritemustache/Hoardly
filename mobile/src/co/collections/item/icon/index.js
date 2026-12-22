import { useState } from 'react'
import { Image, Text } from 'react-native'
import { emojiOf } from 'data/modules/icons'
import { iconSource } from 'modules/offline'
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
	const [failed, setFailed] = useState()

	if (src && src != failed)
		return (
			<Image
				source={{ uri: iconSource(src) }}
				onError={() => setFailed(src)}
				resizeMethod='resize'
				// defaultSource={defaultSource}
				fadeDuration={0}
				style={getStyle(size)}
				{...original}
			/>
		)

	// The image can't be loaded: the emoji itself, else the default icon
	const emoji = emojiOf(src)
	if (emoji)
		return (
			<Text style={[getStyle(size), emojiStyle(size)]} {...original}>
				{emoji}
			</Text>
		)

	return (
		<Icon name={icons[collectionId] || icons.default} variant='fill' size={size || _size.height.icon} color={color} />
	)
}
