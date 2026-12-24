import { useEffect, useEffectEvent, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { FlatList, useWindowDimensions } from 'react-native'
import { useDispatch, useSelector } from 'react-redux'
import t from 't'
import Api from 'data/modules/api'
import { BOOKMARK_LOAD_SUCCESS } from 'data/constants/bookmarks'
import { oneAccess } from 'data/actions/bookmarks'

import Button from 'co/button'
import { ActivityIndicator } from 'co/native'
import { EmptyView, EmptyTitle, EmptyViewSpace } from 'co/style/empty'
import { Wrap } from 'screens/browser/internal/style'
import Item from './item'
import { Page } from './style'

// One shuffle is one page of the server's random order, its largest; "Shuffle again" asks for another
const perPage = 200

const end = { _id: 'end' }
const keyExtractor = (item) => String(item._id)

// Random Bookmarks full screen, one under the other, each with its page open. Only the one shown loads its page, so
// nothing plays out of sight. Showing one is an access.
function ShufflePlay({ route: { params }, navigation }) {
	const { collectionId, neverAccessed } = params
	const dispatch = useDispatch()

	// The Bookmarks' ids in shuffled order; undefined while loading
	const [ids, setIds] = useState()
	const [failed, setFailed] = useState(false)
	const [round, setRound] = useState(0)
	const [active, setActive] = useState(0)
	// Those shown in this round: going back to one is no new access
	const accessed = useRef(new Set())

	useEffect(() => {
		let stale = false
		const search = neverAccessed ? '&search=accessed:never' : ''
		Api._get(`raindrops/${collectionId}?sort=random&nested=true&perpage=${perPage}${search}`).then(
			({ items, offline }) => {
				if (stale) return
				// Answered from the downloads: not shuffled, and their pages can't load
				if (offline) return setFailed(true)
				// In the store, so an edit or a removal from the edit view shows here
				for (const item of items) dispatch({ type: BOOKMARK_LOAD_SUCCESS, _id: item._id, item })
				setIds(items.map(({ _id }) => _id))
			},
			() => stale || setFailed(true),
		)
		return () => (stale = true)
	}, [dispatch, collectionId, neverAccessed, round])

	const onAgain = () => {
		accessed.current.clear()
		setIds()
		setFailed(false)
		setActive(0)
		setRound(round + 1)
	}

	const elements = useSelector((state) => state.bookmarks.elements)
	const items = (ids || []).map((id) => elements[id]).filter(Boolean)

	const activeId = items[active]?._id
	useEffect(() => {
		if (!activeId || accessed.current.has(activeId)) return
		accessed.current.add(activeId)
		dispatch(oneAccess(activeId))
	}, [dispatch, activeId])

	// Each Bookmark is as tall as the list; a new height (rotation) keeps the one shown in place
	const list = useRef(null)
	const [height, setHeight] = useState(useWindowDimensions().height)
	const keepPlace = useEffectEvent(() => list.current?.scrollToOffset({ offset: active * height, animated: false }))
	useEffect(() => keepPlace(), [height])

	const go = (index) => {
		if (index < 0 || index > items.length) return
		setActive(index)
		list.current?.scrollToOffset({ offset: index * height, animated: true })
	}

	// An open page takes a back gesture for its own history. The back arrow always leaves: the page closes first.
	const [leaving, setLeaving] = useState(false)
	useEffect(() => {
		if (leaving) navigation.goBack()
	}, [leaving, navigation])
	const onBack = () => setLeaving(true)

	const message = (title, button) => (
		<EmptyView>
			<EmptyTitle>{title}</EmptyTitle>
			<EmptyViewSpace />
			<Button icon='shuffle' title={button} onPress={onAgain} />
			<Button icon='arrow-left' title={t.s('back')} color='text.secondary' onPress={onBack} />
		</EmptyView>
	)

	const renderItem = ({ item, index }) => (
		<Page style={{ height }}>
			{item == end ? (
				message(t.s('shuffleEnd'), t.s('shuffleAgain'))
			) : (
				<Item
					item={item}
					active={index == active && !leaving}
					navigation={navigation}
					onBack={onBack}
					onNext={() => go(index + 1)}
					onPrev={() => go(index - 1)}
				/>
			)}
		</Page>
	)

	const content = () => {
		if (failed) return message(t.s('server'), t.s('tryAgain'))
		if (!ids)
			return (
				<EmptyView>
					<ActivityIndicator />
				</EmptyView>
			)
		if (!items.length) return message(t.s('noBookmarks'), t.s('tryAgain'))
		return (
			<FlatList
				ref={list}
				data={[...items, end]}
				extraData={active}
				keyExtractor={keyExtractor}
				renderItem={renderItem}
				getItemLayout={(data, index) => ({ length: height, offset: height * index, index })}
				pagingEnabled
				showsVerticalScrollIndicator={false}
				initialNumToRender={1}
				windowSize={3}
				onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
				onMomentumScrollEnd={({ nativeEvent }) => setActive(Math.round(nativeEvent.contentOffset.y / height))}
			/>
		)
	}

	return <Wrap>{content()}</Wrap>
}

ShufflePlay.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			collectionId: PropTypes.number, //0 for all, -1 for Unsorted; a Collection takes its nested ones in
			neverAccessed: PropTypes.bool,
		}),
	}),
}

ShufflePlay.options = {
	headerShown: false,
}

export default ShufflePlay
