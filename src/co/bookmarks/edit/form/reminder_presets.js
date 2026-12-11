import { add, nextSunday, isWeekend } from 'date-fns'

// [translation key, date] pairs; every preset keeps the time of day of `now`
// "This weekend" is left out when `now` is already a Saturday or Sunday
export function reminderPresets(now) {
	return [
		['reminderTomorrow', add(now, { days: 1 })],
		!isWeekend(now) && ['reminderThisWeekend', nextSunday(now)],
		['reminderNextWeek', add(now, { weeks: 1 })],
		['reminderInMonth', add(now, { months: 1 })],
	].filter(Boolean)
}

// Plain click on the reminder button: this weekend, or next week when it already is the weekend
export function defaultReminder(now) {
	const presets = Object.fromEntries(reminderPresets(now))
	return presets.reminderThisWeekend || presets.reminderNextWeek
}
