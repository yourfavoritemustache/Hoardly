import React, { useState } from 'react'
import { emojiOf } from '~data/modules/icons'

import { ItemIcon } from '~co/common/list'
import Icon from '~co/common/icon'
import Preloader from '~co/common/preloader'

const CollectionIcon = React.memo(({ _id, cover, active, loading }) => {
	const [failed, setFailed] = useState()
	if (loading) return <Preloader />

	const src = cover && cover[0]
	if (src && src != failed) {
		// Flags are wider than tall: shown whole, not cropped
		return <img src={src} alt='★' style={{ objectFit: 'contain' }} onError={() => setFailed(src)} />
	}

	// The image can't be loaded: the emoji itself, else the default icon
	const emoji = src && emojiOf(src)
	if (emoji) return <span style={{ lineHeight: 1 }}>{emoji}</span>

	var name = '',
		prefix = active ? '_active' : ''

	switch (_id) {
		case 0:
			name = 'cloud' + prefix
			break
		case -1:
			name = 'inbox' + prefix
			break
		case -99:
			name = 'trash' + prefix
			break
		case -100:
		case -101:
			name = 'add' + prefix
			break
		default:
			name = 'default_collection' + prefix
			break
	}

	return <Icon name={name} />
})

export default ({ className, ...etc }) => (
	<ItemIcon className={className}>
		<CollectionIcon {...etc} />
	</ItemIcon>
)
