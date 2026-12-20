// Prepares the standing release PR's branch: bumps both package.json versions (and lockfiles) and adds the NEWS.md
// release entry for every commit since the last vX.Y.Z tag. Run by .github/workflows/release.yml; docs/agents/releases.md
// Usage: node scripts/release.mjs <body-file>   prints the version, or nothing when no PR since the tag needs a release
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const BUMPS = ['none', 'patch', 'minor', 'major']

export function applyRelease(news, { version, date, changes }) {
	const list = changes.map((c) => (c.pr ? `${c.title} (#${c.pr})` : `${c.title} (commit \`${c.sha}\`)`)).join('; ')
	const entry = `## Release ${version} (tag \`v${version}\`, ${date})\n\nHoardly ${version} holds: ${list}.\n\n`
	const rule = '---\n\n'
	const at = news.indexOf(rule)
	if (at < 0) throw new Error('NEWS.md has no --- line')
	return news.slice(0, at + rule.length) + entry + news.slice(at + rule.length)
}

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim()

function main(bodyFile) {
	const last = run('git', ['tag', '-l', 'v*.*.*', '--sort=-v:refname'])
		.split('\n')
		.find((t) => /^v\d+\.\d+\.\d+$/.test(t))
	if (!last) throw new Error('No vX.Y.Z tag')

	let bump = 0
	const changes = run('git', ['log', '--reverse', '--format=%h%x09%s', `${last}..HEAD`])
		.split('\n')
		.filter(Boolean)
		.map((line) => {
			const [sha, subject] = line.split('\t')
			const m = subject.match(/^(.*) \(#(\d+)\)$/)
			if (!m) return { sha, title: subject }
			let labels
			try {
				labels = run('gh', ['pr', 'view', m[2], '--json', 'labels', '-q', '.labels[].name']).split('\n')
			} catch {
				return { sha, title: subject } // (#N) names an issue: a commit pushed without a PR
			}
			// A PR with no release: label counts as none
			for (const l of labels) if (l.startsWith('release:')) bump = Math.max(bump, BUMPS.indexOf(l.slice(8)))
			return { pr: Number(m[2]), title: m[1] }
		})
	if (!bump) return

	const [major, minor, patch] = last.slice(1).split('.').map(Number)
	const version = [
		[major, minor, patch + 1],
		[major, minor + 1, 0],
		[major + 1, 0, 0],
	][bump - 1].join('.')

	const date = new Date().toISOString().slice(0, 10)
	writeFileSync('NEWS.md', applyRelease(readFileSync('NEWS.md', 'utf8'), { version, date, changes }))
	for (const dir of ['.', 'mobile'])
		run('npm', ['version', version, '--no-git-tag-version', '--allow-same-version'], dir)

	const migrations = run('git', [
		'diff',
		'--name-only',
		'--diff-filter=A',
		`${last}..HEAD`,
		'--',
		'supabase/migrations',
	])
	const body = [
		`Release ${version}: ${changes.length} change(s) since \`${last}\`. Merging tags \`v${version}\` and builds the APK.`,
		'Regenerated after each merge to `main`: edits to this branch are lost then. Edit the version or the `NEWS.md` entry just before merging.',
		migrations
			? `Migrations since \`${last}\`:\n\n${migrations
					.split('\n')
					.map((f) => `- \`${f}\``)
					.join('\n')}\n\n- [ ] Applied to the hosted project (merging means they are)`
			: `No migrations since \`${last}\`.`,
	].join('\n\n')
	writeFileSync(bodyFile, body + '\n')
	console.log(version)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv[2])
