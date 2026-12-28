import styled from 'styled-components/native'
import { LegacyScrollView as ScrollView } from 'react-native-gesture-handler'
import { Input } from 'co/form'

// Scrolls a Note taller than this on its own, inside the page's scroll.
// Without nested scrolling, a drag that reaches the Note's top or bottom doesn't go on to move the page.
export const NoteScroll = styled(ScrollView).attrs({
	nestedScrollEnabled: false,
	keyboardShouldPersistTaps: 'always',
})`
	flex-grow: 0;
	max-height: 168px;
`

export const NoteInput = styled(Input)`
	font-size: ${({ theme }) => theme.fontSize.secondary}px;
`
