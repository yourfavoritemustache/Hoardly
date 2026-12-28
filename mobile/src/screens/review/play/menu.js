import { useEffect, useEffectEvent } from 'react'
import { BackHandler } from 'react-native'
import { useDispatch } from 'react-redux'
import t from 't'
import { oneAccess } from 'data/actions/bookmarks'

import Button from 'co/button'
import system from 'screens/browser/system'
import { Backdrop, MenuBar } from './style'

// What to do with the Bookmark shown, over the bottom of its card: reader view (with no `onReader`, there is no page to
// turn it on), open in the phone's default app, an access, or edit. A tap outside or the back gesture closes it.
export default function ReviewMenu({ item, reader, navigation, onReader, onClose }) {
	const dispatch = useDispatch()

	const close = useEffectEvent(onClose)
	useEffect(() => {
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			close()
			return true
		})
		return () => subscription.remove()
	}, [])

	const closeAnd = (action) => () => {
		onClose()
		action()
	}
	const onOpen = () => {
		dispatch(oneAccess(item._id))
		system({ bookmark: item })
	}
	const onEdit = () => navigation.navigate('bookmark/edit', { _id: item._id })

	return (
		<>
			<Backdrop accessibilityLabel={t.s('close')} onPress={onClose} />
			<MenuBar>
				{onReader ? (
					<Button
						icon='article'
						variant={reader ? 'fill' : 'line'}
						accessibilityLabel={t.s('reader')}
						accessibilityState={{ selected: reader }}
						onPress={closeAnd(onReader)}
					/>
				) : null}
				<Button icon='chrome' accessibilityLabel={t.s('openInBrowser')} onPress={closeAnd(onOpen)} />
				<Button icon='more' accessibilityLabel={t.s('edit')} onPress={closeAnd(onEdit)} />
			</MenuBar>
		</>
	)
}
