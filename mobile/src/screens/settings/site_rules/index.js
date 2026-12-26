import { useCallback, useState } from 'react'
import t from 't'
import { useFocusEffect } from '@react-navigation/native'
import Api from 'data/modules/api'

import { Form, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import { Error } from 'co/alert'
import Goto from 'co/goto'
import { Info } from './style'
import reason from './reason'

// The Sites with a Site rule, as the web's Settings › Site rules; each opens its formats
function SettingsSiteRules({ navigation }) {
	const [rules, setRules] = useState([])
	const [failed, setFailed] = useState(null)

	// Also on the way back from a Site, whose formats may have changed
	useFocusEffect(
		useCallback(() => {
			Api._get('siterules').then(({ items }) => {
				setRules(items)
				setFailed(null)
			}, setFailed)
		}, []),
	)

	return (
		<ScrollForm>
			<Info>
				<SectionText>{t.s('siteRulesInfo')}</SectionText>
			</Info>

			{failed ? (
				<Form>
					<Error message={reason(failed)} />
				</Form>
			) : null}

			{rules.length ? (
				<Form>
					{rules.map(({ site, name, changed }, i) => (
						<Goto
							key={site}
							last={i == rules.length - 1}
							label={name}
							subLabel={changed ? t.s('siteRuleChanged') : ''}
							onPress={() => navigation.navigate('settings/site_rule', { site, name })}
						/>
					))}
				</Form>
			) : null}
		</ScrollForm>
	)
}

SettingsSiteRules.options = {
	title: t.s('siteRules'),
}

export default SettingsSiteRules
