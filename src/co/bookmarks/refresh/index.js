import React, { useRef, useState } from 'react'
import t from '~t'

import Button from '~co/common/button'
import Icon from '~co/common/icon'
import Preloader from '~co/common/preloader'
import Popover, { Menu, MenuItem } from '~co/overlay/popover'

// Refresh button with its choice; onRefresh(imageOnly). Uploaded files have no page to fetch.
export default function BookmarkRefresh({ link, fileType, reparse, onRefresh, variant = 'outline' }) {
	const pin = useRef(null)
	const [menu, setMenu] = useState(false)

	if (fileType || !link) return null

	const pick = (imageOnly) => () => onRefresh(imageOnly)

	return (
		<>
			<Button
				ref={pin}
				data-button='refresh'
				variant={variant}
				title={t.s('refresh')}
				disabled={reparse}
				onClick={(e) => {
					e.preventDefault()
					setMenu(true)
				}}
			>
				{reparse ? <Preloader /> : <Icon name='refresh' />}
			</Button>

			{menu && (
				<Popover pin={pin} onClose={() => setMenu(false)}>
					<Menu>
						<MenuItem onClick={pick(true)}>{t.s('refreshImage')}</MenuItem>
						<MenuItem onClick={pick(false)}>{t.s('refreshAllFields')}</MenuItem>
					</Menu>
				</Popover>
			)}
		</>
	)
}
