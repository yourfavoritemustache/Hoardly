import React from 'react'
import t from '~t'
import { iconLicencesUrl } from '~data/modules/icons'
import pjson from '../../../../package.json'

import { Section, SectionTitle, Item, ItemIcon, ItemTitle, ItemLink } from '~co/common/list'
import Icon from '~co/common/icon'

export default function SettingsSidebarApp() {
	return (
		<>
			<Section>
				<SectionTitle>Hoardly {pjson.version}</SectionTitle>
			</Section>

			<Item size='large' focusable>
				<ItemIcon>
					<Icon name='info' />
				</ItemIcon>

				<ItemTitle>{t.s('iconLicences')}</ItemTitle>

				<ItemLink href={iconLicencesUrl} target='_blank' />
			</Item>
		</>
	)
}
