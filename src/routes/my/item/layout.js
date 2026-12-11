import React, { useState, useCallback, useEffect } from 'react'
import { Outlet, useParams } from 'react-router-dom'
import sessionStorage from '~modules/sessionStorage'

import * as Reader from '~co/screen/splitview/reader'
import Toolbar from './toolbar'

export default function PageMyItemLayout({ tabs, item }) {
	const { '*': tab } = useParams()

	const [fullscreen, setFullscreen] = useState(false)
	const onFullscreenClick = useCallback(() => setFullscreen((f) => !f), [])

	useEffect(() => {
		sessionStorage.setItem('my-item-last-tab', tab)
	}, [tab])
	useEffect(
		() => () => {
			sessionStorage.removeItem('my-item-last-tab')
		},
		[],
	)

	return (
		<Reader.default fullscreen={fullscreen}>
			<Reader.Header data-no-shadow backTo='../' onFullscreenClick={onFullscreenClick}>
				<Toolbar item={item} tab={tab} tabs={tabs} />
			</Reader.Header>

			<Reader.Content>
				<Outlet />
			</Reader.Content>
		</Reader.default>
	)
}
