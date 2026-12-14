import { Platform } from 'react-native'
import t from 't'
import { useSelector } from 'react-redux'
import { user as getUser } from 'data/selectors/user'
import { appVersion } from 'modules/native'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'

import Browser from '../browser/item'
import Logout from '../logout/item'
import Appearance from '../appearance/item'
import Language from '../language/item'
import ShareExtension from '../share_extension/item'
import Import from '../import/item'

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
				<ShareExtension {...props} />
				<Import last {...props} />
			</Form>

			<FormSection>
				<SectionText>
					Hoardly {appVersion} ({Platform.OS})
				</SectionText>
			</FormSection>
			<Form>
				<Goto icon='user' color='asphalt' label={email} subLabel={t.s('account')} action='' />
				<Logout last {...props} />
			</Form>
		</ScrollForm>
	)
}

SettingsMenu.options = {
	title: t.s('settings'),
}

export default SettingsMenu
