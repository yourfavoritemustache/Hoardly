import t from 't'

const _cache = {}

// The date-fns locale of the app's language, read at each use: a saved language is applied after this file loads.
// null for English, date-fns's default
export function getLocale() {
	if (typeof _cache[t.locale] == 'undefined') _cache[t.locale] = require('date-fns/locale')[t.locale] || null

	return _cache[t.locale]
}
