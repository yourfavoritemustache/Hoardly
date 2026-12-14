// Android's share intent → what the create screen saves: { type: 'url' | 'file', values }, or null with nothing to save.
// Apps share a link as free text (YouTube: 'Watch … https://youtu.be/…'), so the first http(s) link in it is the Bookmark.
// shortcut: a link without a scheme ('example.com') is not found, upgrade if an app shares links that way
export default function toDrafts({ text, subject, files }) {
	const link = text?.match(/https?:\/\/[^\s<>"']+/i)?.[0]
	if (link) return { type: 'url', values: [{ link: trimLink(link), ...(subject && { title: subject }) }] }

	if (files?.length)
		return {
			type: 'file',
			values: files.map(({ uri, type, name }) => ({
				file: {
					uri,
					type: type || 'application/octet-stream',
					name: name || nameFromUri(uri, type),
				},
			})),
		}

	return null
}

const count = (text, char) => text.split(char).length - 1

// Drops the sentence's punctuation after a link; a ')' stays when it closes the link's own '(' (Wikipedia's Foo_(bar))
function trimLink(link) {
	const trim = (l) => l.replace(/[.,;:!?\]]+$/, '')
	link = trim(link)
	while (link.endsWith(')') && count(link, '(') < count(link, ')')) link = trim(link.slice(0, -1))
	return link
}

// The uri's last part, with an extension from a plain mime subtype when it has none: content://…/3 + image/jpeg → 3.jpeg
function nameFromUri(uri, type) {
	const tail = uri.split('/').pop()
	const subtype = type?.split('/')[1]
	return tail.includes('.') || !/^[a-z0-9]+$/i.test(subtype ?? '') ? tail : `${tail}.${subtype}`
}
