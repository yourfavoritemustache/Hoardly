import { describe, it, expect } from 'vitest'
import { parseImport } from './import'

// Synthetic files shaped like each exporter's output
const chrome = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1600000000" LAST_MODIFIED="1600000100" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
    <DL><p>
        <DT><A HREF="https://a.test/" ADD_DATE="1600000000" ICON="data:image/png;base64,AAAA">A &amp; B</A>
        <DT><H3 ADD_DATE="1600000000" LAST_MODIFIED="1600000100">Dev</H3>
        <DL><p>
            <DT><A HREF="https://b.test/?x=1&amp;y=2" ADD_DATE="1600000200">B</A>
        </DL><p>
    </DL><p>
    <DT><A HREF="https://loose.test/" ADD_DATE="1600000300">Loose</A>
</DL><p>
`

const firefox = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks Menu</H1>
<DL><p>
    <DT><A HREF="place:sort=8&amp;maxResults=10" ADD_DATE="1600000000">Recent</A>
    <HR>
    <DT><H3 ADD_DATE="1600000000" LAST_MODIFIED="1600000100" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks Toolbar</H3>
    <DL><p>
        <DT><A HREF="https://c.test/" ADD_DATE="1600000000" LAST_MODIFIED="1600000500" TAGS="js,web">C</A>
    </DL><p>
</DL>
`

const raindropHtml = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Raindrop.io Bookmarks</TITLE>
<H1>Raindrop.io Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1670295345" LAST_MODIFIED="1759971360">Reading</H3>
  <DL><p>
    <DT><A HREF="https://d.test/" ADD_DATE="1669477774" LAST_MODIFIED="1715636660" TAGS="beauty,Web" DATA-COVER="https://d.test/c.jpg" DATA-IMPORTANT="true">D</A>
    <DD>My note &lt;3
    <DD><blockquote COLOR="undefined" ADD_DATE="1696660182">A highlight</blockquote>
    <DT><A HREF="https://e.test/" ADD_DATE="1669477775" LAST_MODIFIED="1669477775" TAGS="" DATA-COVER="" DATA-IMPORTANT="false">E</A>
    <DD><blockquote COLOR="undefined" ADD_DATE="1696660182">Only a highlight</blockquote>
    <DT><H3 ADD_DATE="1670295345" LAST_MODIFIED="1759971360">Empty</H3>
    <DL><p>
    </DL><p>
  </DL><p>
