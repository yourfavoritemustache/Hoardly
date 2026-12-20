import { describe, it, expect } from 'vitest'
import { reminderPresets, defaultReminder } from './reminders'

const at = (now) => Object.fromEntries(reminderPresets(now))

describe('reminderPresets', () => {
	// Wed 10 Dec 2025, 14:30
	const wed = new Date(2025, 11, 10, 14, 30)

	it('lists presets in menu order', () => {
		expect(reminderPresets(wed).map(([key]) => key)).toEqual([
			'reminderTonight',
			'reminderTomorrow',
			'reminderThisWeekend',
			'reminderNextWeek',
			'reminderInMonth',
		])
	})

	it('keeps the time of day', () => {
		expect(at(wed).reminderTomorrow).toEqual(new Date(2025, 11, 11, 14, 30))
		expect(at(wed).reminderThisWeekend).toEqual(new Date(2025, 11, 14, 14, 30))
		expect(at(wed).reminderNextWeek).toEqual(new Date(2025, 11, 17, 14, 30))
		expect(at(wed).reminderInMonth).toEqual(new Date(2026, 0, 10, 14, 30))
	})

	it('tonight is 21:00 today, or 21:00 tomorrow from 21:00 on', () => {
		expect(at(wed).reminderTonight).toEqual(new Date(2025, 11, 10, 21, 0))
		expect(at(new Date(2025, 11, 10, 20, 59)).reminderTonight).toEqual(new Date(2025, 11, 10, 21, 0))
		expect(at(new Date(2025, 11, 10, 21, 0)).reminderTonight).toEqual(new Date(2025, 11, 11, 21, 0))
		expect(at(new Date(2025, 11, 31, 23, 30)).reminderTonight).toEqual(new Date(2026, 0, 1, 21, 0))
	})

	it('has no this weekend on Saturday or Sunday', () => {
		for (const day of [13, 14]) {
			const now = new Date(2025, 11, day, 9, 0)
			expect(reminderPresets(now).map(([key]) => key)).toEqual([
				'reminderTonight',
				'reminderTomorrow',
				'reminderNextWeek',
				'reminderInMonth',
			])
		}
	})

	it('defaults to this weekend, or next week on a weekend', () => {
		expect(defaultReminder(wed)).toEqual(new Date(2025, 11, 14, 14, 30))
		expect(defaultReminder(new Date(2025, 11, 13, 9, 0))).toEqual(new Date(2025, 11, 20, 9, 0))
		expect(defaultReminder(new Date(2025, 11, 14, 9, 0))).toEqual(new Date(2025, 11, 21, 9, 0))
	})

	it('this weekend on Friday is the coming Sunday', () => {
		expect(at(new Date(2025, 11, 12, 9, 0)).reminderThisWeekend).toEqual(new Date(2025, 11, 14, 9, 0))
	})

	it('in 1 month from 31 Jan clamps to end of February', () => {
		expect(at(new Date(2025, 0, 31, 8, 0)).reminderInMonth).toEqual(new Date(2025, 1, 28, 8, 0))
		expect(at(new Date(2024, 0, 31, 8, 0)).reminderInMonth).toEqual(new Date(2024, 1, 29, 8, 0))
	})
})
