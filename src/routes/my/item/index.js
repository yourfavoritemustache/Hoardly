import React, { useState, useMemo, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { oneLoad } from '~data/actions/bookmarks'
import { makeBookmark } from '~data/selectors/bookmarks'
import { makeCollection } from '~data/selectors/collections'
import { Routes, Route, useParams } from 'react-router-dom'

import Layout from './layout'
import NotFound from './notFound'

//tabs
import Any from './tab/any'
import Edit from './tab/edit'

export default function PageMyItem() {
	const { itemId } = useParams()
	const dispatch = useDispatch()

	//item
	const [isLoading, setIsLoading] = useState(true)
	useEffect(() => {
		setIsLoading(true)
		dispatch(
			oneLoad(
				parseInt(itemId),
				() => setIsLoading(false),
				() => setIsLoading(false),
			),
		)
	}, [itemId])
	const getBookmark = useMemo(makeBookmark, [])
	const item = useSelector((state) => getBookmark(state, parseInt(itemId)))

	//access
	const getCollection = useMemo(makeCollection, [])
	const { access } = useSelector((state) => getCollection(state, item.collectionId))

	const tabs = useMemo(() => [...(access && access.level >= 3 ? ['edit'] : [])], [access])

	return (
		<Routes>
			<Route element={<NotFound item={item} isLoading={isLoading} />}>
				<Route element={<Layout tabs={tabs} item={item} />}>
					{tabs.includes('edit') ? <Route path='edit' element={<Edit item={item} />} /> : null}

					<Route path='*' element={<Any tabs={tabs} />} />
				</Route>
			</Route>
		</Routes>
	)
}
