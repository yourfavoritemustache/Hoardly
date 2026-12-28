import { useState } from 'react'
import t from 't'

import { Form, ScrollForm } from 'co/form'
import Toggle from 'co/form/toggle'
import Header from 'co/navigation/header'
import RandomSource from 'co/bookmarks/random/source'

// What to review: any Bookmarks or only never accessed ones, and where from
function ReviewOptions({ navigation }) {
	const [neverAccessed, setNeverAccessed] = useState(false)
	const [collectionId, setCollectionId] = useState(0)

	const onStart = () => navigation.navigate('review/play', { collectionId, neverAccessed })

	return (
		<ScrollForm>
			<Header.Buttons>
				<Header.Button title={t.s('start')} accessibilityLabel={t.s('start')} bold onPress={onStart} />
			</Header.Buttons>

			<Form>
				<Toggle last label={t.s('neverAccessed')} value={neverAccessed} onChange={setNeverAccessed} />
			</Form>

			<RandomSource collectionId={collectionId} onChange={setCollectionId} navigation={navigation} />
		</ScrollForm>
	)
}

ReviewOptions.options = {
	title: t.s('review'),
}

export default ReviewOptions
