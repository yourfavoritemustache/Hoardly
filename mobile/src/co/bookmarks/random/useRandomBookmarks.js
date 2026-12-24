import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import Api from 'data/modules/api'
import { BOOKMARK_LOAD_SUCCESS } from 'data/constants/bookmarks'

// One page of the server's random order, its largest; `again` asks for another
const perPage = 200

// Bookmarks in random order, from everywhere (0), Unsorted (-1), or one Collection with its nested ones. `items` is
// undefined while loading; a Bookmark removed meanwhile leaves it.
export default function useRandomBookmarks({ collectionId, neverAccessed = false }) {
	const dispatch = useDispatch()

	const [ids, setIds] = useState()
	const [failed, setFailed] = useState(false)
	const [round, setRound] = useState(0)

	useEffect(() => {
		let stale = false
		const search = neverAccessed ? '&search=accessed:never' : ''
		Api._get(`raindrops/${collectionId}?sort=random&nested=true&perpage=${perPage}${search}`).then(
			({ items, offline }) => {
				if (stale) return
				// Answered from the downloads: not in random order, and Shuffle's pages can't load
				if (offline) return setFailed(true)
				// In the store, so an edit or a removal made on another screen shows here
				for (const item of items) dispatch({ type: BOOKMARK_LOAD_SUCCESS, _id: item._id, item })
				setIds(items.map(({ _id }) => _id))
			},
			() => stale || setFailed(true),
		)
		return () => (stale = true)
	}, [dispatch, collectionId, neverAccessed, round])

	const again = () => {
		setIds()
		setFailed(false)
		setRound(round + 1)
	}

	const elements = useSelector((state) => state.bookmarks.elements)
	const items = ids?.map((id) => elements[id]).filter(Boolean)

	return { items, failed, again }
}
