// What to change on the phone so its alarms match the Bookmarks with a Reminder (as the adapter lists them).
// scheduled: the alarms the phone keeps, fired or not, as { id, at (ms), title, text }. An alarm already kept with the
// same time and text stays, so a Reminder due but not yet cleared by the server notifies once; one in the past
// notifies as soon as it is scheduled. Alarms for Bookmarks not listed (cleared, in Trash, deleted) are cancelled.
export default function plan(bookmarks, scheduled) {
	const want = bookmarks.map(({ _id, title = '', note = '', reminder }) => ({
		id: _id,
		at: Date.parse(reminder.date),
		title,
		text: note.length > 200 ? note.slice(0, 200) + '…' : note,
	}))
	const ids = new Set(want.map((a) => a.id))
	const same = (a, b) => a.at == b.at && a.title == b.title && a.text == b.text
	return {
		cancel: scheduled.filter((a) => !ids.has(a.id)).map((a) => a.id),
		schedule: want.filter((a) => !scheduled.some((s) => s.id == a.id && same(s, a))),
	}
}
