import React, { useRef } from 'react'
import { useSelector } from 'react-redux'
import { query as getQuery, makeSelectMode } from '~data/selectors/bookmarks'
import { getUrlQuery } from '~data/helpers/bookmarks'
import Api from '~data/modules/api'
import { Error } from '~co/overlay/dialog'

import Popover, { Menu, MenuItem } from '~co/overlay/popover'

export default function BookmarksExportPopover({ spaceId = 0, pin, onClose }) {
	//space
	const query = useSelector((state) => getQuery(state, spaceId))

	//select mode
	const getSelectMode = useRef(makeSelectMode()).current
	const selectMode = useSelector((state) => getSelectMode(state, spaceId))

	// The selected ids, or with none, the whole space and its search, saved as a file
	const download = (format) => async () => {
		try {
			const ids = selectMode.ids.length ? `&ids=${encodeURIComponent(selectMode.ids.join(','))}` : ''
			const text = await Api._get(`raindrops/${parseInt(spaceId) || 0}/export.${format}${getUrlQuery(query)}${ids}`)
			const a = document.createElement('a')
			a.href = URL.createObjectURL(new Blob([text], { type: format == 'csv' ? 'text/csv' : 'text/html' }))
			a.download = `hoardly.${format}`
			a.click()
			// Revoked at once, Firefox may cancel the download
			setTimeout(() => URL.revokeObjectURL(a.href), 1000)
		} catch (e) {
			Error(e)
		}
	}

	return (
		<Popover pin={pin} onClose={onClose}>
			<Menu style={{ maxWidth: '250px' }}>
				<MenuItem onClick={download('html')}>HTML</MenuItem>
				<MenuItem onClick={download('csv')}>CSV</MenuItem>
			</Menu>
		</Popover>
	)
}
