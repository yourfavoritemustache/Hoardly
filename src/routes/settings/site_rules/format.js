import s from './index.module.styl'
import React, { useLayoutEffect, useRef } from 'react'
import t from '~t'
import { unknownPiece } from '~data/helpers/bookmarks/siteRules'

import { Label, SubLabel, Text } from '~co/common/form'
import Button from '~co/common/button'

// One format of a Site rule: its text, and the Site's pieces, each put where the cursor is on a click
export default function SiteRuleFormat({ label, value, pieces, disabled, onChange }) {
	const field = useRef(null)
	// A field never focused has no cursor: pieces go to its end
	const focused = useRef(false)
	const cursor = useRef(null)
	const unknown = unknownPiece(value, pieces)

	const onPiece = (piece) => {
		const [start, end] = focused.current
			? [field.current.selectionStart, field.current.selectionEnd]
			: [value.length, value.length]
		cursor.current = start + piece.length
		onChange(value.slice(0, start) + piece + value.slice(end))
	}

	// After a piece is put in, typing goes on behind it
	useLayoutEffect(() => {
		if (cursor.current === null) return
		field.current.focus()
		field.current.setSelectionRange(cursor.current, cursor.current)
		cursor.current = null
	}, [value])

	return (
		<>
			<Label>{label}</Label>
			<div>
				<Text
					ref={field}
					aria-label={label}
					aria-invalid={!!unknown}
					maxLength={500}
					disabled={disabled}
					value={value}
					onFocus={() => (focused.current = true)}
					onChange={(e) => onChange(e.target.value)}
				/>
				{unknown && (
					<SubLabel role='alert' className={s.error}>
						{t.format('siteRuleUnknownPiece', pieces.map((p) => `{${p}}`).join(', '), unknown)}
					</SubLabel>
				)}
				<div className={s.pieces}>
					{pieces.map((piece) => (
						<Button
							key={piece}
							variant='outline'
							size='small'
							disabled={disabled}
							onClick={() => onPiece(`{${piece}}`)}
						>
							<span>{`{${piece}}`}</span>
						</Button>
					))}
				</div>
			</div>
		</>
	)
}
