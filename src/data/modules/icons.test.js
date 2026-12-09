import { describe, it, expect } from 'vitest'
import { iconUrl, iconOf, findIcons } from './icons'

describe('icons', () => {
	it('turns an icon into an image URL and back', () => {
		expect(iconOf(iconUrl('🗂️'))).toBe('🗂️')
		expect(iconOf('https://example.com/a%zz.png')).toBeUndefined()
		expect(iconOf('')).toBeUndefined()
	})

	it('finds icons by word or section', () => {
		expect(findIcons('cook')).toEqual([{ title: 'Life', icons: [{ png: iconUrl('🍳') }] }])
		expect(findIcons('fun').map((s) => s.title)).toEqual(['Fun'])
		expect(findIcons('').length).toBe(4)
		expect(findIcons('zzz')).toEqual([])
	})
})
