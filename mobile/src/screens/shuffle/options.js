import { useState } from 'react'
import t from 't'

import { Form, ScrollForm } from 'co/form'
import Toggle from 'co/form/toggle'
import Header from 'co/navigation/header'
import RandomSource from 'co/bookmarks/random/source'

// What to shuffle: only never accessed Bookmarks or any, and where from
function ShuffleOptions({ navigation }) {
	const [neverAccessed, setNeverAccessed] = useState(true)
	const [collectionId, setCollectionId] = useState(0)

	const onStart = () => navigation.navigate('shuffle/play', { collectionId, neverAccessed })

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

ShuffleOptions.options = {
	title: t.s('shuffle'),
}

export default ShuffleOptions
