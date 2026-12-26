import { memo } from 'react'

import { isToday } from 'date-fns/isToday'
import { isYesterday } from 'date-fns/isYesterday'
import { format } from 'date-fns/format'
import { formatRelative } from 'date-fns/formatRelative'
import { parseDate } from './parse'
import { getLocale } from './locale'

export const shortDate = (original) => {
	let d
	try {
		d = parseDate(original)
	} catch (e) {}

	try {
		if (isToday(d) || isYesterday(d)) return formatRelative(d, Date.now(), { locale: getLocale() })
	} catch (e) {}

	try {
		return format(d, 'PP', { locale: getLocale() })
	} catch (e) {}

	return ''
}

export const shortDateTime = (original) => {
	let d
	try {
		d = parseDate(original)
	} catch (e) {}

	try {
		return format(d, 'PPp', { locale: getLocale() })
	} catch (e) {}

	return ''
}

export const ShortDate = memo(function ({ date }) {
	return shortDate(date)
})

export const ShortDateTime = memo(function ({ date }) {
	return shortDateTime(date)
})
