import { Platform } from 'react-native'
import t from 't'
import { appVersion } from 'modules/native'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'

import Browser from '../browser/item'
import Logout from '../logout/item'
import Appearance from '../appearance/item'
import Language from '../language/item'
import ShareExtension from '../share_extension/item'

function SettingsMenu(props) {
	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{t.s('appSettings')}</SectionText>
			</FormSection>
			<Form>
				<Browser {...props} />
				<Appearance {...props} />
				{Platform.OS == 'android' ? <Language {...props} /> : null}
				<ShareExtension last {...props} />
			</Form>

			<FormSection>
				<SectionText>
					Hoardly {appVersion} ({Platform.OS})
				</SectionText>
			</FormSection>
			<Form>
				<Logout last {...props} />
			</Form>
		</ScrollForm>
	)
}

SettingsMenu.options = {
	title: t.s('settings'),
}

export default SettingsMenu
