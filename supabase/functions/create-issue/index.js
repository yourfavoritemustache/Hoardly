// Supabase Edge Function create-issue: Report a problem, from the web and Android apps, filed as a GitHub issue.
// The logic is in handler.js; this file only wires in the Supabase session check and the GitHub API.
//
// Secrets, never sent to a client:
//   supabase secrets set GITHUB_TOKEN=<fine-grained token: Issues read and write, on this repository only>
//   supabase secrets set GITHUB_REPO=<owner>/<repo>
// Deploy: supabase functions deploy create-issue

import { createClient } from 'npm:@supabase/supabase-js@2'
import { handleCreateIssue } from './handler.js'

Deno.serve((req) =>
	handleCreateIssue(req, {
		// Anyone signed in may report
		verifySession: async (jwt) => {
			const supabase = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'))
			const { data, error } = await supabase.auth.getUser(jwt)
			return !error && !!data.user
		},
		createIssue: async (issue) => {
			const res = await fetch(`https://api.github.com/repos/${Deno.env.get('GITHUB_REPO')}/issues`, {
				method: 'POST',
				headers: {
					authorization: `Bearer ${Deno.env.get('GITHUB_TOKEN')}`,
					accept: 'application/vnd.github+json',
					'content-type': 'application/json',
					'user-agent': 'hoardly-create-issue',
				},
				body: JSON.stringify(issue),
			})
			if (!res.ok)
				throw new Error(
					`GitHub ${res.status} for repo "${Deno.env.get('GITHUB_REPO')}": ${(await res.text()).slice(0, 300)}`,
				)
			const created = await res.json()
			return { number: created.number, url: created.html_url }
		},
		now: () => new Date(),
	}),
)
