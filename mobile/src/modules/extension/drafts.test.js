import toDrafts from './drafts'

it('turns a plain URL into one link draft, titled by the subject', () => {
	expect(toDrafts({ text: 'https://example.com/a', subject: 'Example' })).toEqual({
		type: 'url',
		values: [{ link: 'https://example.com/a', title: 'Example' }],
	})
})

it('finds the link inside free text', () => {
	expect(toDrafts({ text: 'Watch "Cats" on YouTube: https://youtu.be/xyz.' })).toEqual({
		type: 'url',
		values: [{ link: 'https://youtu.be/xyz' }],
	})
})

it('has nothing to save from text without a link', () => {
	expect(toDrafts({ text: 'just some words, hosts.txt', subject: 'Note' })).toBeNull()
	expect(toDrafts({})).toBeNull()
})

it('makes one upload draft per shared file', () => {
	const files = [
		{ uri: 'content://media/1', type: 'image/jpeg', name: 'a.jpg' },
		{ uri: 'content://media/2', type: 'image/png', name: 'b.png' },
	]
	expect(toDrafts({ files })).toEqual({ type: 'file', values: files.map((file) => ({ file })) })
})

it('keeps each mime type, and names a file the provider left unnamed', () => {
	expect(
		toDrafts({
			files: [
				{ uri: 'content://docs/report%20q4.pdf', type: 'application/pdf', name: null },
				{ uri: 'content://media/video/3', type: null, name: 'clip.mp4' },
			],
		}).values,
	).toEqual([
		{ file: { uri: 'content://docs/report%20q4.pdf', type: 'application/pdf', name: 'report%20q4.pdf' } },
		{ file: { uri: 'content://media/video/3', type: 'application/octet-stream', name: 'clip.mp4' } },
	])
})

it('prefers the link when text with a link comes with files', () => {
	expect(
		toDrafts({ text: 'https://example.com', files: [{ uri: 'content://media/1', type: 'image/png', name: 'a.png' }] }),
	).toEqual({ type: 'url', values: [{ link: 'https://example.com' }] })
})
