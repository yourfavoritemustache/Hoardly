import { useState } from 'react'
import t from 't'
import { NoteInput } from './note.style'

const maxHeight = 168

export default function BookmarkEditNote({ item: { note }, focus, status, onChange }) {
	// Taller than the field, so it has text to scroll to
	const [overflows, setOverflows] = useState(false)

	const onChangeNote = (note) => onChange({ note })

	const onContentSizeChange = ({ nativeEvent }) => setOverflows(nativeEvent.contentSize.height > maxHeight)

	// The page's scroll takes over any drag that starts on an input, unless the input disallows it.
	// An overflowing Note keeps the drag, even when the finger leaves the field; a shorter one lets the page scroll.
	return (
		<NoteInput
			last
			optional
			value={note}
			multiline={true}
			blurOnSubmit={false}
			autoCorrect={false}
			spellCheck={false}
			maxHeight={maxHeight}
			disallowInterruption={overflows}
			shouldCancelWhenOutside={!overflows}
			enablesReturnKeyAutomatically={false}
			autoFocus={focus == 'note'}
			placeholder={t.s('note')}
			onChangeText={onChangeNote}
			onContentSizeChange={onContentSizeChange}
		/>
	)
}
