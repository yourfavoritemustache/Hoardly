import { describe, expect, it } from 'vitest'
import checkedIn from '../src/data/modules/iconIndex.js'
import { iconFiles, iconIndex } from './icons.mjs'

const index = iconIndex()
const section = (title) => index.find(([t]) => t == title)[1].split('|')
const ids = index.flatMap(([, icons]) => icons.split('|').map((entry) => entry.split(' ')[0]))
const files = iconFiles()

describe('icon index', () => {
	it('is the one checked in', () => {
		expect(checkedIn).toEqual(index)
	})

	it('has a section for each set, and Noto split by Unicode category', () => {
		expect(index.map(([title, icons]) => [title, icons.split('|').length])).toEqual([
			['Flat Color', 329],
			// Two of the 225 filled ones are hidden by the set itself
			['Weather', 223],
			['Food', 120],
			['Glyphs Poly', 863],
			['Flags', 254],
			['Smileys & Emotion', expect.any(Number)],
			['People & Body', expect.any(Number)],
			['Animals & Nature', expect.any(Number)],
			['Food & Drink', expect.any(Number)],
			['Travel & Places', expect.any(Number)],
			['Activities', expect.any(Number)],
			['Objects', expect.any(Number)],
			['Symbols', expect.any(Number)],
		])
		expect(ids.filter((id) => id.startsWith('noto:')).length).toBeGreaterThan(1500)
	})

	it('offers each icon once, with the words it is found by', () => {
		expect(new Set(ids).size).toBe(ids.length)
		expect(section('Flat Color')).toContain('flat-color-icons:add-database add database')
		expect(section('Flags').find((i) => i.startsWith('flagpack:it '))).toContain(' italy')
		expect(section('Food & Drink').find((i) => i.startsWith('noto:cooking '))).toContain(' recipe')
	})

	it('leaves out skin tones, Noto flags and line weather icons', () => {
		expect(ids.filter((id) => /skin-tone|-tone\d/.test(id))).toEqual([])
		expect(ids).not.toContain('noto:rainbow-flag')
		expect(ids).not.toContain('noto:chequered-flag')
		expect(ids.filter((id) => id.startsWith('meteocons:') && !id.endsWith('-fill'))).toEqual([])
	})
})

describe('icon files', () => {
	it('has an SVG for every icon offered', () => {
		expect(ids.filter((id) => !files.has(id.replace(':', '/')))).toEqual([])
		expect(files.get('flagpack/it')).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]* viewBox="0 0 32 24">/)
	})

	it('has no animation', () => {
		expect([...files].filter(([, svg]) => /<(animate|set\b)/.test(svg)).map(([name]) => name)).toEqual([])
	})

	it('keeps the shapes given only by their animation, such as the water of a tide', () => {
		expect([...files].filter(([, svg]) => /<path(?![^>]* d=)/.test(svg)).map(([name]) => name)).toEqual([])
	})

	it('shows the parts an animation would fade in, such as raindrops', () => {
		expect(files.get('meteocons/rain-fill')).not.toContain('opacity="0"')
		expect(files.get('meteocons/rain-fill')).not.toBe(files.get('meteocons/cloudy-fill'))
	})

	it('has the Noto image of an emoji, under its code points', () => {
		expect(files.get('emoji/1f4da')).toBe(files.get('noto/books'))
		// The emoji as stored has its variation selector
		expect(files.get('emoji/1f5c2-fe0f')).toBe(files.get('noto/card-index-dividers'))
		// Noto pads short code points with zeros, Hoardly's addresses don't
		expect(files.get('emoji/31-fe0f-20e3')).toMatch(/^<svg/)
		expect(files.get('emoji/a9-fe0f')).toMatch(/^<svg/)
		// Noto has no country flags
		expect(files.has('emoji/1f1ee-1f1f9')).toBe(false)
	})
})
