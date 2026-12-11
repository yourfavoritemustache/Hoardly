import React from 'react'
import { Route } from 'react-router-dom'

import Protected from '../_protected'
import Clipper from './clipper'

export default () => {
	return (
		<Route element={<Protected redirect />}>
			<Route path='clipper' element={<Clipper />} />{' '}
		</Route>
	)
}
