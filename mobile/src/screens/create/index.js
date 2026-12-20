import { useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import PropTypes from 'prop-types'
import PreventClose from 'co/navigation/preventClose'
import t from 't'

import useSave from './types'
import Loading from './loading'

function Create({ type, values, transparent, navigation, cancel, edit, openExisting }) {
	const [status, items, error] = useSave(type, values)

	//what to do on saved
	const closing = useRef(false)
	//a draft that was new or saving is a Bookmark just created, not one already saved
	const created = useRef(false)

	//react to status change
	useEffect(() => {
		if (status == 'new' || status == 'saving') created.current = true

		switch (status) {
			case 'error':
			case 'errorSaving':
				Alert.alert(t.s('error'), error?.message)
				navigation.goBack()
				break

			case 'new':
			case 'loaded':
			case 'removed':
				//with edit or openExisting, 'new' is only the moment before the draft saves
				if (closing.current || ((edit || openExisting) && status == 'new')) return
				closing.current = true
				//one Bookmark, saved or already there: its edit screen
				if ((edit || (openExisting && !created.current)) && items.length == 1 && items[0]?._id)
					navigation.replace('bookmark/edit', { _id: items[0]._id, saved: created.current })
				else setTimeout(navigation.goBack, 1500)
				break
		}
	}, [status, error, navigation, edit, openExisting, items])

	//cancel
	useEffect(() => {
		if (cancel) navigation.goBack()
	}, [cancel, navigation])

	return (
		<>
			{!!((status == 'loading' || status == 'saving') && !cancel) && <PreventClose />}
			<Loading status={status} transparent={transparent} navigation={navigation} />
		</>
	)
}

Create.propTypes = {
	type: PropTypes.oneOf(['url', 'file']),
	values: PropTypes.arrayOf(
		PropTypes.shape({
			link: PropTypes.string,
			file: PropTypes.shape({
				name: PropTypes.string.isRequired,
				uri: PropTypes.string.isRequired,
				type: PropTypes.string.isRequired,
			}),

			collectionId: PropTypes.number,
			//+any other item params
		}),
	).isRequired,
	//open the edit screen of the one Bookmark saved, instead of closing
	edit: PropTypes.bool,
	//open the edit screen only when the one Bookmark was already saved; a new one closes after saving
	openExisting: PropTypes.bool,
}

function CreateScreen({ route: { params = {} }, ...etc }) {
	return <Create {...etc} {...params} />
}

CreateScreen.options = {
	presentation: 'transparentModal',
	animation: 'fade',
	headerShown: false,
}

export default CreateScreen
