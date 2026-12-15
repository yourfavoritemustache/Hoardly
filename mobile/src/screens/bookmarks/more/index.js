import { useMemo } from 'react'
import t from 't'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import { useSelector, useDispatch } from 'react-redux'
import { importantSelected, removeTagsSelected } from 'data/actions/bookmarks'
import { makeSelectMode, query } from 'data/selectors/bookmarks'

import { Form, ScrollForm } from 'co/form'
import Goto from 'co/goto'
import { askExport } from 'co/bookmarks/export'

// The select mode's other bulk actions, as the web's More menu (an Android alert holds only three buttons)
function BookmarksMoreSelected({ route: { params = {} }, navigation }) {
	const dispatch = useDispatch()
	const { spaceId } = params

	const getSelectMode = useMemo(() => makeSelectMode(), [])
	const { ids } = useSelector((state) => getSelectMode(state, spaceId))
	const spaceQuery = useSelector((state) => query(state, spaceId))

	const run = (action) => () => {
		dispatch(action)
		navigation.goBack()
	}

	const onRemoveTags = () =>
		Alert.alert(t.s('removeAllTags'), t.s('areYouSure'), [
			{ text: t.s('cancel'), style: 'cancel' },
			{ text: t.s('removeAllTags'), style: 'destructive', onPress: run(removeTagsSelected(spaceId)) },
		])

	return (
		<ScrollForm>
			<Form>
				<Goto icon='heart-3' label={t.s('addToFavorites')} action='' onPress={run(importantSelected(spaceId))} />
				<Goto
					last
					icon='heart-3'
					variant='fill'
					label={t.s('removeFromFavorites')}
					action=''
					onPress={run(importantSelected(spaceId, false))}
				/>
			</Form>
			<Form>
				<Goto last icon='price-tag-3' label={t.s('removeAllTags')} action='' onPress={onRemoveTags} />
			</Form>
			<Form>
				<Goto
					last
					icon='download-2'
					label={t.s('export')}
					action=''
					onPress={() => askExport(spaceId, spaceQuery, ids)}
				/>
			</Form>
		</ScrollForm>
	)
}

BookmarksMoreSelected.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			spaceId: PropTypes.number,
		}),
	}),
}

BookmarksMoreSelected.options = {
	title: t.s('more'),
}

export default BookmarksMoreSelected
