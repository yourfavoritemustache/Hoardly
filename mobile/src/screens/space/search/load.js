import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { autoLoad } from 'data/actions/filters'
import { load } from 'data/actions/bookmarks'

import useSpaceId from './useSpaceId'
import useQuery from './useQuery'

export default function SpaceSearchLoad({ route: { params } }) {
	const dispatch = useDispatch()

	const spaceId = useSpaceId(params)
	const { query, wait } = useQuery(params)

	//load suggestions
	useEffect(() => {
		dispatch(autoLoad(spaceId, true))
		return () => dispatch(autoLoad(spaceId, false))
	}, [spaceId, dispatch])

	//load bookmarks, most relevant first as in the web app
	const searchByScore = useSelector((state) => state.config.raindrops_search_by_score)
	useEffect(() => {
		const search = (query || '').trim()
		if (!wait || !query) dispatch(load(spaceId, { search, ...(search && searchByScore ? { sort: 'score' } : {}) }))
	}, [spaceId, query, wait, searchByScore, dispatch])

	return null
}
