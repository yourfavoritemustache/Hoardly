import { findBestLanguageTag } from 'react-native-localize'

function getStrings(current = '') {
	return {
		en: require('assets/languages/en.json'),
		it: current == 'it' ? require('assets/languages/it.json') : {},
	}
}

const translate = {
	locale: '',
	strings: {},

	setLocale(locale) {
		const supported = Object.keys(getStrings())
		//a saved language no longer offered falls back to English
		if (locale) this.locale = supported.includes(locale) ? locale : 'en'
		else this.locale = (findBestLanguageTag(supported) || {}).languageTag || 'en'
		this.strings = getStrings(this.locale)
	},

	s(key) {
		if (this.strings[this.locale] && this.strings[this.locale][key]) return this.strings[this.locale][key]

		return this.strings.en[key] || key || ''
	},

	format(key) {
		var formatted = this.s(key)
		for (var arg in arguments) if (arg > 0) formatted = formatted.replace('{' + (arg - 1) + '}', arguments[arg])
		return formatted
	},

	has(key) {
		return this.strings[this.locale] && this.strings[this.locale][key] ? true : false
	},
}

translate.setLocale()

export default translate
