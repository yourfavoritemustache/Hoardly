import { useContext } from 'react'
import t from 't'
import { useSelector, useDispatch } from 'react-redux'
import { set } from 'data/actions/config'
import { ThemeContext } from 'styled-components/native'

import options from './options'
import { Form, ScrollForm, FormSection } from 'co/form'
import { SectionText } from 'co/style/section'
import PickFlatList from 'co/list/flat/pick'
import Toggle from 'co/form/toggle'
import Goto from 'co/goto'
import CollectionPath from 'co/collections/path'

function SettingsExtensionMode({ navigation }) {
	const dispatch = useDispatch()

	const { isExtension } = useContext(ThemeContext)
	const add_default_collection = useSelector((state) => state.config.add_default_collection)
	const mobile_add_auto_save = useSelector((state) => state.config.mobile_add_auto_save)

	const changeAddAutoSave = (mobile_add_auto_save) => {
		dispatch(set({ mobile_add_auto_save }))
	}

	const changeAddDefaultCollection = (add_default_collection) => {
		dispatch(set({ add_default_collection }))
	}

	const pickCollection = () =>
		navigation.navigate('collection/path', {
			parentId: add_default_collection,
			onSelect: changeAddDefaultCollection,
		})

	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{t.s('newBookmark')}</SectionText>
			</FormSection>
			<Form>
				<Toggle last value={mobile_add_auto_save} onChange={changeAddAutoSave} label={t.s('saveAutomatically')} />
			</Form>

			<FormSection>
				<SectionText>{t.s('defaultCollection')}</SectionText>
			</FormSection>
			<Form>
				<PickFlatList options={options} selected={add_default_collection} onSelect={changeAddDefaultCollection} />
				{add_default_collection > 0 ? (
					<CollectionPath last _id={add_default_collection} onPress={pickCollection} />
				) : (
					<Goto last icon='folder' label={t.s('selectCollection')} onPress={pickCollection} />
				)}
			</Form>

			{isExtension ? <SectionText center>{t.s('changeLaterInSettings')}</SectionText> : null}
		</ScrollForm>
	)
}

SettingsExtensionMode.options = {
	title: t.s('shareExtension'),
}

export default SettingsExtensionMode
