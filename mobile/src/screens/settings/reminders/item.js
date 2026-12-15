import t from 't'
import { useSelector, useDispatch } from 'react-redux'
import { set } from 'data/actions/config'

import Toggle from 'co/form/toggle'

// Reminder emails, kept on the server: the phone notifies of Reminders either way
export default function RemindersItem({ last }) {
	const dispatch = useDispatch()
	const reminder_email = useSelector((state) => state.config.reminder_email)

	return (
		<Toggle
			last={last}
			icon='notification-4'
			color='asphalt'
			label={t.s('reminderEmails')}
			value={reminder_email}
			onChange={(reminder_email) => dispatch(set({ reminder_email }))}
		/>
	)
}
