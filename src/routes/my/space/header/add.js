import React, { useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { makeCollection } from '~data/selectors/collections'
import Add from '~co/bookmarks/add'

export default function PageMySpaceHeaderAdd({ cId, search }) {
	const navigate = useNavigate()

	const getCollection = useMemo(makeCollection, [])
	const { access } = useSelector((state) => getCollection(state, cId))

	const onEdit = useCallback(
		// saved: the Bookmark was just saved, so its edit view opening is no access
		([item], { saved = false } = {}) => {
			navigate(`/my/${cId == 0 ? cId : item.collectionId}/item/${item._id}/edit`, { state: { saved } })
		},
		[cId],
	)

	if (cId == -99 || !access || access.level < 3) return null

	return <Add autoFocus={true} spaceId={cId} search={search} onEdit={onEdit} />
}
