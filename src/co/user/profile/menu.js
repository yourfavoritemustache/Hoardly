import React from 'react'
import t from '~t'
import { useLocation } from 'react-router-dom'
import { connect } from 'react-redux'
import { logout } from '~data/actions/user'
import { user } from '~data/selectors/user'

import Popover, { Menu, MenuItem, MenuSeparator } from '~co/overlay/popover'
import Icon from '~co/common/icon'

function UserProfileMenu({
	pin,
	onClose,

	logout,
}) {
	const location = useLocation()

	return (
		<Popover pin={pin} onClose={onClose}>
			<Menu>
				<MenuItem to={`/settings?back=${encodeURIComponent(location.pathname + location.search)}`}>
					<Icon name='settings' />
					{t.s('settings')}
				</MenuItem>

				<MenuSeparator />

				<MenuItem onClick={logout}>
					<Icon name='exit' />
					{t.s('logOut')}
				</MenuItem>
			</Menu>
		</Popover>
	)
}

export default connect(
	(state) => ({
		user: user(state),
	}),
	{ logout },
)(UserProfileMenu)
