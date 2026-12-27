import { useState } from 'react'
import t from 't'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { reminderPresets } from 'data/helpers/reminders'

import { shortDateTime } from 'modules/format/date'
import { askToNotify } from 'modules/reminders'
import Goto from 'co/goto'

export default function BookmarkEditActionReminder({ item: { reminder }, expanded = false, onChange }) {
	// With no Reminder set, a tap, or `expanded`, lists the web's presets (computed then, so they keep the time of day)
	const [presets, setPresets] = useState(() => (expanded ? reminderPresets(new Date()) : null))
	const date = reminder?.date

	const onSetDate = (date) => onChange({ reminder: { date } })

	const onClear = () => onSetDate(undefined)

	// The alarm itself is scheduled by the sync after the Bookmark is saved (modules/reminders/saga)
	const onPick = (date) => {
		setPresets(null)
		onSetDate(date)
		askToNotify()
	}

	//Android has no combined datetime dialog: pick date first, then time
	const onShowPick = () => {
		const now = new Date()
		const current = date ? new Date(reminder.date) : now
		const buttons = {
			positiveButton: { label: t.s('save') },
			negativeButton: { label: t.s('cancel') },
		}

		DateTimePickerAndroid.open({
			mode: 'date',
			value: current,
			minimumDate: now,
			...buttons,
			onValueChange: (_, date) => {
				const withTime = new Date(date)
				withTime.setHours(current.getHours(), current.getMinutes(), 0, 0)

				DateTimePickerAndroid.open({
					mode: 'time',
					value: withTime,
					...buttons,
					onValueChange: (_, time) => onPick(time),
				})
			},
		})
	}

	const onPress = () => {
		if (date) onShowPick()
		else setPresets(presets ? null : reminderPresets(new Date()))
	}

	return (
		<>
			<Goto
				label={t.s('reminders')}
				subLabel={date ? shortDateTime(reminder.date) : ''}
				icon='notification-4'
				variant={date ? 'fill' : undefined}
				onPress={onPress}
				action={date ? 'close-circle' : presets ? 'arrow-up-s' : 'arrow-down-s'}
				actionVariant={date ? 'fill' : undefined}
				actionLabel={t.s('clearReminder')}
				onActionPress={date ? onClear : undefined}
			/>

			{presets && !date ? (
				<>
					{presets.map(([key, date]) => (
						<Goto
							key={key}
							icon='time'
							label={t.s(key)}
							subLabel={shortDateTime(date)}
							action=''
							onPress={() => onPick(date)}
						/>
					))}
					<Goto label={t.s('reminderCustom')} icon='calendar' action='' onPress={onShowPick} />
				</>
			) : null}
		</>
	)
}
