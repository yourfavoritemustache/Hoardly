import t from 't'
import { useMemo, useLayoutEffect } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useDispatch } from 'react-redux'
import { query } from 'data/selectors/bookmarks'
import { makeCollection } from 'data/selectors/collections'
import { load } from 'data/actions/bookmarks'
import { OFFLINE_SPACE } from 'modules/offline'

import Header from 'co/navigation/header'
import Fab from '../fab'
import Bookmarks from 'co/bookmarks/items'
import Nested from './nested'

function SpaceScreen({
	route: {
		params: { spaceId },
	},
	navigation,
}) {
	//state
	const getCollection = useMemo(() => makeCollection(), [])
	const collectionTitle = useSelector((state) => getCollection(state, spaceId).title)
	const title = spaceId == OFFLINE_SPACE ? t.s('offlineBookmarks') : collectionTitle
	const sort = useSelector((state) => query(state, spaceId).sort)

	//callbacks
	const onCollectionPress = (spaceId) => navigation.push('space/browse', { spaceId })

	//effects
	const dispatch = useDispatch()
	useLayoutEffect(() => {
		dispatch(load(spaceId, { sort }))
	}, [spaceId, sort, dispatch])
	useLayoutEffect(() => navigation.setOptions({ title }), [navigation, title])

	return (
		<>
			<Bookmarks
				key={spaceId}
				spaceId={spaceId}
				onCollectionPress={onCollectionPress}
				header={<Nested spaceId={spaceId} onCollectionPress={onCollectionPress} />}
			/>

			<Fab spaceId={spaceId} navigation={navigation} />
		</>
	)
}

SpaceScreen.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			spaceId: PropTypes.number,
		}),
	}),
}

//headerRight is defined statically (not via setOptions in useEffect) so
//react-native-screens applies it once on screen creation, avoiding a race
//that crashed Android with "The specified child already has a parent".
SpaceScreen.options = ({
	navigation,
	route: {
		params: { spaceId },
	},
}) => ({
	title: '',
	headerRight: () => (
		<Header.ButtonsWrap>
			<Header.Button
				icon='search'
				// "Search"
				accessibilityLabel={t.s('defaultCollection-0')}
				onPress={() => navigation.navigate('space/search', { spaceId })}
			/>

			{spaceId > 0 && (
				<Header.Button icon='more' onPress={() => navigation.navigate('collection/edit', { _id: spaceId })} />
			)}
		</Header.ButtonsWrap>
	),
})

export default SpaceScreen
