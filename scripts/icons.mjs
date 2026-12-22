// Hoardly's icon set for Collections, from six Iconify sets (dev dependencies @iconify-json/*, licences in
// src/assets/icon-licences.txt):
// - `node scripts/icons.mjs` writes src/data/modules/iconIndex.js, the icons the picker offers and the words each is
//   found by. Checked in: run it after upgrading a set or changing words here.
// - `node scripts/icons.mjs files` writes dist/icons/<set>/<name>.svg and .png (Android's Image can't draw SVG), which
//   the web host serves at /icons. Not checked in: the web build runs it.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

// Words Noto's icons lack (by emoji) that a Collection is likely named by
const extra = {
	'💼': 'work job',
	'📁': 'folder',
	'📂': 'folder open',
	'🗂️': 'files index',
	'📊': 'chart stats',
	'📈': 'growth chart',
	'📝': 'note write',
	'💡': 'idea',
	'🔧': 'tool fix',
	'🧰': 'tools',
	'💻': 'code',
	'🔬': 'research',
	'🧪': 'lab test',
	'🗓️': 'plan',
	'✉️': 'email',
	'📚': 'library read',
	'📖': 'read',
	'🎓': 'study school education',
	'✏️': 'write',
	'🧠': 'mind',
	'🔍': 'find',
	'🧮': 'math',
	'🌐': 'web internet',
	'🗺️': 'travel',
	'🏠': 'home',
	'🍳': 'cooking food recipe',
	'🛒': 'shopping',
	'💰': 'finance',
	'💳': 'payment',
	'🏋️': 'fitness gym',
	'🧘': 'health',
	'💊': 'health',
	'🌱': 'garden',
	'🐾': 'pets animal',
	'👶': 'kids family',
	'✈️': 'travel',
	'🎮': 'games gaming',
	'🎬': 'movies',
	'📺': 'shows',
	'🎧': 'podcasts audio',
	'📷': 'photo',
	'🎨': 'design',
	'🎲': 'games',
	'⚽': 'sports',
	'🎉': 'fun',
	'😂': 'funny humor',
	'⭐': 'favorite',
	'🚀': 'launch',
}

// Flagpack's names that are no country code with a flag emoji
const flagWords = {
	'bq-bo': 'bonaire caribbean netherlands',
	'bq-sa': 'saba caribbean netherlands',
	'bq-se': 'sint eustatius caribbean netherlands',
	'gb-eng': 'england',
	'gb-nir': 'northern ireland',
	'gb-sct': 'scotland',
	'gb-ukm': 'united kingdom',
	'gb-wls': 'wales',
}

const packages = new URL('../node_modules/', import.meta.url)
const read = (file) => JSON.parse(readFileSync(new URL(file, packages)))
const bare = (emoji) => emoji.replace(/\uFE0F/g, '')
// As iconUrl in src/data/modules/icons.js names an emoji's image
const codePoints = (emoji) => [...emoji].map((c) => c.codePointAt(0).toString(16)).join('-')
const wordsOf = (...texts) => [
	...new Set(
		texts
			.join(' ')
			.toLowerCase()
			.split(/[^\p{L}\p{N}]+/u)
			.filter(Boolean),
	),
]

const sets = Object.fromEntries(
	['flat-color-icons', 'meteocons', 'iconito', 'glyphs-poly', 'flagpack', 'noto'].map((prefix) => [
		prefix,
		read(`@iconify-json/${prefix}/icons.json`),
	]),
)
const namesOf = (prefix) => Object.keys(sets[prefix].icons).filter((name) => !sets[prefix].icons[name].hidden)

// emojibase's emoji (skin tones are nested in them, so left out) that Noto draws, each with Noto's name for it
const { groups } = read('emojibase-data/en/messages.json')
const emojibase = read('emojibase-data/en/data.json')
const notoNames = Object.fromEntries(
	Object.entries(read('@iconify-json/noto/chars.json')).map(([code, name]) => [
		code
			.replace(/-fe0f/g, '')
			.split('-')
			.map((c) => c.replace(/^0+/, ''))
			.join('-'),
		name,
	]),
)
const notoEmoji = emojibase
	.map((e) => ({ ...e, name: notoNames[codePoints(bare(e.emoji))] }))
	.filter(({ name }) => name)
	.sort((a, b) => a.order - b.order)

