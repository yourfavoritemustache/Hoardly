// Android's share intent → what the create screen saves: { type: 'url' | 'file', values }, or null with nothing to save.
// Apps share a link as free text (YouTube: 'Watch … https://youtu.be/…'), so the first http(s) link in it is the Bookmark.
// shortcut: a link without a scheme ('example.com') is not found, upgrade if an app shares links that way
export default function toDrafts({ text = '', subject = '', files = [] }) {
	const link = text?.match(/https?:\/\/[^\s<>"']+/i)?.[0].replace(/[.,;:!?)\]]+$/, '')
	if (link) return { type: 'url', values: [{ link, ...(subject && { title: subject }) }] }

	if (files?.length)
		return {
			type: 'file',
			values: files.map(({ uri, type, name }) => ({
				file: {
					uri,
					type: type || 'application/octet-stream',
					name: name || uri.split('/').pop(),
				},
			})),
		}

	return null
}
