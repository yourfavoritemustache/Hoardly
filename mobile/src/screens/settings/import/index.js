import t from 't'
import { Alert } from 'react-native'
import { useSelector, useDispatch } from 'react-redux'
import { pick, types, errorCodes } from '@react-native-documents/picker'
import { upload, parcelSave, cancel } from 'data/actions/import'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// What the file's status says, above the file button
const fileStatus = { loading: 'uploadProgress', empty: 'noBookmarks', error: 'fileUploadError' }

// A browser's bookmarks HTML file or a Raindrop CSV, saved as on the web: Collections matched by name, Duplicates skipped
function SettingsImport() {
	const dispatch = useDispatch()
	const { file, parcel } = useSelector((state) => state.import)
	const { count } = file
	const { progress } = parcel

	const onPick = async () => {
		let files = []
		try {
			// Several files: a Raindrop HTML and its CSV go together
			files = await pick({ type: ['text/html', ...types.csv], allowMultiSelection: true })
		} catch (error) {
			if (error?.code != errorCodes.OPERATION_CANCELED) showError(error)
		}
		if (files.length) dispatch(upload(files, undefined, showError))
	}

	const onStart = () => dispatch(parcelSave(undefined, showError))
	const onCancel = () => dispatch(cancel())

	if (file.status != 'loaded')
		return (
			<ScrollForm>
				{fileStatus[file.status] ? <Status text={t.s(fileStatus[file.status])} /> : null}
				<Form>
					<Goto last icon='upload-2' label={t.s('uploadBookmarksFile')} subLabel='HTML, CSV' onPress={onPick} />
				</Form>
			</ScrollForm>
		)

	return (
		<ScrollForm>
			<FormSection>
				<SectionText>{file.name}</SectionText>
			</FormSection>
			<SectionText>
				{count.folders} {t.s('folders').toLowerCase()}, {count.bookmarks} {t.s('bookmarks')}, {count.tags}{' '}
				{t.s('tags').toLowerCase()}
				{count.duplicates
					? `. ${count.duplicates} duplicates are skipped: ${count.bookmarks - count.duplicates} will be imported.`
					: ''}
			</SectionText>

			{parcel.status == 'loading' ? (
				<Status
					text={`${t.s('importing')}: ${progress.bookmarks + progress.folders} / ${count.bookmarks + count.folders}`}
				/>
			) : null}
			{parcel.status == 'success' ? <Status text={t.s('importEnd')} /> : null}
			{parcel.status == 'error' ? <Status text={t.s('fileUploadError')} /> : null}

			{parcel.status != 'loading' ? (
				<Form>
					{parcel.status != 'success' ? (
						<Goto
							icon='download-2'
							label={t.s(parcel.status == 'error' ? 'tryAgain' : 'startImport')}
							onPress={onStart}
						/>
					) : null}
					<Goto last icon='file' label={t.s('selectOtherFile')} onPress={onCancel} />
				</Form>
			) : null}
		</ScrollForm>
	)
}

const Status = ({ text }) => (
	<FormSection>
		<SectionText>{text}</SectionText>
	</FormSection>
)

SettingsImport.options = {
	title: t.s('importBookmarks'),
}

export default SettingsImport
