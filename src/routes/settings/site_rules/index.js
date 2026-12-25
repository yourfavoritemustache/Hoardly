import s from './index.module.styl'
import React, { useEffect, useState } from 'react'
import t from '~t'
import { Link } from 'react-router-dom'
import Api from '~data/modules/api'

import { Helmet } from 'react-helmet'
import { Header } from '~co/screen/splitview/main'
import { Title } from '~co/common/header'
import { Layout, SubLabel } from '~co/common/form'
import { Item, ItemIcon, ItemTitle, ItemInfo, ItemLink } from '~co/common/list'
import Icon from '~co/common/icon'
import { Error } from '~co/overlay/dialog'

// The Sites with a Site rule; each opens its formats
export default function SettingsSiteRules() {
	const [rules, setRules] = useState([])
	useEffect(() => {
		Api._get('siterules').then(({ items }) => setRules(items), Error)
	}, [])

	return (
		<>
			<Helmet>
				<title>{t.s('siteRules')}</title>
			</Helmet>
			<Header data-fancy>
				<Title>{t.s('siteRules')}</Title>
			</Header>

			<Layout>
				<SubLabel>{t.s('siteRulesInfo')}</SubLabel>

				{!!rules.length && (
					<div className={s.list}>
						{rules.map(({ site, name, changed }) => (
							<Item key={site} focusable>
								<ItemTitle>{name}</ItemTitle>
								{changed && <ItemInfo>{t.s('siteRuleChanged')}</ItemInfo>}
								<ItemIcon>
									<Icon name='next' />
								</ItemIcon>
								<ItemLink as={Link} to={site} />
							</Item>
						))}
					</div>
				)}
			</Layout>
		</>
	)
}
