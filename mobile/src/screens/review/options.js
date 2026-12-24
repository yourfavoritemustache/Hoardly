import { useState } from 'react'
import t from 't'

import { ScrollForm } from 'co/form'
import Header from 'co/navigation/header'
import RandomSource from 'co/bookmarks/random/source'

// Where the Bookmarks to review come from
function ReviewOptions({ navigation }) {
	const [collectionId, setCollectionId] = useState(0)

	const onStart = () => navigation.navigate('review/play', { collectionId })

	return (
		<ScrollForm>
			<Header.Buttons>
				<Header.Button title={t.s('start')} accessibilityLabel={t.s('start')} bold onPress={onStart} />
			</Header.Buttons>

			<RandomSource collectionId={collectionId} onChange={setCollectionId} navigation={navigation} />
		</ScrollForm>
	)
}

ReviewOptions.options = {
	title: t.s('review'),
}

export default ReviewOptions
