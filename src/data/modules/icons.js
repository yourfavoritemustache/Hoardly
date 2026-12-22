// Hoardly's icon set for Collections: images served by the web host at /icons, made by scripts/icons.mjs.
// A Collection stores its icon as `<set>:<name>` ("flat-color-icons:folder"), or as a plain emoji, drawn as Noto's image
// of it. The set itself (src/data/modules/iconIndex.js) is loaded the first time the picker opens.
import { APP_BASE_URL } from '../constants/app'

// The web app has the icons on its own host; the extension and Android use the hosted ones. Android's Image can't draw SVG.
const base = `${process.env.APP_TARGET == 'web' ? '' : APP_BASE_URL}/icons/`
const extension = process.env.APP_TARGET == 'android' ? '.png' : '.svg'

// The licence notices of the sets, served by the web host too
export const iconLicencesUrl = `${APP_BASE_URL}/icon-licences.txt`

// Under emoji/, an emoji's image is named by its code points
export function iconUrl(icon) {
	const path = /^[a-z0-9-]+:[a-z0-9-]+$/.test(icon)
		? icon.replace(':', '/')
		: `emoji/${[...icon].map((c) => c.codePointAt(0).toString(16)).join('-')}`
	return base + path + extension
}

// The icon an iconUrl shows, or undefined for any other URL
export function iconOf(url = '') {
	if (!url.startsWith(base) || !url.endsWith(extension)) return
	const [set, name] = url.slice(base.length, -extension.length).split('/')
	if (set != 'emoji') return `${set}:${name}`
	return String.fromCodePoint(...name.split('-').map((code) => parseInt(code, 16)))
}

// What to draw when an iconUrl's image can't be loaded (offline, or an emoji Noto lacks, such as a country flag):
// the emoji itself, or undefined for any other icon
export function emojiOf(url) {
	const icon = iconOf(url)
	return icon?.includes(':') ? undefined : icon
}

let sections
async function loadSections() {
	if (!sections) {
		const { default: list } = await import('./iconIndex')
		sections = list.map(([title, icons]) => ({
			title,
			icons: icons.split('|').map((entry) => {
				const [icon, ...words] = entry.split(' ')
				return { icon, words }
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
				.map(({ icon }) => ({ png: iconUrl(icon) })),
		}))
		.filter(({ icons }) => icons.length)
}
