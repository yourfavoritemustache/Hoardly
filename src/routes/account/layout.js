import s from './layout.module.styl'
import React from 'react'
import { Outlet } from 'react-router-dom'
import Screen from '~co/screen/basic'
import Logo from '~assets/brand/icon_raw.svg?component'

export default () => (
	<Screen className={s.page} appSize='large'>
		<div className={s.content}>
			<Logo className={s.logo} />

			<Outlet />
		</div>

		<footer className={s.footer}>&copy; {new Date().getFullYear()} Hoardly</footer>
	</Screen>
)
