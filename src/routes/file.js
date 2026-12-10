import React, { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import Api from '~data/modules/api'
import Splash from './_splash'
import NotFound from './notFound'

// An uploaded file (a file Bookmark's link): this tab moves on to it, through a short-lived link the signed-in session
// makes.
export default function FileRoute() {
	const { id } = useParams()
	const [failed, setFailed] = useState(false)

	useEffect(() => {
		Api._get(`raindrop/${id}/file`).then(
			({ url }) => location.replace(url),
			() => setFailed(true),
		)
	}, [id])

	return failed ? <NotFound /> : <Splash />
}
