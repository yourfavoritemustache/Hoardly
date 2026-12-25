import { useRef, useState } from 'react'
import t from 't'
import { unknownPiece } from 'data/helpers/bookmarks/siteRules'

import { Form, FormSection, Input } from 'co/form'
import { SectionText } from 'co/style/section'
import { Piece, Pieces, PieceText, Problem } from './style'

// The server's limit too (clean_format in supabase/migrations)
const maxLength = 500

// One format of a Site rule: its text, and the Site's pieces, each put where the cursor is on a tap
export default function SiteRuleFormat({ label, value, pieces, disabled, onChange }) {
	// The field's cursor, or null for one never focused: pieces go to its end
	const cursor = useRef(null)
	// Moves the cursor after a piece is put in, until the field reports where it is
	const [selection, setSelection] = useState()
	const unknown = unknownPiece(value, pieces)

	const onSelectionChange = ({ nativeEvent }) => {
		cursor.current = nativeEvent.selection
		setSelection(undefined)
	}
	// Android reports the cursor only once it leaves the start, before the focus or after it
	const onFocus = () => (cursor.current ??= { start: 0, end: 0 })

	const onPiece = (piece) => {
		const { start, end } = cursor.current || { start: value.length, end: value.length }
		const before = value.slice(0, start) + piece
		const next = { start: before.length, end: before.length }
		if (cursor.current) cursor.current = next
		setSelection(next)
		onChange(before + value.slice(end))
	}

	return (
		<>
			<FormSection>
				<SectionText>{label}</SectionText>
			</FormSection>
			<Form>
				<Input
					last
					accessibilityLabel={label}
					autoCapitalize='none'
					maxLength={maxLength}
					editable={!disabled}
					value={value}
					selection={selection}
					returnKeyType='done'
					onFocus={onFocus}
					onSelectionChange={onSelectionChange}
					onChangeText={onChange}
				/>
			</Form>
			{unknown ? (
				<Problem accessibilityRole='alert' accessibilityLiveRegion='polite'>
					{t.format('siteRuleUnknownPiece', pieces.map((p) => `{${p}}`).join(', '), unknown)}
				</Problem>
			) : null}
			<Pieces>
				{pieces.map((piece) => (
					<Piece key={piece} disabled={disabled} onPress={() => onPiece(`{${piece}}`)}>
						<PieceText>{`{${piece}}`}</PieceText>
					</Piece>
				))}
			</Pieces>
		</>
	)
}
