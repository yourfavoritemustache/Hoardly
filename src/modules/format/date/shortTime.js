import React from 'react'
import t from '~t'
import { parseDate } from './parse'
import { format as dateFnsFormat } from 'date-fns'

// The browser's own locale when it is in the app's language (so en-GB keeps its day before month), else that language
function getLocale() {
	const { locale } = new Intl.DateTimeFormat().resolvedOptions()
	return locale.split('-')[0] == t.currentLang ? locale : t.currentLang
}

// By language: it can change in Settings
const _formats = {}
function getFormat() {
	if (!_formats[t.currentLang])
		_formats[t.currentLang] = new Intl.DateTimeFormat(getLocale(), {
			hour12: new Date().toLocaleTimeString().toString().match(/am|pm/i) ? true : false,
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
		}).format

	return _formats[t.currentLang]
}

export const shortDateTime = (original) => {
	let d
	try {
		d = parseDate(original)
	} catch (e) {}

	try {
		return getFormat()(d)
	} catch (e) {}

	try {
		return dateFnsFormat(d, 'P p')
	} catch (e) {}

	return ''
}

export const ShortDateTime = React.memo(function ({ date }) {
	return shortDateTime(date)
})
