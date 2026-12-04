import React from 'react'
import pjson from '../../../../package.json'

import { Section, SectionTitle } from '~co/common/list'

export default function SettingsSidebarApp() {
	return (
		<Section>
			<SectionTitle>Hoardly {pjson.version}</SectionTitle>
		</Section>
	)
}
