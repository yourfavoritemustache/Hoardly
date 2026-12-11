import { add, nextSunday } from 'date-fns'

// [translation key, date] pairs; every preset keeps the time of day of `now`
export function reminderPresets(now) {
	return [
		['reminderTomorrow', add(now, { days: 1 })],
		['reminderThisWeekend', nextSunday(now)],
		['reminderNextWeek', add(now, { weeks: 1 })],
		['reminderInMonth', add(now, { months: 1 })],
	]
}
