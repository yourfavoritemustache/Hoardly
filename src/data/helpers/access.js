import { format } from 'date-fns'

// The search suggestions for accessed:, in order: the value after accessed: (also its count's key in
// api.bookmark_filters) and the translation key of its title
export const accessedSuggestions = [
	{ value: 'never', title: 'neverAccessed' },
	{ value: '<24h', title: 'accessedDay' },
	{ value: '<7d', title: 'accessedWeek' },
	{ value: '>30d', title: 'accessedMonthAgo' },
]

export const accessedTitle = (value) => accessedSuggestions.find((s) => s.value == value)?.title

// The edit view's two lines: "Last accessed yyyy-mm-dd hh:mm" in the device's time zone, or "Never accessed", and
// "Times accessed N"
export const accessLines = (t, { lastAccess, accessCount = 0 }) => [
	lastAccess ? `${t.s('lastAccessed')} ${format(new Date(lastAccess), 'yyyy-MM-dd HH:mm')}` : t.s('neverAccessed'),
	`${t.s('timesAccessed')} ${accessCount}`,
]
