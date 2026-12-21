import { fakeAuth, fakeRpc } from 'data/modules/fakeSupabase'

// A fake Hoardly backend for screen tests: the root adapter runs on it as on the real Supabase client.
// Use in a test file with: jest.mock('data/modules/supabase', () => require('<relative path>/test/supabase').client)
// Signed out until a test signs in; `account.factors` holds the owner's verified TOTP factors.
export const account = { level: null, factors: [], pending: null }
export const errors = {}

const owner = {
	id: 'u1',
	email: 'me@test.local',
	email_confirmed_at: '2026-12-01T00:00:00Z',
	created_at: '2026-12-01T00:00:00Z',
	updated_at: '2026-12-02T00:00:00Z',
}
const user = () => ({ user: { ...owner, factors: account.factors } })

const { auth, calls } = fakeAuth(
	{
		aal: () => ({
			currentLevel: account.level,
			nextLevel: account.level && (account.factors.length ? 'aal2' : 'aal1'),
		}),
		getUser: user,
		signInWithPassword: () => {
			account.level = 'aal1'
			return user()
		},
		challengeAndVerify: ({ factorId }) => {
			account.level = 'aal2'
			// Verifying a factor being set up turns TOTP on
			if (account.pending?.id == factorId) {
				account.factors = [{ ...account.pending, status: 'verified' }]
				account.pending = null
			}
			return {}
		},
		listFactors: () => ({
			all: [...account.factors, ...(account.pending ? [account.pending] : [])],
			totp: account.factors,
		}),
		enroll: () => {
			account.pending = { id: 'f-new', factor_type: 'totp', status: 'unverified' }
			return { totp: { secret: 'ABCDSECRET', qr_code: 'data:image/svg+xml;...' } }
		},
		unenroll: ({ factorId }) => {
			account.factors = account.factors.filter((f) => f.id != factorId)
			return {}
		},
		signOut: () => {
			account.level = null
			return {}
		},
	},
	errors,
)

export const data = {
	get_settings: [
		{
			view: 'list',
			sort: 'newest',
			last_collection: true,
			collection_id: null,
			theme: null,
			buttons: [],
			spaces: {},
			reminder_email: true,
			tags_sort: 'name',
			search_by_relevance: true,
			groups: [{ name: 'Work', collapsed: false, position: 0, collections: [1] }],
		},
	],
	// "Projects" (3 Bookmarks) with "Drafts" (2) inside, in the Work Group
	list_collections: [
		{ id: 1, name: 'Projects', parent_id: null, position: 0, icon: null, expanded: true, view_settings: {}, count: 3 },
		{ id: 2, name: 'Drafts', parent_id: 1, position: 0, icon: null, expanded: true, view_settings: {}, count: 2 },
	],
	// Every space's count: All, Unsorted and Trash each show 7
	list_bookmarks: [{ count: 7 }],
	list_tags: [],
	recent_tags: [],
	// No Bookmark shares a URL: none is a Duplicate
	find_bookmarks: [],
	bookmark_filters: {
		favorites: 0,
		notag: 0,
		note: 0,
		reminder: 0,
		duplicates: 0,
		accessed: { never: 0, day: 0, week: 0, month_ago: 0 },
		types: [],
		months: [],
	},
}

// A Bookmark as get_bookmark returns it
export const bookmarkRow = (fields) => ({
	id: 7,
	title: 'Example',
	description: '',
	url: 'https://example.com/a',
	domain: 'example.com',
	cover_url: null,
	favicon_url: null,
	images: [],
	note: '',
	favorite: false,
	type: 'link',
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T10:00:00+00:00',
	collection_id: null,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags: [],
	issues: [],
	accessed_at: null,
	access_count: 0,
	...fields,
})

// Saving records each item in the returned list; the edit screen then reads them back as Bookmark 9.
// get_bookmark starts as Bookmark 7, bookmarkRow's defaults.
export function recordSaves() {
	const saved = []
	data.save_bookmarks = ({ items }) => {
		saved.push(...items)
		data.get_bookmark = items.map((item) =>
			bookmarkRow({
				id: 9,
				title: item.title || item.file_name || 'New page',
				url: item.url ?? null,
				file_name: item.file_name,
			}),
		)
		return data.get_bookmark
	}
	data.get_bookmark = [bookmarkRow()]
	return saved
}

// Files uploaded to Storage: [bucket, path, body, options]; links made to a file: [path, options]
export const uploads = []
export const signed = []
const storage = {
	from: (bucket) => ({
		upload: async (...args) => (uploads.push([bucket, ...args]), { data: {}, error: null }),
		createSignedUrls: async () => ({ data: [], error: null }),
		createSignedUrl: async (path, expires, options) => (
			signed.push([path, options]),
			{ data: { signedUrl: 'https://files.test/signed' }, error: null }
		),
		remove: async () => ({ data: [], error: null }),
	}),
}

// Edge Functions: `invoked` collects [name, body]; `functionAnswers[name]` is what invoke resolves with
export const invoked = []
export const functionAnswers = {}
const functions = {
	invoke: async (name, { body }) => (
		invoked.push([name, body]),
		functionAnswers[name] ?? { data: null, error: { message: `${name}: no answer` } }
	),
}

export const client = { auth, rpc: fakeRpc(data).rpc, storage, functions, calls }
