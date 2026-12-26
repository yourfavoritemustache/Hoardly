// The search suggestions for accessed:, in order: the value after accessed: (also its count's key in
// api.bookmark_filters) and the translation key of its title
export const accessedSuggestions = [
	{ value: 'never', title: 'neverAccessed' },
	{ value: '<24h', title: 'accessedDay' },
	{ value: '<7d', title: 'accessedWeek' },
	{ value: '>30d', title: 'accessedMonthAgo' },
]

export const accessedTitle = (value) => accessedSuggestions.find((s) => s.value == value)?.title

// The edit view's two lines: "Last accessed" and its date, or "Never accessed", and "Times accessed N". Each app gives
// its own formatDate, the one it shows the saved date with
export const accessLines = (t, { lastAccess, accessCount = 0 }, formatDate) => [
	lastAccess ? `${t.s('lastAccessed')} ${formatDate(lastAccess)}` : t.s('neverAccessed'),
	`${t.s('timesAccessed')} ${accessCount}`,
]
