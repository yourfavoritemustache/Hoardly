// Report a problem, shared by the web and Android apps: sends the report to the create-issue Edge Function
// (supabase/functions/create-issue), which files it as a GitHub issue.
// invoke: (name, { body }) → { data, error }, as supabase.functions.invoke. context: what the platform knows about
// where the report comes from (platform, page, appVersion, os, device, browser, window).
// Throws on a blank title or any failure, so the form can keep what was typed.
export async function submitBugReport(invoke, { title, description = '' }, context) {
	title = title.trim()
	if (!title) throw new Error('Title is required')

	const { data, error } = await invoke('create-issue', { body: { title, description, context } })
	if (error || !data?.url) throw new Error(error?.message ?? data?.error ?? 'Could not file the report')
	return { number: data.number, url: data.url }
}
