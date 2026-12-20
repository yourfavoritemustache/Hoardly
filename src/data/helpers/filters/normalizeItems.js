export const normalizeItems = ({ tags, duplicate, important, note, notag, types, reminder, created, accessed }) => {
	let items = []

	if (important && important.count)
		items.push({ _id: 'important', count: important.count, query: '❤️ ', top: true, quick: true })

	if (tags && tags.length) items.push({ _id: 'tags', count: tags.length, query: '#', top: true })

	if (note && note.count) items.push({ _id: 'note', count: note.count, query: 'note:true ', top: true, quick: true })

	if (reminder && reminder.count)
		items.push({ _id: 'reminder', count: reminder.count, query: 'reminder:true ', top: true, quick: true })

	if (types && types.length) {
		items.push({ _id: 'type', count: types.length, query: 'type:', top: true })
		items.push(...types.map((type) => ({ ...type, query: `type:${type._id} `, quick: true })))
	}

	if (created && created.length) {
		items.push({ _id: 'created', count: created.length, query: 'created:', top: true })
		items.push(...created.map((date) => ({ ...date, query: `created:${date._id} ` })))
	}

	// never, <24h, <7d, >30d: those that find any
	const accessedFound = (accessed || []).filter((a) => a.count)
	if (accessedFound.length) {
		items.push({ _id: 'accessed', count: accessedFound.length, query: 'accessed:', top: true })
		items.push(...accessedFound.map((a) => ({ ...a, query: `accessed:${a._id} ` })))
	}

	if (duplicate && duplicate.count)
		items.push({ _id: 'duplicate', count: duplicate.count, query: 'duplicate:true ', top: true, quick: true })

	if (notag && notag.count)
		items.push({ _id: 'notag', count: notag.count, query: 'notag:true ', top: true, quick: true })

	return items
}
