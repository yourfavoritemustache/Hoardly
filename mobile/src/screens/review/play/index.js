import { useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import { useDispatch } from 'react-redux'
import t from 't'
import { oneRemove } from 'data/actions/bookmarks'

import Button from 'co/button'
import { ActivityIndicator } from 'co/native'
import { EmptyView, EmptyTitle, EmptyViewSpace } from 'co/style/empty'
import useRandomBookmarks from 'co/bookmarks/random/useRandomBookmarks'
import { Wrap, Toolbar } from 'screens/browser/internal/style'
import * as browser from 'screens/browser'
import Card from './card'
import { Deck } from './style'

// The header covers the top
const edges = ['left', 'right', 'bottom']

// Random Bookmarks as a deck of cards: one swiped left goes to Trash, one swiped right is kept as it is. Seeing a card
// is no access; opening its Bookmark is.
function ReviewPlay({ route: { params }, navigation }) {
	const dispatch = useDispatch()
	const { items, failed, again } = useRandomBookmarks(params)

	// Ids already swiped. The ref answers at once: a button pressed while the card flies out must not decide twice, as
	// deleting a Bookmark in Trash deletes it forever.
	const decided = useRef(new Set())
	const [decidedIds, setDecidedIds] = useState([])
	const syncDecided = () => setDecidedIds([...decided.current])

	const decide = (_id, keep) => {
		if (decided.current.has(_id)) return
		decided.current.add(_id)
		syncDecided()

		if (keep) return
		dispatch(
			oneRemove(
				_id,
				() => {},
				(error) => {
					// Still there: its card comes back
					decided.current.delete(_id)
					syncDecided()
					Alert.alert(t.s('error'), error?.message)
				},
			),
		)
	}

	const onAgain = () => {
		decided.current.clear()
		syncDecided()
		again()
	}

	const message = (title, button) => (
		<EmptyView>
			<EmptyTitle>{title}</EmptyTitle>
			<EmptyViewSpace />
			<Button icon='stack' title={button} onPress={onAgain} />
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
				? message(t.s('shuffleEnd'), t.s('reviewAgain'))
				: message(t.s('noBookmarks'), t.s('tryAgain'))

		const onOpen = () => browser.auto({ navigation, bookmark: current })

		return (
			<>
				<Deck>
					{/* The next one waits under the current; its key makes it the same card once on top */}
					{next ? <Card key={next._id} item={next} /> : null}
					<Card key={current._id} item={current} top onDecide={(keep) => decide(current._id, keep)} onOpen={onOpen} />
				</Deck>

				<Toolbar>
					<Button
						icon='delete-bin'
						color='danger'
						accessibilityLabel={t.s('remove')}
						onPress={() => decide(current._id, false)}
					/>
					<Button icon='external-link' accessibilityLabel={t.s('open')} onPress={onOpen} />
					<Button
						icon='check'
						color='green'
						accessibilityLabel={t.s('keep')}
						onPress={() => decide(current._id, true)}
					/>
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
		}),
	}),
}

ReviewPlay.options = {
	title: t.s('review'),
}

export default ReviewPlay
