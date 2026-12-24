import { useState } from 'react'
import t from 't'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import PickFlatList from 'co/list/flat/pick'
import Toggle from 'co/form/toggle'
import Goto from 'co/goto'
import CollectionPath from 'co/collections/path'
import Header from 'co/navigation/header'

const spaces = [
	{ id: 0, label: t.s('allBookmarks') },
	{ id: -1, label: t.s('defaultCollection--1') },
]

// What to shuffle: only never accessed Bookmarks or any, from everywhere, Unsorted, or one Collection with its nested ones
function ShuffleOptions({ navigation }) {
	const [neverAccessed, setNeverAccessed] = useState(true)
	const [collectionId, setCollectionId] = useState(0)

	const onStart = () => navigation.navigate('shuffle/play', { collectionId, neverAccessed })

	const pickCollection = () =>
		navigation.navigate('collection/path', {
			parentId: collectionId,
			groupSelectable: false,
			onSelect: setCollectionId,
		})

	return (
		<ScrollForm>
			<Header.Buttons>
				<Header.Button title={t.s('start')} accessibilityLabel={t.s('start')} bold onPress={onStart} />
			</Header.Buttons>

			<Form>
				<Toggle last label={t.s('neverAccessed')} value={neverAccessed} onChange={setNeverAccessed} />
			</Form>

			<FormSection>
				<SectionText>{t.s('collection')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList options={spaces} selected={collectionId} onSelect={setCollectionId} />
				{collectionId > 0 ? (
					<CollectionPath last _id={collectionId} onPress={pickCollection} />
				) : (
					<Goto last icon='folder' label={t.s('selectCollection')} onPress={pickCollection} />
				)}
			</Form>
		</ScrollForm>
	)
}

ShuffleOptions.options = {
	title: t.s('shuffle'),
}

export default ShuffleOptions
