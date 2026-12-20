import { useMemo } from 'react'
import t from 't'
import { useSelector, useDispatch } from 'react-redux'
import { makeCollection } from 'data/selectors/collections'
import { status, query, count as getCount, getSearchEmpty, selectModeEnabled } from 'data/selectors/bookmarks'
import { selectAll } from 'data/actions/bookmarks'
import { SPACE_PER_PAGE } from 'data/constants/bookmarks'

import { getLabel as getSortLabel } from 'screens/collection/sort/options'
import { getIcon as getViewIcon } from 'screens/collection/view/options'
import { SectionView, SectionText } from 'co/style/section'
import Button from 'co/button'
import Icon from 'co/icon'
import { askExport } from '../export'
import { Loading } from './style'

export default function BookmarksHeader({ spaceId, navigation }) {
	const dispatch = useDispatch()
	const getCollection = useMemo(() => makeCollection(), [])

	const main = useSelector((state) => status(state, spaceId).main)
	const searching = useSelector((state) => !getSearchEmpty(state, spaceId))
	const foundCount = useSelector((state) => getCount(state, spaceId))
	const spaceQuery = useSelector((state) => query(state, spaceId))
	const { sort } = spaceQuery
	const { view, count } = useSelector((state) => getCollection(state, spaceId))
	const selectMode = useSelector((state) => selectModeEnabled(state, spaceId))
	const offline = useSelector((state) => state.bookmarks.spaces[spaceId]?.offline)

	const offlineNote = offline ? (
		<SectionView noBorder>
			<Icon name='wifi-off' size={16} color='text.secondary' />
			<SectionText numberOfLines={1}> {t.s('offlineList')}</SectionText>
		</SectionView>
	) : null

	if (main == 'empty') return offlineNote

	let title

	if (searching) {
		if (main == 'loaded')
			title = `${foundCount < SPACE_PER_PAGE ? foundCount : '∞'} ${t.s('bookmarks')} ${t.s('found').toLowerCase()}`
		else title = `${t.s('defaultCollection-0')} ${t.s('bookmarks')}…`
	}
	// Offline, the Collection's count is the server's: count what the phone holds
	else title = t.plural('bookmarksCount', offline ? foundCount : count)

	return (
		<>
			{offlineNote}
			<SectionView noBorder>
				{main == 'loading' ? <Loading /> : <SectionText numberOfLines={1}>{title}</SectionText>}

				{!selectMode && (
					<>
						<Button
							title={sort != 'sort' ? getSortLabel(sort) : undefined}
							icon={sort == 'sort' ? 'arrow-up-down' : undefined}
							color='text.secondary'
							accessibilityLabel={t.s('sortBy')}
							onPress={() => navigation.navigate('collection/sort', { _id: spaceId })}
						/>

						<Button
							icon={getViewIcon(view)}
							color='text.secondary'
							accessibilityLabel={t.s('view')}
							onPress={() => navigation.navigate('collection/view', { _id: spaceId })}
						/>

						<Button
							icon='download-2'
							color='text.secondary'
							accessibilityLabel={t.s('export')}
							onPress={() => askExport(spaceId, spaceQuery)}
						/>

						<Button
							icon='checkbox-multiple'
							color='text.secondary'
							accessibilityLabel={t.s('selectAll')}
							onPress={() => dispatch(selectAll(spaceId))}
						/>
					</>
				)}
			</SectionView>
		</>
	)
}
