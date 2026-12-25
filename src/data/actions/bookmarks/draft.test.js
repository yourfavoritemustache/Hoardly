import { describe, expect, it } from 'vitest'
import { draftLoad } from './draft'

const prefilled = (link) =>
	draftLoad(link, { item: { link, title: 'T', excerpt: 'E', cover: 'C', collectionId: 2 } }).newOne.item

describe('draftLoad', () => {
	it.each([
		'https://www.instagram.com/p/AAA/?igsh=x',
		'https://www.instagram.com/jane.doe/reel/AAA/',
		'https://www.facebook.com/some.page/posts/a-slug/123/',
		'https://m.facebook.com/story.php?story_fbid=1&id=2',
		'https://www.facebook.com/share/p/AAA/',
		'https://fb.watch/abc/',
		'https://www.linkedin.com/posts/jane-doe_topic-activity-1-ab',
		'https://it.linkedin.com/feed/update/urn:li:activity:1/',
		'https://lnkd.in/abc',
		'https://github.com/a/b',
		'https://github.com/a/b/?tab=readme-ov-file#top',
		'https://www.youtube.com/watch?v=Q86qzJ1K1Ss',
		'https://m.youtube.com/watch?app=desktop&v=Q86qzJ1K1Ss&t=1s',
		'https://youtu.be/Q86qzJ1K1Ss?si=abc',
		'https://www.youtube.com/shorts/Q86qzJ1K1Ss',
	])('sends the title and description an app read from %s apart from typed ones', (link) => {
		expect(prefilled(link)).toEqual({ link, cover: 'C', collectionId: 2, pageTitle: 'T', pageExcerpt: 'E' })
	})

	it.each([
		'https://www.instagram.com/jane.doe/',
		'https://www.facebook.com/some.page',
		'https://www.facebook.com/some.page/videos/',
		'https://www.linkedin.com/in/jane-doe/',
		'https://github.com/a',
		'https://github.com/a/b/issues/1',
		'https://github.com/topics/ai',
		'https://github.com/pulls/assigned',
		'https://notgithub.com/a/b',
		'https://www.youtube.com/@stanfordonline',
		'https://www.youtube.com/playlist?list=PL123',
		'https://www.youtube.com/watch?v=short',
		'https://example.com/?u=https://github.com/a/b',
	])('keeps them for %s', (link) => {
		expect(prefilled(link)).toMatchObject({ title: 'T', excerpt: 'E' })
	})

	it('leaves the options as they are, and an existing Bookmark has no item', () => {
		expect(
			draftLoad('https://github.com/a/b', { item: { link: 'https://github.com/a/b' }, autoCreate: false }).newOne
				.autoCreate,
		).toBe(false)
		expect(draftLoad(7).newOne).toEqual({})
	})
})
