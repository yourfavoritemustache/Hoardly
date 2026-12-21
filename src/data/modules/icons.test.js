import { describe, it, expect } from 'vitest'
import { iconUrl, iconOf, findIcons } from './icons'

// Every icon found, whatever its section
const iconsFor = async (query) => (await findIcons(query)).flatMap((s) => s.icons)

describe('icons', () => {
	it('turns an icon into an image URL and back', () => {
		expect(iconOf(iconUrl('🗂️'))).toBe('🗂️')
		expect(iconOf('https://example.com/a%zz.png')).toBeUndefined()
		expect(iconOf('')).toBeUndefined()
	})

	it('offers every Unicode emoji group but components', async () => {
		const sections = await findIcons('')
		expect(sections.map((s) => s.title)).toEqual([
			'Smileys & Emotion',
			'People & Body',
			'Animals & Nature',
			'Food & Drink',
			'Travel & Places',
			'Activities',
			'Objects',
			'Symbols',
			'Flags',
		])
		expect(sections.flatMap((s) => s.icons).length).toBeGreaterThan(1500)
		expect(sections[0].icons[0]).toEqual({ png: iconUrl('😀') })
	})

	it('finds icons by the start of their words', async () => {
		const found = await iconsFor('pizz')
		expect(found).toEqual([{ png: iconUrl('🍕') }])
		expect(await findIcons('zzzz')).toEqual([])
	})

	it('finds icons by the words Hoardly adds', async () => {
		const found = await iconsFor('recipe')
		expect(found).toContainEqual({ png: iconUrl('🍳') })
	})

	it('finds icons matching every word of the query', async () => {
		const found = await iconsFor('red heart')
		expect(found).toContainEqual({ png: iconUrl('❤️') })
		expect(found).not.toContainEqual({ png: iconUrl('💙') })
	})

	it('finds icons by their own words, not their section', async () => {
		const found = await iconsFor('travel')
		expect(found).toContainEqual({ png: iconUrl('✈️') })
		expect(found).not.toContainEqual({ png: iconUrl('🚒') })
	})

	it('leaves out skin tones and emoji too new for many devices', async () => {
		const all = await iconsFor('')
		expect(all).not.toContainEqual({ png: iconUrl('👋🏽') })
		expect(all).not.toContainEqual({ png: iconUrl('🫠') })
	})
})
