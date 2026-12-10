// Also in the Reminder emails' links (public.send_reminders): a change needs a new migration there
const index = 'https://hoardly-app.pages.dev'

export default {
	app: {
		index,
		search: `${index}/my/0/`,
		import: `${index}/settings/import`,
	},

	home: index,
}
