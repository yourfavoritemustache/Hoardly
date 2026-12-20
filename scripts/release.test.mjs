import { expect, test } from 'vitest'
import { applyRelease } from './release.mjs'

test('adds the release entry, listing its PRs and commits, at the top of NEWS.md', () => {
	const news = '# News\n\nIntro.\n\n---\n\n## Reminder preset: Tonight (#140, 2026-12-20)\n\nText.\n'
	const changes = [
		{ pr: 145, title: 'Reminder preset: Tonight (#140)' },
		{ sha: '7aaa83b', title: 'Android: build the APK for each release tag' },
	]
	expect(applyRelease(news, { version: '1.2.0', date: '2026-12-21', changes })).toBe(
		'# News\n\nIntro.\n\n---\n\n' +
			'## Release 1.2.0 (tag `v1.2.0`, 2026-12-21)\n\n' +
			'Hoardly 1.2.0 holds: Reminder preset: Tonight (#140) (#145); Android: build the APK for each release tag (commit `7aaa83b`).\n\n' +
			'## Reminder preset: Tonight (#140, 2026-12-20)\n\nText.\n',
	)
})
