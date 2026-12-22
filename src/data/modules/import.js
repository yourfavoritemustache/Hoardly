// Import files, parsed in the browser into the shape the import saga saves: { items, count }, plus every link.
// items: folders { title, folders, bookmarks } with Raindrop items as bookmarks; links outside every folder go in a
// last folder with an empty title. A Netscape bookmarks HTML file (Chrome, Firefox, Raindrop) gives the tree; a
// Raindrop CSV given with it adds the excerpts, matched by URL. A CSV given alone gives the bookmarks, in a folder
// per folder column. Highlights are dropped.
export function parseImport(texts) {
	const html = texts.find((t) => /^﻿?\s*</.test(t))
	const csv = texts.filter((t) => t != html).flatMap(csvBookmarks)
	const excerpts = new Map(csv.map((b) => [b.link, b.excerpt]))

	const root = html ? parseHtml(html) : csvTree(csv)
	const count = { folders: 0, bookmarks: 0, tags: 0, duplicates: 0 }
	const tags = new Set()
	const links = []
	const walk = (folder) => {
		for (const b of folder.bookmarks) {
			b.excerpt = excerpts.get(b.link) ?? ''
			links.push(b.link)
			b.tags.forEach((t) => tags.add(t.toLowerCase()))
		}
		count.bookmarks += folder.bookmarks.length
		count.folders += folder.folders.length
		folder.folders.forEach(walk)
	}
	walk(root)
	count.tags = tags.size

	const items = root.bookmarks.length ? [...root.folders, { ...root, folders: [] }] : root.folders
	return { items, count, links }
}

// Netscape bookmarks file: <DT><H3> heads the folder whose <DL> follows; <DT><A> is a link; a <DD> after a link is
// its Note, unless it holds a <blockquote> (a Raindrop Highlight).
function parseHtml(html) {
	const root = { title: '', folders: [], bookmarks: [] }
	const stack = [root]
	let folder = null
	let link = null
	const tag = /<(\/?)(dl|h3|a|dd)\b([^>]*)>/gi
	const read = (until) => {
		until.lastIndex = tag.lastIndex
		const m = until.exec(html)
		if (!m) return ''
		tag.lastIndex = until.lastIndex
		return m[1]
	}

	for (let m; (m = tag.exec(html));) {
		const close = m[1]
		const name = m[2].toLowerCase()
		const attrs = attributes(m[3])
		if (name == 'dl') {
			if (!close) stack.push(folder || stack.at(-1))
			else if (stack.length > 1) stack.pop()
			folder = link = null
		} else if (name == 'h3' && !close) {
			folder = { title: text(read(/([\s\S]*?)<\/h3\s*>/iy)) || 'Untitled', folders: [], bookmarks: [] }
			stack.at(-1).folders.push(folder)
			link = null
		} else if (name == 'a' && !close) {
			const title = text(read(/([\s\S]*?)<\/a\s*>/iy))
			link = null
			// place: links are Firefox's saved searches, not pages
			if (!attrs.href || attrs.href.startsWith('place:')) continue
			link = {
				link: attrs.href,
				title,
				excerpt: '',
				note: '',
				tags: splitTags(attrs.tags || ''),
				cover: attrs['data-cover'] || '',
				important: attrs['data-important'] == 'true',
				created: date(attrs.add_date),
				lastUpdate: date(attrs.last_modified),
			}
			stack.at(-1).bookmarks.push(link)
		} else if (name == 'dd' && !close) {
			const body = read(/([\s\S]*?)(?=<\/?(?:dt|dd|dl)\b|$)/iy)
			if (link && !link.note && !/<blockquote\b/i.test(body)) link.note = text(body)
		}
	}
	return root
}

// The links of a CSV with a url column (Raindrop's export), each with its folder title; none from any other file
function csvBookmarks(csv) {
	const [header = [], ...rows] = parseCsv(csv.replace(/^﻿/, ''))
	const col = Object.fromEntries(header.map((h, i) => [h.trim().toLowerCase(), i]))
	if (col.url == null) return []
	return rows
		.map((r) => (k) => (r[col[k]] ?? '').trim())
		.filter((get) => get('url'))
		.map((get) => ({
			folder: get('folder'),
			link: get('url'),
			title: get('title'),
			excerpt: get('excerpt'),
			note: get('note'),
			tags: splitTags(get('tags')),
			cover: get('cover'),
			important: get('favorite').toLowerCase() == 'true',
			created: isoDate(get('created')),
			lastUpdate: undefined,
		}))
}

// A nested Raindrop folder ("Parent/Child") goes inside its parent.
// shortcut: a Collection whose own title holds "/" is split too; upgrade if the CSV ever escapes it
function csvTree(bookmarks) {
	const root = { title: '', folders: [], bookmarks: [] }
	for (const { folder: path, ...b } of bookmarks) {
		let folder = root
		for (const title of path
			.split('/')
			.map((s) => s.trim())
			.filter(Boolean)) {
			let child = folder.folders.find((f) => f.title == title)
			if (!child) folder.folders.push((child = { title, folders: [], bookmarks: [] }))
			folder = child
		}
		folder.bookmarks.push(b)
	}
	return root
}

// RFC 4180: quoted fields may hold commas, newlines and doubled quotes
function parseCsv(csv) {
	const rows = [[]]
	let field = ''
	let quoted = false
	for (let i = 0; i < csv.length; i++) {
		const ch = csv[i]
		if (quoted) {
			if (ch != '"') field += ch
			else if (csv[i + 1] == '"') field += csv[++i]
			else quoted = false
		} else if (ch == '"') quoted = true
		else if (ch == ',') {
			rows.at(-1).push(field)
			field = ''
		} else if (ch == '\n') {
			rows.at(-1).push(field.replace(/\r$/, ''))
			rows.push([])
			field = ''
		} else field += ch
	}
	rows.at(-1).push(field)
	return rows
}

function attributes(s) {
	const out = {}
	for (const [, k, v] of s.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) out[k.toLowerCase()] = decode(v)
	return out
}

// Unix seconds → ISO date
const date = (s) => (Number(s) > 0 ? new Date(Number(s) * 1000).toISOString() : undefined)

const splitTags = (s) =>
	s
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean)

// Date text (Raindrop CSV's ISO dates) → ISO date
const isoDate = (s) => (s && !isNaN(Date.parse(s)) ? new Date(s).toISOString() : undefined)

const text = (s) => decode(s.replace(/<[^>]*>/g, '')).trim()

// An out-of-range reference stays as written
const codePoint = (n, all) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all)

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (s) =>
	s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec, hex, name) =>
		dec || hex ? codePoint(parseInt(dec || hex, dec ? 10 : 16), all) : (entities[name.toLowerCase()] ?? all),
	)
