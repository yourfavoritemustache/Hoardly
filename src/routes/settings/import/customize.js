import React, { useEffect } from 'react'
import t from '~t'
import { useDispatch, useSelector } from 'react-redux'
import { setOption, setFolder } from '~data/actions/import'
import { load } from '~data/actions/collections'
import { folderRows, writableCollections, isMergeTarget } from '~data/helpers/import'

import { Label, Checkbox, Text } from '~co/common/form'
import Select from '~co/common/select'

// The file's folders, each kept or excluded and renamed; a top-level one goes to a Group or an existing Collection
export default function ImportCustomize() {
	const dispatch = useDispatch()
	const { customize, ignoreTags, file, parcel } = useSelector((state) => state.import)
	const { groups, items } = useSelector((state) => state.collections)
	// Settings has no sidebar, which is what loads the Collections and Groups elsewhere
	useEffect(() => {
		dispatch(load())
	}, [])

	if (!customize || file.status != 'loaded' || parcel.status != 'idle') return null

	const writable = writableCollections(items)

	return (
		<>
			<Label>{t.s('folders')}</Label>
			<div>
				{folderRows(file.items, t.s('defaultCollection--1')).map(({ path, folder, label }) => {
					const set = (fields) => dispatch(setFolder(path, fields))

					return (
						<div key={path.join('.')}>
							<Checkbox checked={!folder.exclude} onChange={(e) => set({ exclude: !e.target.checked })}>
								{label}
							</Checkbox>

							{folder.exclude || !folder.title ? null : (
								<>
									{/* merged into an existing Collection, the folder's name is not used */}
									{isMergeTarget(folder.to) ? null : (
										<Text
											aria-label={`${t.s('rename')} ${label}`}
											placeholder={folder.title}
											value={folder.rename ?? folder.title}
											onChange={(e) => set({ rename: e.target.value })}
										/>
									)}

									{path.length == 1 ? (
										<Select
											variant='outline'
											value={folder.to || ''}
											onChange={(e) => set({ to: e.target.value || undefined })}
										>
											{/* Select reads only its direct <option> children: one flat list */}
											{[
												<option key='' value=''>
													{t.s('importTargetAuto')}
												</option>,
												...groups.map(({ _id, title }) => (
													<option key={_id} value={_id}>
														{t.s('group')}: {title}
													</option>
												)),
												...writable.map(({ _id, title }) => (
													<option key={_id} value={_id}>
														{t.s('collection')}: {title}
													</option>
												)),
											]}
										</Select>
									) : null}
								</>
							)}
						</div>
					)
				})}
			</div>

			<div />
			<Checkbox checked={ignoreTags} onChange={(e) => dispatch(setOption('ignoreTags', e.target.checked))}>
				{t.s('importIgnoreTags')}
			</Checkbox>
		</>
	)
}
