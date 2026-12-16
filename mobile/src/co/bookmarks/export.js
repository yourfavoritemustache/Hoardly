import t from 't'
import { Alert } from 'react-native'
import Share from 'react-native-share'
import Api from 'data/modules/api'
import { getUrlQuery } from 'data/helpers/bookmarks'

const types = { html: 'text/html', csv: 'text/csv' }

// UTF-8 text as base64, in chunks: a long export would overflow fromCharCode's arguments
function base64(text) {
	const bytes = new TextEncoder().encode(text)
	let binary = ''
	for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
	return btoa(binary)
}

// As the web's Export menu: the selected ids, or with none, the whole space and its search, as api.export_bookmarks
// returns it, handed to Android's share sheet (save to Files, send) as hoardly.html or hoardly.csv
export function askExport(spaceId, query, ids = []) {
	const share = async (format) => {
		try {
			const selected = ids.length ? `&ids=${encodeURIComponent(ids.join(','))}` : ''
			const text = await Api._get(
				`raindrops/${parseInt(spaceId) || 0}/export.${format}${getUrlQuery(query)}${selected}`,
			)
			await Share.open({
				url: `data:${types[format]};base64,${base64(text)}`,
				filename: 'hoardly',
				type: types[format],
				failOnCancel: false,
			})
		} catch (error) {
			Alert.alert(t.s('error'), error?.message)
		}
	}

	Alert.alert(t.s('export'), '', [
		{ text: t.s('cancel'), style: 'cancel' },
		{ text: 'HTML', onPress: () => share('html') },
		{ text: 'CSV', onPress: () => share('csv') },
	])
}
