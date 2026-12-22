import t from 't'
import { useState } from 'react'
import { Alert } from 'react-native'
import { useSelector, useDispatch } from 'react-redux'
import { pick, types, errorCodes } from '@react-native-documents/picker'
import { upload, parcelSave, cancel, setOption, setFolder } from 'data/actions/import'
import { folderRows, targetTitle, writableCollections, isMergeTarget } from 'data/helpers/import'

import { Form, FormSection, ScrollForm, Input } from 'co/form'
import Toggle from 'co/form/toggle'
import { SectionText } from 'co/style/section'
import Goto from 'co/goto'

const showError = (error) => Alert.alert(t.s('error'), error?.message)

// What the file's status says, above the file button
const fileStatus = { loading: 'uploadProgress', empty: 'noBookmarks', error: 'fileUploadError' }

// A browser's bookmarks HTML file or a Raindrop CSV, saved as on the web: Collections matched by name, Duplicates skipped
function SettingsImport({ navigation }) {
	const dispatch = useDispatch()
	const { file, parcel, customize, ignoreTags } = useSelector((state) => state.import)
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
				{count.folders} {t.s('folders').toLowerCase()}, {count.bookmarks} {t.s('bookmarks')},{' '}
				{ignoreTags ? 0 : count.tags} {t.s('tags').toLowerCase()}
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

			{customize && parcel.status == 'idle' ? <Customize navigation={navigation} /> : null}

			{parcel.status != 'loading' ? (
				<Form>
					{parcel.status == 'idle' && !customize ? (
						<>
							<Goto icon='download-2' label={t.s('importAll')} onPress={onStart} />
							<Goto
								icon='list-settings'
								label={t.s('customize')}
								onPress={() => dispatch(setOption('customize', true))}
							/>
						</>
					) : parcel.status != 'success' ? (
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

// The file's folders, each kept or excluded and renamed; a top-level one goes to a Group or an existing Collection
function Customize({ navigation }) {
	const dispatch = useDispatch()
	const { items } = useSelector((state) => state.import.file)
	const ignoreTags = useSelector((state) => state.import.ignoreTags)
	const collections = useSelector((state) => state.collections)
	// the picker offers only Collections the import can save into
	const writable = writableCollections(collections.items).map(({ _id }) => _id)
	const readOnlyIds = Object.values(collections.items)
		.map(({ _id }) => _id)
		.filter((_id) => _id > 0 && !writable.includes(_id))
	// subfolders start collapsed: a row shows when every folder above it is expanded
	const [expanded, setExpanded] = useState({})
	const key = (path) => path.join('.')
	const visible = ({ path }) => path.slice(0, -1).every((_, n) => expanded[key(path.slice(0, n + 1))])

	return (
		<>
			{folderRows(items, t.s('defaultCollection--1'))
				.filter(visible)
				.map(({ path, folder, label }) => {
					const set = (fields) => dispatch(setFolder(path, fields))
					const open = expanded[key(path)]
					const hasSubfolders = !folder.exclude && folder.folders?.length > 0
					const onTarget = () =>
						navigation.navigate('collection/path', {
							parentId: folder.to,
							hideIds: readOnlyIds,
							onSelect: (to) => set({ to }),
						})

					return (
						<Form key={path.join('.')}>
							<Toggle
								last={(folder.exclude || !folder.title) && !hasSubfolders}
								label={label}
								value={!folder.exclude}
								onChange={(on) => set({ exclude: !on })}
							/>
							{folder.exclude || !folder.title ? null : (
								<>
									{/* merged into an existing Collection, the folder's name is not used */}
									{isMergeTarget(folder.to) ? null : (
										<Input
											last={path.length > 1 && !hasSubfolders}
											accessibilityLabel={`${t.s('rename')} ${label}`}
											placeholder={folder.title}
											value={folder.rename ?? folder.title}
											onChangeText={(rename) => set({ rename })}
										/>
									)}
									{path.length == 1 ? (
										<Goto
											last={!hasSubfolders}
											accessibilityLabel={`${t.s('collection')}: ${label}`}
											label={t.s('collection')}
											subLabel={targetTitle(collections, folder.to) ?? t.s('importTargetAuto')}
											onPress={onTarget}
											{...(folder.to && {
												action: 'close',
												actionLabel: t.s('importTargetAuto'),
												onActionPress: () => set({ to: undefined }),
											})}
										/>
									) : null}
								</>
							)}
							{hasSubfolders ? (
								<Goto
									last
									accessibilityLabel={`${t.s(open ? 'collapse' : 'expand')} ${label}`}
									label={t.s('folders')}
									subLabel={String(folder.folders.length)}
									action={open ? 'arrow-up-s' : 'arrow-down-s'}
									onPress={() => setExpanded({ ...expanded, [key(path)]: !open })}
								/>
							) : null}
						</Form>
					)
				})}
			<Form>
				<Toggle
					last
					label={t.s('importIgnoreTags')}
					value={ignoreTags}
					onChange={(on) => dispatch(setOption('ignoreTags', on))}
				/>
			</Form>
		</>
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
