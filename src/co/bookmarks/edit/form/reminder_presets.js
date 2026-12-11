import { add, nextSunday } from 'date-fns'

export const thisWeekend = (now) => nextSunday(now)

// [translation key, date] pairs; every preset keeps the time of day of `now`
export function reminderPresets(now) {
	return [
		['reminderTomorrow', add(now, { days: 1 })],
		['reminderThisWeekend', thisWeekend(now)],
		['reminderNextWeek', add(now, { weeks: 1 })],
		['reminderInMonth', add(now, { months: 1 })],
	]
}
