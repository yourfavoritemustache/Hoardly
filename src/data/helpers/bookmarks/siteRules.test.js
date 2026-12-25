import { describe, it, expect } from 'vitest'
import { unknownPiece } from './siteRules'

describe('unknownPiece', () => {
	it('finds the first {piece} a Site doesn’t have, as the server does', () => {
		const pieces = ['repo', 'username']
		expect(unknownPiece('{repo} by {username}', pieces)).toBeUndefined()
		expect(unknownPiece('Text, a lone } and a lone {', pieces)).toBeUndefined()
		expect(unknownPiece('{repo} {foo} {bar}', pieces)).toBe('{foo}')
		expect(unknownPiece('{Repo}', pieces)).toBe('{Repo}')
		expect(unknownPiece('{user name}', pieces)).toBe('{user name}')
		expect(unknownPiece('{}', pieces)).toBe('{}')
	})
})
