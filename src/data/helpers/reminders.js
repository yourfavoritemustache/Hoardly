import { add, nextSunday, isWeekend, set } from 'date-fns'

// [translation key, date] pairs; every preset but "Tonight" keeps the time of day of `now`
// "Tonight" is 21:00 device time, tomorrow's from 21:00 on
// "This weekend" is left out when `now` is already a Saturday or Sunday
export function reminderPresets(now) {
	const tonight = set(now, { hours: 21, minutes: 0, seconds: 0, milliseconds: 0 })
	return [
		['reminderTonight', now < tonight ? tonight : add(tonight, { days: 1 })],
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
