import { useEffect, useEffectEvent, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { FlatList, useWindowDimensions } from 'react-native'
import { useDispatch } from 'react-redux'
import t from 't'
import { oneAccess } from 'data/actions/bookmarks'

import Button from 'co/button'
import { ActivityIndicator } from 'co/native'
import { EmptyView, EmptyTitle, EmptyViewSpace } from 'co/style/empty'
import useRandomBookmarks from 'co/bookmarks/random/useRandomBookmarks'
import { Wrap } from 'screens/browser/internal/style'
import Item from './item'
import { Page } from './style'

const end = { _id: 'end' }
const keyExtractor = (item) => String(item._id)

// Random Bookmarks full screen, one under the other, each with its page open. Only the one shown loads its page, so
// nothing plays out of sight. Showing one is an access.
function ShufflePlay({ route: { params }, navigation }) {
	const dispatch = useDispatch()

	const { items, failed, again } = useRandomBookmarks(params)
	const [active, setActive] = useState(0)
	// Those shown in this round: going back to one is no new access
	const accessed = useRef(new Set())

	const onAgain = () => {
		accessed.current.clear()
		setActive(0)
		again()
	}

	const activeId = items?.[active]?._id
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
		if (!items)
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
