// Articles and books open in reader view
export const opensInReader = ({ type }) => ['article', 'book'].includes(type)

// Reader view, run inside the page: keeps the page's main text (its <article> or <main>, or else the element holding the
// most paragraph text) under its title, in one readable column, in the app's light or dark colours. Parts the page
// collapsed (hidden, or hidden by inline style) open up.
// shortcut: a text-density guess, not Readability; bundle @mozilla/readability if pages come out wrong.
export default function readerScript(dark) {
	const { background, text, link } = dark
		? { background: '#1c1c1e', text: '#e5e5e7', link: '#6ea8fe' }
		: { background: '#ffffff', text: '#1c1c1e', link: '#0a62d6' }

	return `(function () {
		var best = document.querySelector('article, main, [role=main]'), bestLength = 0
		if (!best)
			document.querySelectorAll('p').forEach(function (p) {
				var parent = p.parentElement
				var length = 0
				parent.querySelectorAll(':scope > p').forEach(function (c) { length += c.textContent.length })
				if (length > bestLength) { best = parent; bestLength = length }
			})
		if (!best) return true
		var content = best.cloneNode(true)
		content.querySelectorAll('script, style, link, iframe, form, nav, aside, header, footer, button, noscript, input, svg')
			.forEach(function (e) { e.remove() })
		;[content].concat(Array.from(content.querySelectorAll('*'))).forEach(function (e) {
			e.removeAttribute('hidden')
			e.removeAttribute('style')
		})
		var title = document.createElement('h1')
		title.textContent = document.title
		document.head.innerHTML = '<meta name="viewport" content="width=device-width, initial-scale=1">' +
			'<style>body{margin:0 auto;max-width:42em;padding:16px 20px 48px;font:18px/1.6 Georgia,serif;' +
			'background:${background};color:${text}}a{color:${link}}img,video,figure{max-width:100%;height:auto}' +
			'table{display:block;overflow-x:auto}h1{font:bold 26px/1.3 sans-serif}pre{white-space:pre-wrap}</style>'
		document.body.innerHTML = ''
		document.body.append(title, content)
		window.scrollTo(0, 0)
		return true
	})();`
}
