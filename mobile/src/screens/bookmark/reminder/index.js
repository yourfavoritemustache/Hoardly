import { useEffect, useMemo } from 'react'
import { Alert } from 'react-native'
import PropTypes from 'prop-types'
import t from 't'
import { useSelector, useDispatch } from 'react-redux'
import { draftLoad, draftChange, draftCommit } from 'data/actions/bookmarks'
import { makeDraftItem, makeDraftStatus } from 'data/selectors/bookmarks'

import { Form, ScrollForm } from 'co/form'
import Reminder from '../edit/item/reminder'

function BookmarkReminderScreen({ route: { params = {} }, navigation }) {
	const dispatch = useDispatch()

	const getDraftItem = useMemo(() => makeDraftItem(), [])
	const getDraftStatus = useMemo(() => makeDraftStatus(), [])

	const item = useSelector((state) => getDraftItem(state, params._id))
	const status = useSelector((state) => getDraftStatus(state, params._id))

	useEffect(() => {
		dispatch(draftLoad(params._id))
	}, [dispatch, params._id])

	const onChange = (changed) => {
		dispatch(draftChange(params._id, changed))
		dispatch(
			draftCommit(
				params._id,
				() => {},
				(error) => Alert.alert(t.s('error'), error?.message),
			),
		)

		navigation.goBack()
	}

	// A draft still loading ignores the commit, so nothing can be picked until it has loaded
	if (status == 'idle' || status == 'loading') return null

	return (
		<ScrollForm>
			<Form>
				<Reminder item={item} expanded onChange={onChange} />
			</Form>
		</ScrollForm>
	)
}

BookmarkReminderScreen.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			_id: PropTypes.number,
		}),
	}),
}

BookmarkReminderScreen.options = () => ({
	title: t.s('addReminder'),
})

export default BookmarkReminderScreen
