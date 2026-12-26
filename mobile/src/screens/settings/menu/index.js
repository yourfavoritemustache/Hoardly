import { Linking, Platform } from 'react-native'
import t from 't'
import { useSelector } from 'react-redux'
import { user as getUser } from 'data/selectors/user'
import { appVersion } from 'modules/native'
import { iconLicencesUrl } from 'data/modules/icons'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'

import Browser from '../browser/item'
import Logout from '../logout/item'
import Appearance from '../appearance/item'
import Language from '../language/item'
import ShareExtension from '../share_extension/item'
import Import from '../import/item'
import Reminders from '../reminders/item'
import Offline from '../offline/item'

function SettingsMenu(props) {
	// Hoardly's name for the owner is their email
	const { email } = useSelector(getUser)

	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{t.s('appSettings')}</SectionText>
			</FormSection>
			<Form>
				<Browser {...props} />
				<Appearance {...props} />
				<Language {...props} />
				<Goto
					icon='layout-grid'
					color='asphalt'
					label={t.s('viewsAndSorts')}
					onPress={() => props.navigation.navigate('settings/defaults')}
				/>
				<Goto
					icon='text'
					color='asphalt'
					label={t.s('siteRules')}
					onPress={() => props.navigation.navigate('settings/site_rules')}
				/>
				<ShareExtension {...props} />
				<Offline {...props} />
				<Import {...props} />
				<Goto
					last
					icon='key-2'
					color='asphalt'
					label={t.s('personalTokens')}
					onPress={() => props.navigation.navigate('settings/tokens')}
				/>
			</Form>

			<FormSection>
				<SectionText>{t.s('reminders')}</SectionText>
			</FormSection>
			<Form>
				<Reminders last {...props} />
			</Form>
			<SectionText>{t.s('reminderEmailsInfo')}</SectionText>

			<FormSection>
				<SectionText>
					Hoardly {appVersion} ({Platform.OS})
				</SectionText>
			</FormSection>
			<Form>
				<Goto
					icon='user'
					color='asphalt'
					label={email}
					subLabel={t.s('account')}
					onPress={() => props.navigation.navigate('settings/account')}
				/>
				<Goto
					icon='information'
					color='asphalt'
					label={t.s('iconLicences')}
					onPress={() => Linking.openURL(iconLicencesUrl)}
				/>
				<Logout last {...props} />
			</Form>
		</ScrollForm>
	)
}

SettingsMenu.options = {
	title: t.s('settings'),
}

export default SettingsMenu
