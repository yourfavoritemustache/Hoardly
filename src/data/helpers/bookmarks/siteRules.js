// The pages whose title, description and Note the server writes by a Site rule. Same URLs as site_page and
// youtube_video in supabase/migrations: a short link (lnkd.in, fb.watch, facebook.com/share) counts whatever it leads to.
const SITES = [
	{ host: /(^|\.)(instagram\.com|instagr\.am)$/, path: /^\/([^/?]+\/)?(p|reel|reels|tv)\/(?!audio\/)[^/?]/ },
	{
		host: /(^|\.)facebook\.com$/,
		path: /^\/(share\/[^/?]|reel\/[^/?]|[^/?]+\/(posts|videos|photos)\/[^/?]|groups\/[^/?]+\/(posts|permalink)\/[^/?]|watch\/?\?(.*&)?v=|(permalink|story)\.php\?|photo(\.php)?\/?\?(.*&)?fbid=)/,
	},
	{ host: /(^|\.)linkedin\.com$/, path: /^\/(posts|feed\/update)\/[^/?]/ },
	{ host: /^(www\.)?(lnkd\.in|fb\.watch)$/, path: /^/ },
	// GitHub's own pages with two parts look like user/repo; the server tells them by their title instead
	{
		host: /^(www\.)?github\.com$/,
		path: /^\/(?!(apps|codespaces|collections|customer-stories|enterprise|features|login|marketplace|notifications|orgs|organizations|pulls|issues|resources|search|security|settings|site|solutions|sponsors|stars|topics|trending|users)\/)[^/?]+\/[^/?]+\/?(\?|$)/,
	},
	{ host: /^((www|m)\.)?youtube\.com$/, path: /^\/(shorts\/|watch\/?\?(.*&)?v=)[\w-]{11}([/?&]|$)/i },
	{ host: /^(www\.)?youtu\.be$/, path: /^\/[\w-]{11}([/?&]|$)/ },
]

export const hasSiteRule = (link) => {
	const [, host, path = '/'] = /^https?:\/\/([^/?#:@]+)(?::\d+)?([/?][^#]*)?/i.exec(link) || []
	return !!host && SITES.some((site) => site.host.test(host.toLowerCase()) && site.path.test(path))
}

// The first {piece} of a Site rule's format the Site doesn't have; the server (clean_format) refuses the same ones
export const unknownPiece = (format, pieces) =>
	(format.match(/\{[^{}]*\}/g) || []).find((piece) => !pieces.includes(piece.slice(1, -1)))
