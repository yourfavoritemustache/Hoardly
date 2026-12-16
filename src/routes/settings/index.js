import React from 'react'
import { Route, Navigate } from 'react-router-dom'
import { target } from '~target'

import Layout from './layout'
import Account from './account'
import App from './app'
import Extension from './extension'
import Import from './import'
import Backups from './backups'
import Integrations from './integrations'
import Tfa from './tfa'

export default function PageSettings() {
	return (
		<Route element={<Layout />}>
			<Route index element={<Navigate replace to={target == 'extension' ? 'extension' : 'app'} />} />
			<Route path='account' element={<Account />} />
			<Route path='app' element={<App />} />
			<Route path='extension' element={<Extension />} />
			<Route path='import' element={<Import />} />
			<Route path='backups' element={<Backups />} />
			<Route path='integrations' element={<Integrations />} />
			<Route path='tfa' element={<Tfa />} />
		</Route>
	)
}
