import { Alert } from 'react-native'
import PropTypes from 'prop-types'
import t from 't'
import { useSelector, useDispatch } from 'react-redux'
import { oneUpdate } from 'data/actions/bookmarks'
import { bookmark } from 'data/selectors/bookmarks'

import { Form, ScrollForm } from 'co/form'
import Reminder from '../edit/item/reminder'

// Opened from a list, so the Bookmark is already loaded
function BookmarkReminderScreen({ route: { params = {} }, navigation }) {
	const dispatch = useDispatch()
	const item = useSelector((state) => bookmark(state, params._id))

	// Sends the Reminder alone, not the Bookmark's draft, whose other changes may still be saving
	const onChange = (changed) => {
		dispatch(
			oneUpdate(
				params._id,
				changed,
				() => {},
				(error) => Alert.alert(t.s('error'), error?.message),
			),
		)

		navigation.goBack()
	}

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
	title: t.s('reminders'),
})

export default BookmarkReminderScreen
