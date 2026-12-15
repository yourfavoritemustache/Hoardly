import React from 'react'
import t from '~t'
import { connect } from 'react-redux'
import { set } from '~data/actions/config'

import { Label, Checkbox, SubLabel } from '~co/common/form'

// Off once the Android app notifies of Reminders; due Reminders are cleared at their time either way
function SettingsAppReminderEmail({ reminder_email, set }) {
	return (
		<>
			<Label>{t.s('reminders')}</Label>
			<div>
				<Checkbox checked={reminder_email} onChange={() => set('reminder_email', !reminder_email)}>
					{t.s('reminderEmails')}
				</Checkbox>
				<SubLabel>{t.s('reminderEmailsInfo')}</SubLabel>
			</div>
		</>
	)
}

export default connect((state) => ({ reminder_email: state.config.reminder_email }), { set })(SettingsAppReminderEmail)
