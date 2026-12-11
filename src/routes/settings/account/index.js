import React from 'react'
import t from '~t'
import { Helmet } from 'react-helmet'
import { useSelector } from 'react-redux'
import { user as getUser } from '~data/selectors/user'

import { Layout, Label } from '~co/common/form'
import { Header } from '~co/screen/splitview/main'
import { Title } from '~co/common/header'
import { Wrap } from '~co/common/list'

import LogoutAll from './logoutAll'

// The one account is managed in the Supabase dashboard, so this page only shows it and signs out
export default (props) => {
	const { email } = useSelector(getUser)

	return (
		<>
			<Helmet>
				<title>{t.s('accountSettings')}</title>
			</Helmet>
			<Header data-fancy>
				<Title>{t.s('account')}</Title>
			</Header>

			<Layout type='grid'>
				<Label>{t.s('email')}</Label>
				<div>{email}</div>

				<div />
				<Wrap>
					<LogoutAll {...props} />
				</Wrap>
			</Layout>
		</>
	)
}
