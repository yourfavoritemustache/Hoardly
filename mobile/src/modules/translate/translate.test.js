import t from 't'

afterEach(() => t.setLocale())

it('keeps Italian and falls back to English for a removed language', () => {
	t.setLocale('it')
	expect(t.locale).toBe('it')
	expect(t.s('settings')).toBe(require('assets/languages/it.json').settings)

	t.setLocale('de')
	expect(t.locale).toBe('en')
	expect(t.s('settings')).toBe(require('assets/languages/en.json').settings)
})

it('picks the singular form for a count of one, in English and Italian', () => {
	expect(t.plural('bookmarksCount', 1)).toBe('1 bookmark')
	expect(t.plural('bookmarksCount', 0)).toBe('0 bookmarks')
	expect(t.plural('bookmarksCount', 2)).toBe('2 bookmarks')

	t.setLocale('it')
	expect(t.plural('bookmarksCount', 1)).toBe('1 segnalibro')
	expect(t.plural('offlineChangesFailed', 3)).toBe('3 modifiche fatte offline non sono state salvate')
})
