import s from './customize.module.styl'
import React, { useEffect, useState } from 'react'
import t from '~t'
import { useDispatch, useSelector } from 'react-redux'
import { setFolder } from '~data/actions/import'
import { load } from '~data/actions/collections'
import { folderRows, writableCollections, isMergeTarget } from '~data/helpers/import'

import { Checkbox, Text } from '~co/common/form'
import Select from '~co/common/select'
import Button from '~co/common/button'
import Icon from '~co/common/icon'

// The file's folders as a tree, collapsed: Source (kept or excluded) beside Destination (rename, and for a top-level
// folder a Group or an existing Collection)
export default function ImportCustomize() {
	const dispatch = useDispatch()
	const { customize, file, parcel } = useSelector((state) => state.import)
	const { groups, items } = useSelector((state) => state.collections)
	const [expanded, setExpanded] = useState({})
	// Settings has no sidebar, which is what loads the Collections and Groups elsewhere
	useEffect(() => {
		dispatch(load())
	}, [])

	if (!customize || file.status != 'loaded' || parcel.status != 'idle') return null

	const writable = writableCollections(items)
	const key = (path) => path.join('.')
	// a row shows when every folder above it is expanded
	const visible = ({ path }) => path.slice(0, -1).every((_, n) => expanded[key(path.slice(0, n + 1))])

	return (
		<>
			<div className={s.tree}>
				<b>{t.s('importSource')}</b>
				<b>{t.s('importDestination')}</b>

				{folderRows(file.items, t.s('defaultCollection--1'))
					.filter(visible)
					.map(({ path, folder, label }) => {
						const set = (fields) => dispatch(setFolder(path, fields))
						const open = expanded[key(path)]
						const title = folder.title || t.s('defaultCollection--1')

						return (
							<React.Fragment key={key(path)}>
								<div className={s.source} style={{ paddingLeft: `${(path.length - 1) * 1.5}em` }}>
									{folder.folders?.length && !folder.exclude ? (
										<Button
											variant='flat'
											size='small'
											className={open ? '' : s.collapsed}
											title={t.s(open ? 'collapse' : 'expand')}
											onClick={() => setExpanded({ ...expanded, [key(path)]: !open })}
										>
											<Icon name='arrow_alt' />
										</Button>
									) : (
										<span className={s.space} />
									)}

									<Checkbox checked={!folder.exclude} onChange={(e) => set({ exclude: !e.target.checked })}>
										{title}
									</Checkbox>
								</div>

								<div className={s.destination}>
									{folder.exclude || !folder.title ? null : (
										<>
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

											{/* merged into an existing Collection, the folder's name is not used */}
											{isMergeTarget(folder.to) ? null : (
												<Text
													className={s.rename}
													aria-label={`${t.s('rename')} ${label}`}
													placeholder={folder.title}
													value={folder.rename ?? folder.title}
													onChange={(e) => set({ rename: e.target.value })}
												/>
											)}
										</>
									)}
								</div>
							</React.Fragment>
						)
					})}
			</div>
		</>
	)
}
