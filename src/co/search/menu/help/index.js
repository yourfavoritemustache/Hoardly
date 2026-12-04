import s from './index.module.styl'
import React from 'react'
import t from '~t'

import { Section, SectionTitle } from '~co/common/list'

export default function SearchMenuHelp() {
	return (
		<Section className={s.help}>
			<SectionTitle className={s.tip}>{t.s('putDashToExclude')}</SectionTitle>
		</Section>
	)
}
