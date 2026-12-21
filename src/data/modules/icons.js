// Hoardly's icon set for Collections: emoji drawn as SVG images, so an icon shows wherever a cover image does
// (Android's Image can't draw SVG, so the mobile app draws the emoji itself, found by iconOf).
// The set itself (src/data/modules/emoji.js, written by scripts/icons.mjs) is loaded the first time the picker opens.

export function iconUrl(emoji) {
	return (
		'data:image/svg+xml,' +
		encodeURIComponent(
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text x="10" y="16" font-size="16" text-anchor="middle">${emoji}</text></svg>`,
		)
	)
}

// The emoji an iconUrl draws, or undefined for any other URL
export function iconOf(url = '') {
	const prefix = 'data:image/svg+xml,'
	if (!url.startsWith(prefix)) return
	return decodeURIComponent(url.slice(prefix.length)).match(/<text [^>]*>(.+)<\/text>/)?.[1]
}

let sections
async function loadSections() {
	if (!sections) {
		const { default: list } = await import('./emoji')
		sections = list.map(([title, icons]) => ({
			title,
			icons: icons.split('|').map((entry) => {
				const [emoji, ...words] = entry.split(' ')
				return { emoji, words }
			}),
		}))
	}
	return sections
}

// The icon picker's sections, holding the icons with a word starting with each word of the query
export async function findIcons(query = '') {
	const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
	return (await loadSections())
		.map(({ title, icons }) => ({
			title,
			icons: icons
				.filter(({ words }) => terms.every((term) => words.some((w) => w.startsWith(term))))
				.map(({ emoji }) => ({ png: iconUrl(emoji) })),
		}))
		.filter(({ icons }) => icons.length)
}
