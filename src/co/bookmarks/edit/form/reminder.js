import React, { useCallback, useMemo, useState } from 'react'
import t from '~t'
import { reminderPresets } from './reminder_presets'

import { DateTime } from '~co/common/form'
import { More, Menu, MenuItem } from '~co/overlay/popover'
import Icon from '~co/common/icon'
import Button from '~co/common/button'

function Templates({ onSetDate, onCustom }) {
	return (
		<More
			variant='outline'
			content={<Icon name='reminder_add' />}
			title={t.s('addReminder')}
			onClick={() => onSetDate(Object.fromEntries(reminderPresets(new Date())).reminderThisWeekend)}
		>
			<Menu>
				{reminderPresets(new Date()).map(([key, date]) => (
					<MenuItem key={key} onClick={() => onSetDate(date)}>
						{t.s(key)}
					</MenuItem>
				))}
				<MenuItem onClick={onCustom}>{t.s('reminderCustom')}</MenuItem>
			</Menu>
		</More>
	)
}

export default function BookmarkEditFormReminder({ item: { reminder }, onChange, onSave }) {
	const minDate = useMemo(() => new Date(), [])

	const onChangeDate = useCallback(
		(date) => {
			onChange({ reminder: { date } })
		},
		[onChange],
	)

	const onSetDate = useCallback(
		(date) => {
			onChangeDate(date)
			onSave()
		},
		[onChangeDate, onSave],
	)

	const onDisable = useCallback(() => {
		onChangeDate(undefined)
		onSave()
	}, [onChangeDate, onSave])

	const [custom, setCustom] = useState(false)

	if (!reminder.date && custom)
		return (
			<DateTime
				left={<Icon name='reminder' />}
				autoFocus
				min={minDate}
				onChange={(date) => {
					setCustom(false)
					onSetDate(date)
				}}
				onBlur={() => setCustom(false)}
			/>
		)

	return reminder.date ? (
		<>
			<DateTime
				left={<Icon name='reminder' style={{ color: 'var(--accent-color)' }} />}
				right={
					<Button onClick={onDisable} size='small'>
						<Icon name='close' size='micro' />
					</Button>
				}
				min={minDate}
				value={reminder.date}
				onChange={onChangeDate}
				onBlur={onSave}
			/>
		</>
	) : (
		<Templates onSetDate={onSetDate} onCustom={() => setCustom(true)} />
	)
}