</DL><p>
`

const raindropCsv =
	'﻿id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite\r\n' +
	'1,D,"My note <3","An excerpt, with a comma\nand a ""quote""",https://d.test/,Reading,"beauty, Web",2022-11-26T15:49:34.000Z,https://d.test/c.jpg,"Highlight:A highlight",true\r\n' +
	'2,E,,,https://e.test/,Reading,,2022-11-26T15:49:35.000Z,,"Highlight:Only a highlight",false\r\n'

describe('parseImport', () => {
	it('reads a Chrome file: folder tree, links, dates; loose links in an untitled bucket', () => {
		const { items, count } = parseImport([chrome])
		expect(items).toEqual([
			{
				title: 'Bookmarks bar',
				folders: [
					{
						title: 'Dev',
						folders: [],
						bookmarks: [
							expect.objectContaining({
								link: 'https://b.test/?x=1&y=2',
								title: 'B',
								created: '2020-09-13T12:30:00.000Z',
							}),
						],
					},
				],
				bookmarks: [
					{
						link: 'https://a.test/',
						title: 'A & B',
						excerpt: '',
						note: '',
						tags: [],
						cover: '',
						important: false,
						created: '2020-09-13T12:26:40.000Z',
						lastUpdate: undefined,
					},
				],
			},
			{ title: '', folders: [], bookmarks: [expect.objectContaining({ link: 'https://loose.test/', title: 'Loose' })] },
		])
		expect(count).toEqual({ folders: 2, bookmarks: 3, tags: 0, duplicates: 0 })
	})

	it('reads a Firefox file: Tags kept, place: links and separators dropped', () => {
		const { items, count } = parseImport([firefox])
		expect(items).toEqual([
			{
				title: 'Bookmarks Toolbar',
				folders: [],
				bookmarks: [
					expect.objectContaining({
						link: 'https://c.test/',
						tags: ['js', 'web'],
						lastUpdate: '2020-09-13T12:35:00.000Z',
					}),
				],
			},
		])
		expect(count).toEqual({ folders: 1, bookmarks: 1, tags: 2, duplicates: 0 })
	})

	it('reads Raindrop HTML and CSV together: Notes, Tags, cover, Favorite and dates from the HTML, excerpts from the CSV; Highlights dropped', () => {
		const { items, count } = parseImport([raindropCsv, raindropHtml])
		expect(items).toEqual([
			{
				title: 'Reading',
				folders: [{ title: 'Empty', folders: [], bookmarks: [] }],
				bookmarks: [
					{
						link: 'https://d.test/',
						title: 'D',
						excerpt: 'An excerpt, with a comma\nand a "quote"',
						note: 'My note <3',
						tags: ['beauty', 'Web'],
						cover: 'https://d.test/c.jpg',
						important: true,
						created: '2022-11-26T15:49:34.000Z',
						lastUpdate: '2024-05-13T21:44:20.000Z',
					},
					{
						link: 'https://e.test/',
						title: 'E',
						excerpt: '',
						note: '',
						tags: [],
						cover: '',
						important: false,
						created: '2022-11-26T15:49:35.000Z',
						lastUpdate: '2022-11-26T15:49:35.000Z',
					},
				],
			},
		])
		expect(count).toEqual({ folders: 2, bookmarks: 2, tags: 2, duplicates: 0 })
	})

	it('reads a Raindrop CSV alone: a folder per folder column, Notes, excerpts, Tags, dates, cover, Favorite', () => {
		const csv = raindropCsv + '3,F,,,https://f.test/,,,,,,false\r\n'
		const { items, count } = parseImport([csv])
		expect(items).toEqual([
			{
				title: 'Reading',
				folders: [],
				bookmarks: [
					{
						link: 'https://d.test/',
						title: 'D',
						excerpt: 'An excerpt, with a comma\nand a "quote"',
						note: 'My note <3',
						tags: ['beauty', 'Web'],
						cover: 'https://d.test/c.jpg',
						important: true,
						created: '2022-11-26T15:49:34.000Z',
						lastUpdate: undefined,
					},
					expect.objectContaining({ link: 'https://e.test/', title: 'E', note: '', tags: [], important: false }),
				],
			},
			{ title: '', folders: [], bookmarks: [expect.objectContaining({ link: 'https://f.test/', created: undefined })] },
		])
		expect(count).toEqual({ folders: 1, bookmarks: 3, tags: 2, duplicates: 0 })
	})

	it('reads a Raindrop CSV nested folder ("Parent/Child") as a folder inside its parent', () => {
		const csv =
			'id,title,url,folder\r\n' +
			'1,A,https://a.test/,Work/Dev\r\n' +
			'2,B,https://b.test/,Work\r\n' +
			'3,C,https://c.test/,Work/Dev/JS\r\n'
		const { items, count } = parseImport([csv])
		expect(items).toEqual([
			{
				title: 'Work',
				bookmarks: [expect.objectContaining({ link: 'https://b.test/' })],
				folders: [
					{
						title: 'Dev',
						bookmarks: [expect.objectContaining({ link: 'https://a.test/' })],
						folders: [{ title: 'JS', folders: [], bookmarks: [expect.objectContaining({ link: 'https://c.test/' })] }],
					},
				],
			},
		])
		expect(count).toEqual({ folders: 3, bookmarks: 3, tags: 0, duplicates: 0 })
	})

	it('finds nothing in a file that is not bookmarks', () => {
		expect(parseImport(['hello']).items).toEqual([])
		expect(parseImport(['a,b\n1,2']).items).toEqual([])
	})
})