// The picker's sections: [title, icons], icons being each one's `<set>:<name>` and words, split by |
export function iconIndex() {
	const section = (title, prefix, names, words = (name) => wordsOf(name)) => [
		title,
		names.map((name) => [`${prefix}:${name}`, ...words(name)].join(' ')).join('|'),
	]

	const flags = Object.fromEntries(emojibase.map((e) => [e.emoji, e]))
	const flagWordsOf = (name) => {
		const letters = [...name].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 97)).join('')
		const words = flagWords[name] || flags[letters]?.label.replace('flag: ', '')
		if (!words) throw new Error(`No words for the flag ${name}`)
		return wordsOf(name, words, 'flag')
	}

	const extraOf = Object.fromEntries(Object.entries(extra).map(([emoji, words]) => [bare(emoji), words]))
	const noto = groups
		.filter(({ key }) => key != 'component' && key != 'flags')
		.sort((a, b) => a.order - b.order)
		.map(({ order, message }) => {
			const icons = notoEmoji.filter((e) => e.group === order)
			const byName = Object.fromEntries(icons.map((e) => [e.name, e]))
			return section(
				message.replace(/\b\w/g, (c) => c.toUpperCase()),
				'noto',
				Object.keys(byName),
				(name) => {
					const { emoji, label, tags = [] } = byName[name]
					const more = extraOf[bare(emoji)] || ''
					delete extraOf[bare(emoji)]
					return wordsOf(name, label, ...tags, more)
				},
			)
		})
	const missing = Object.keys(extraOf)
	if (missing.length) throw new Error(`Not in the icon set: ${missing.join(' ')}`)

	return [
		section('Flat Color', 'flat-color-icons', namesOf('flat-color-icons')),
		section(
			'Weather',
			'meteocons',
			namesOf('meteocons').filter((name) => name.endsWith('-fill')),
			(name) => wordsOf(name.replace(/-fill$/, '')),
		),
		section('Food', 'iconito', namesOf('iconito')),
		section('Glyphs Poly', 'glyphs-poly', namesOf('glyphs-poly')),
		section('Flags', 'flagpack', namesOf('flagpack'), flagWordsOf),
		...noto,
	]
}

// Every icon's SVG, by its path without extension: `<set>/<name>` for those in the index, and `emoji/<code points>`
// for each emoji Noto draws, as Collections may hold a plain emoji
export function iconFiles() {
	const files = new Map()
	const svg = (prefix, name) => {
		const set = sets[prefix]
		const { body, left = 0, top = 0, width = set.width ?? 16, height = set.height ?? 16 } = set.icons[name]
		// Meteocons are animated: without the animation their first frame stays, and with it what the animation would
		// fade in (rain, snow, smoke), hidden until then
		// A shape given only by its animation takes the first one
		const shaped = body.replace(
			/<path\b((?![^>]* d=)[^>]*)>(?=<animate\b[^>]* attributeName="d"[^>]* values="([^;"]+))/g,
			'<path$1 d="$2">',
		)
		let still = shaped.replace(/<(animate\w*|set)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/g, '')
		if (still != shaped) still = still.replaceAll(' opacity="0"', '')
		return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">${still}</svg>`
	}
	for (const [, icons] of iconIndex())
		for (const entry of icons.split('|')) {
			const [prefix, name] = entry.split(' ')[0].split(':')
			files.set(`${prefix}/${name}`, svg(prefix, name))
		}
	for (const { emoji, name } of notoEmoji) files.set(`emoji/${codePoints(emoji)}`, svg('noto', name))
	return files
}

async function writeIndex() {
	const { default: prettier } = await import('prettier')
	const file = fileURLToPath(new URL('../src/data/modules/iconIndex.js', import.meta.url))
	const source = `// Generated by scripts/icons.mjs; edit that script, not this file. Licences: src/assets/icon-licences.txt.
// Each section is its title and its icons: the icon followed by the words it is found by, split by |.
export default ${JSON.stringify(iconIndex())}
`
	writeFileSync(file, await prettier.format(source, { ...(await prettier.resolveConfig(file)), filepath: file }))
}

// Skipped when dist/icons already holds the same icons
async function writeFiles() {
	const { default: sharp } = await import('sharp')
	const dir = new URL('../dist/icons/', import.meta.url)
	const files = iconFiles()
	const stamp = createHash('sha256')
		.update(readFileSync(fileURLToPath(import.meta.url)))
		.update(JSON.stringify([...files]))
		.digest('hex')
	const stampFile = new URL('../dist/icons.stamp', import.meta.url)
	if (existsSync(stampFile) && existsSync(dir) && readFileSync(stampFile, 'utf8') == stamp) return

	rmSync(dir, { recursive: true, force: true })
	for (const folder of new Set([...files.keys()].map((path) => path.split('/')[0])))
		mkdirSync(new URL(folder, dir), { recursive: true })

	// The emoji share Noto's images: each image is drawn once
	const pngs = new Map()
	const png = (svg) => {
		if (!pngs.has(svg)) {
			// At this density the SVG is drawn 96 px wide, whatever its own size
			const density = (72 * 96) / Number(svg.match(/ width="([\d.]+)"/)[1])
			pngs.set(svg, sharp(Buffer.from(svg), { density }).resize({ width: 96 }).png().toBuffer())
		}
		return pngs.get(svg)
	}
	await Promise.all(
		[...files].map(async ([path, svg]) => {
			writeFileSync(new URL(`${path}.svg`, dir), svg)
			writeFileSync(new URL(`${path}.png`, dir), await png(svg))
		}),
	)
	writeFileSync(stampFile, stamp)
	console.log(`dist/icons: ${files.size} icons`)
}

if (process.argv[1] == fileURLToPath(import.meta.url)) await (process.argv[2] == 'files' ? writeFiles() : writeIndex())
