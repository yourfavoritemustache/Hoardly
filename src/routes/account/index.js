import React from 'react'
import { Route, Navigate } from 'react-router-dom'

import Layout from './layout'
import Redirect from './redirect'
import Login from './login'
import TfaLogin from './tfa/login'

export default function PageAccount() {
	return (
		<Route element={<Layout />}>
			<Route element={<Redirect />}>
				<Route index element={<Navigate replace to='login' />} />
				<Route path='login' element={<Login />} />
				<Route path='tfa/login/:token' element={<TfaLogin />} />
			</Route>
		</Route>
	)
}
