import t from 't'
import { Alert } from 'react-native'
import { useSelector, useDispatch } from 'react-redux'
import { set } from 'data/actions/config'
import { manyChangeView } from 'data/actions/collections'
import { reorder } from 'data/actions/tags'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import PickFlatList from 'co/list/flat/pick'
import Toggle from 'co/form/toggle'
import { getOptions as getViews } from 'screens/collection/view/options'
import { getLabel as getSortLabel } from 'screens/collection/sort/options'

// As the web's Settings › App: the default view and sort are the server's settings, Tags sort and search by
// relevance stay on the device, as they stay in the browser
const sorts = ['-created', 'created', 'title', 'domain', 'sort'].map((id) => ({ id, label: getSortLabel(id) }))
const tagSorts = [
	{ id: '_id', label: t.s('byName') },
	{ id: '-count', label: t.s('byBookmarksCount') },
]

function SettingsDefaults() {
	const dispatch = useDispatch()
	const { default_collection_view, raindrops_sort, tags_sort, raindrops_search_by_score } = useSelector(
		(state) => state.config,
	)

	const onView = (view) => {
		dispatch(set('default_collection_view', view))
		Alert.alert(t.s('defaultViewChanged'), t.format('defaultViewDescription', t.s(`view_${view}`)), [
			{ text: t.s('remainUntouched'), style: 'cancel' },
			{ text: t.s('updateAll'), onPress: () => dispatch(manyChangeView(view)) },
		])
	}

	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{t.s('defaultViewMode')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList options={getViews()} selected={default_collection_view} onSelect={onView} />
			</Form>

			<FormSection>
				<SectionText>{t.s('defaultSort')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList
					options={sorts}
					selected={raindrops_sort}
					onSelect={(sort) => dispatch(set('raindrops_sort', sort))}
				/>
			</Form>

			<FormSection>
				<SectionText>{t.s('defaultCollection-0')}</SectionText>
			</FormSection>
			<Form>
				<Toggle
					last
					label={t.s('sortByRelevance')}
					value={raindrops_search_by_score}
					onChange={(value) => dispatch(set('raindrops_search_by_score', value))}
				/>
			</Form>

			<FormSection>
				<SectionText>{t.s('sortTags')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList options={tagSorts} selected={tags_sort} onSelect={(sort) => dispatch(reorder(sort))} />
			</Form>
		</ScrollForm>
	)
}

SettingsDefaults.options = {
	title: t.s('viewsAndSorts'),
}

export default SettingsDefaults
