import t from 't'

import { Form, FormSection } from 'co/form'
import { SectionText } from 'co/style/section'
import PickFlatList from 'co/list/flat/pick'
import Goto from 'co/goto'
import CollectionPath from 'co/collections/path'

const spaces = [
	{ id: 0, label: t.s('allBookmarks') },
	{ id: -1, label: t.s('defaultCollection--1') },
]

// Where random Bookmarks come from: everywhere (0), Unsorted (-1), or one Collection with its nested ones
export default function RandomSource({ collectionId, onChange, navigation }) {
	const pickCollection = () =>
		navigation.navigate('collection/path', {
			parentId: collectionId,
			groupSelectable: false,
			onSelect: onChange,
		})

	return (
		<>
			<FormSection>
				<SectionText>{t.s('collection')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList options={spaces} selected={collectionId} onSelect={onChange} />
				{collectionId > 0 ? (
					<CollectionPath last _id={collectionId} onPress={pickCollection} />
				) : (
					<Goto last icon='folder' label={t.s('selectCollection')} onPress={pickCollection} />
				)}
			</Form>
		</>
	)
}
