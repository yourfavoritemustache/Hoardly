import { describe, it, expect } from 'vitest'
import { iconUrl, iconOf, emojiOf, findIcons } from './icons'

// Every icon found, whatever its section
const iconsFor = async (query) => (await findIcons(query)).flatMap((s) => s.icons.map(({ png }) => iconOf(png)))

describe('icons', () => {
	it('turns an icon into an image URL and back', () => {
		expect(iconUrl('flat-color-icons:folder')).toBe('https://hoardly-app.pages.dev/icons/flat-color-icons/folder.svg')
		expect(iconOf(iconUrl('flat-color-icons:folder'))).toBe('flat-color-icons:folder')
		expect(iconOf('https://example.com/icons/noto/pizza.svg')).toBeUndefined()
		expect(iconOf('')).toBeUndefined()
	})

	it("turns an emoji into Noto's image of it and back", () => {
		expect(iconUrl('🗂️')).toBe('https://hoardly-app.pages.dev/icons/emoji/1f5c2-fe0f.svg')
		for (const emoji of ['🗂️', '👨‍👩‍👧', '🇮🇹', '#️⃣']) expect(iconOf(iconUrl(emoji))).toBe(emoji)
	})

	it('falls back to the emoji only for an emoji', () => {
		expect(emojiOf(iconUrl('🇮🇹'))).toBe('🇮🇹')
		expect(emojiOf(iconUrl('flagpack:it'))).toBeUndefined()
		expect(emojiOf('')).toBeUndefined()
	})

	it('offers the six sets in sections', async () => {
		const sections = await findIcons('')
		expect(sections.map((s) => s.title)).toEqual([
			'Flat Color',
			'Weather',
			'Food',
			'Glyphs Poly',
			'Flags',
			'Smileys & Emotion',
			'People & Body',
			'Animals & Nature',
			'Food & Drink',
			'Travel & Places',
			'Activities',
			'Objects',
			'Symbols',
		])
		expect(sections[5].icons[0]).toEqual({ png: iconUrl('noto:grinning-face') })
	})

	it('finds icons by the start of their words, in any set', async () => {
		expect(await iconsFor('pizz')).toEqual(expect.arrayContaining(['iconito:pizza', 'noto:pizza']))
		expect(await iconsFor('ital')).toContain('flagpack:it')
		expect(await findIcons('zzzz')).toEqual([])
	})

	it('finds icons by the words Hoardly adds', async () => {
		expect(await iconsFor('recipe')).toContain('noto:cooking')
	})

	it('finds icons matching every word of the query', async () => {
		const found = await iconsFor('red heart')
		expect(found).toContain('noto:red-heart')
		expect(found).not.toContain('noto:blue-heart')
	})

	it('finds icons by their own words, not their section', async () => {
		const found = await iconsFor('travel')
		expect(found).toContain('noto:airplane')
		expect(found).not.toContain('noto:fire-engine')
	})
})
