// Hoardly's icon set for Collections: emoji drawn as SVG images, so an icon shows wherever a cover image does
// (Android's Image can't draw SVG, so the mobile app draws the emoji itself, found by iconOf).
// Each entry is the emoji followed by the words it is found by.
const sets = {
	Work: '💼 work job briefcase|📁 folder|📂 folder open|🗂️ files index|📊 chart stats|📈 growth chart|📝 note memo write|📌 pin|📎 clip attachment|💡 idea light|🔧 tool wrench fix|🧰 toolbox tools|💻 laptop computer code|🖥️ desktop computer|📱 phone mobile|⌨️ keyboard|🔬 science research|🧪 lab test|🗓️ calendar plan|✉️ mail email',
	Learning:
		'📚 books library read|📖 book read|🎓 study school education|✏️ pencil write|🧠 brain mind|🔍 search find|🧮 math abacus|🌐 web internet globe|🗺️ map travel|🔖 bookmark',
	Life: '🏠 home house|🍳 cooking food recipe|🍕 food pizza|☕ coffee|🛒 shopping cart|💰 money finance|💳 card payment|🏋️ fitness gym|🧘 health yoga|💊 health medicine|🌱 plant garden|🐾 pets animal|👶 kids baby family|🎁 gift|✈️ travel plane|🚗 car|🚲 bike',
	Fun: '🎮 games gaming|🎬 movies film|📺 tv shows|🎵 music|🎧 podcasts audio|📷 photo camera|🎨 art design|🎲 games dice|⚽ sports football|🎉 party fun|😂 funny humor|❤️ love heart|⭐ star favorite|🔥 hot fire|🚀 rocket launch|🌙 night moon',
}

const all = Object.entries(sets).map(([title, list]) => ({
	title,
	icons: list.split('|').map((entry) => {
		const [emoji, ...words] = entry.split(' ')
		return { emoji, words: [title.toLowerCase(), ...words] }
	}),
}))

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

// The icon picker's sections, holding the icons whose words start with the query
export function findIcons(query = '') {
	const q = query.trim().toLowerCase()
	return all
		.map(({ title, icons }) => ({
			title,
			icons: icons
				.filter(({ words }) => words.some((w) => w.startsWith(q)))
				.map(({ emoji }) => ({ png: iconUrl(emoji) })),
		}))
		.filter(({ icons }) => icons.length)
}
