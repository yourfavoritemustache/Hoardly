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
