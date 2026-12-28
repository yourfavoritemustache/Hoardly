import { useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import { useDispatch, useStore } from 'react-redux'
import t from 't'
import { BOOKMARK_LOAD_SUCCESS } from 'data/constants/bookmarks'
import { oneTrash, oneUpdate } from 'data/actions/bookmarks'
import { getBookmark, getMeta } from 'data/helpers/bookmarks'

import Button from 'co/button'
import { ActivityIndicator } from 'co/native'
import { EmptyView, EmptyTitle, EmptyViewSpace } from 'co/style/empty'
import useRandomBookmarks from 'co/bookmarks/random/useRandomBookmarks'
import { Wrap, Toolbar } from 'screens/browser/internal/style'
import * as browser from 'screens/browser'
import { opensInReader } from 'screens/browser/internal/reader'
import Card from './card'
import Menu from './menu'
import { hasPage } from './page'
import { Deck } from './style'

// The header covers the top
const edges = ['left', 'right', 'bottom']

// Random Bookmarks as a deck of cards, each with its page: one swiped left goes to Trash, one swiped right is kept as it
// is. Seeing a card is no access; opening its Bookmark is.
function ReviewPlay({ route: { params }, navigation }) {
	const dispatch = useDispatch()
	const store = useStore()
	const { items, failed, again } = useRandomBookmarks(params)

	// Ids already swiped. The ref answers at once: a button pressed while the card flies out must not decide twice.
	const decided = useRef(new Set())
	const [decidedIds, setDecidedIds] = useState([])
	const syncDecided = () => setDecidedIds([...decided.current])

	// Bookmarks deleted in this round, the last one last, as they were. `busy` until the server has answered, so an undo
	// never overtakes its deletion.
	const [deleted, setDeleted] = useState([])
	const setBusy = (_id, busy) => setDeleted((all) => all.map((d) => (d.item._id == _id ? { ...d, busy } : d)))
	const forget = (_id) => setDeleted((all) => all.filter((d) => d.item._id != _id))

	// Its card comes back on top
	const bringBack = (_id) => {
		decided.current.delete(_id)
		syncDecided()
		forget(_id)
	}

	const decide = (_id, keep) => {
		if (decided.current.has(_id)) return
		decided.current.add(_id)
		syncDecided()

		if (keep) return
		const { bookmarks } = store.getState()
		const item = { ...getBookmark(bookmarks, _id), ...getMeta(bookmarks, _id) }
		setDeleted((all) => [...all, { item, busy: true }])
		dispatch(
			oneTrash(
				_id,
				() => setBusy(_id, false),
				(error) => {
					bringBack(_id)
					Alert.alert(t.s('error'), error?.message)
				},
			),
		)
	}

	// About the card on top, by its Bookmark's id, so they end with it: its page failed to load, its menu is open, its
	// reader view was switched from what its type gives
	const [failedId, setFailedId] = useState()
	const [menuId, setMenuId] = useState()
	const [readerSwitchedId, setReaderSwitchedId] = useState()

	const last = deleted.at(-1)
	const onUndo = () => {
		const { item } = last
		setBusy(item._id, true)
		// Deleting took it out of the store; an undo queued offline is answered with the change only
		dispatch({ type: BOOKMARK_LOAD_SUCCESS, _id: item._id, item })
		dispatch(
			oneUpdate(
				item._id,
				{ removed: false },
				() => bringBack(item._id),
				(error) => {
					setBusy(item._id, false)
					Alert.alert(t.s('error'), error?.message)
				},
			),
		)
	}
	const undoDisabled = !last || last.busy
	const undoButton = (props) => (
		<Button
			{...props}
			icon='arrow-go-back'
			color='text.secondary'
			disabled={undoDisabled}
			accessibilityState={{ disabled: undoDisabled }}
			accessibilityLabel={t.s('undoDelete')}
			onPress={onUndo}
		/>
	)

	const onAgain = () => {
		decided.current.clear()
		syncDecided()
		setDeleted([])
		again()
	}

	const message = (title, button) => (
		<EmptyView>
			<EmptyTitle>{title}</EmptyTitle>
			<EmptyViewSpace />
			<Button icon='stack' title={button} onPress={onAgain} />
			{last ? undoButton({ title: t.s('undoDelete') }) : null}
		</EmptyView>
	)

	const content = () => {
		if (failed) return message(t.s('server'), t.s('tryAgain'))
		if (!items)
			return (
				<EmptyView>
					<ActivityIndicator />
				</EmptyView>
			)

		const [current, next] = items.filter(({ _id }) => !decidedIds.includes(_id))
		if (!current)
			return decidedIds.length
				? message(t.s('randomEnd'), t.s('reviewAgain'))
				: message(t.s('noBookmarks'), t.s('tryAgain'))

		const { _id } = current
		const showsPage = hasPage(current) && failedId != _id
		const readerSwitched = readerSwitchedId == _id
		const reader = opensInReader(current) != readerSwitched
		const menuOpen = menuId == _id

		return (
			<>
				<Deck>
					{/* The next one waits under the current; its key makes it the same card once on top */}
					{next ? <Card key={next._id} item={next} showsPage={hasPage(next)} /> : null}
					<Card
						key={_id}
						item={current}
						showsPage={showsPage}
						reader={reader}
						top
						navigation={navigation}
						onPageError={() => setFailedId(_id)}
						onDecide={(keep) => decide(_id, keep)}
						onOpen={() => browser.auto({ navigation, bookmark: current })}
					/>
					{menuOpen ? (
						<Menu
							item={current}
							reader={reader}
							navigation={navigation}
							onReader={showsPage ? () => setReaderSwitchedId(readerSwitched ? undefined : _id) : undefined}
							onClose={() => setMenuId()}
						/>
					) : null}
				</Deck>

				<Toolbar>
					{undoButton()}
					<Button
						icon='delete-bin'
						color='danger'
						accessibilityLabel={t.s('remove')}
						onPress={() => decide(_id, false)}
					/>
					<Button
						icon='external-link'
						accessibilityLabel={t.s('open')}
						accessibilityState={{ expanded: menuOpen }}
						onPress={() => setMenuId(menuOpen ? undefined : _id)}
					/>
					<Button icon='check' color='green' accessibilityLabel={t.s('keep')} onPress={() => decide(_id, true)} />
				</Toolbar>
			</>
		)
	}

	return <Wrap edges={edges}>{content()}</Wrap>
}

ReviewPlay.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			collectionId: PropTypes.number, //0 for all, -1 for Unsorted; a Collection takes its nested ones in
			neverAccessed: PropTypes.bool,
		}),
	}),
}

ReviewPlay.options = {
	title: t.s('review'),
}

export default ReviewPlay
