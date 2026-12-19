import t from 't'

let _cache = {}

const obj = {
	get locale() {
		if (typeof _cache[t.locale] == 'undefined') _cache[t.locale] = require('date-fns/locale')[t.locale] || null

		return _cache[t.locale]
	},
}
const locale = obj.locale

export { locale }
