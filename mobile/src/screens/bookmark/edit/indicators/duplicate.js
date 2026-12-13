import { useContext } from 'react'
import t from 't'
import { ThemeContext } from 'styled-components/native'

import { Form } from 'co/form'
import { Warning } from 'co/alert'
import Button from 'co/button'

// duplicate: the id of the oldest Bookmark with this URL
export default function IndicatorDuplicate({ item: { duplicate }, navigation }) {
	const { isExtension } = useContext(ThemeContext)

	const onPress = () => navigation.push('bookmark/edit', { _id: duplicate })

	if (!duplicate || isExtension) return null

	return (
		<Form>
			<Warning icon='file-copy' message={t.s('duplicateBookmark')}>
				<Button color='blue' title={t.s('openOriginal')} onPress={onPress} />
			</Warning>
		</Form>
	)
}
