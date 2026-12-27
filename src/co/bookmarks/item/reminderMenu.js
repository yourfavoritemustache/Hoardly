import s from './reminderMenu.module.styl'
import React, { useMemo, useState } from 'react'
import t from '~t'
import { reminderPresets } from '~data/helpers/reminders'

import Popover, { Menu, MenuItem } from '~co/overlay/popover'
import { DateTime } from '~co/common/form'
import Button from '~co/common/button'
import Icon from '~co/common/icon'

// The presets, for a Bookmark with no Reminder
export function ReminderPresets({ onReminderChange, onReminderDateClick, onClose }) {
	const presets = useMemo(() => reminderPresets(new Date()), [])

	return (
		<Popover onClose={onClose}>
			<Menu>
				{presets.map(([key, date]) => (
					<MenuItem key={key} onClick={() => onReminderChange(date)}>
						{t.s(key)}
					</MenuItem>
				))}

				<MenuItem onClick={onReminderDateClick}>{t.s('reminderCustom')}</MenuItem>
			</Menu>
		</Popover>
	)
}

// A date to type or pick: a new one, or the Reminder already set, to change or clear. Closing it saves nothing.
export function ReminderDate({ reminder, onReminderChange, onClose }) {
	const minDate = useMemo(() => new Date(), [])
	const [date, setDate] = useState(reminder?.date)

	const save = (date) => {
		onReminderChange(date)
		onClose()
	}

	const onSubmit = (e) => {
		e.preventDefault()
		save(date)
	}

	return (
		<Popover onClose={onClose}>
			<form className={s.form} onSubmit={onSubmit}>
				<DateTime
					left={<Icon name='reminder' />}
					right={
						reminder?.date ? (
							<Button size='small' title={t.s('remove')} onClick={() => save(undefined)}>
								<Icon name='close' size='micro' />
							</Button>
						) : null
					}
					autoFocus
					required
					min={minDate}
					value={reminder?.date}
					onChange={setDate}
				/>

				<Button as='input' type='submit' variant='primary' value={t.s('save')} />
			</form>
		</Popover>
	)
}
