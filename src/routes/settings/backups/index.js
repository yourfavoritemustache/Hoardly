import s from './index.module.styl'
import React, { useEffect, useState } from 'react'
import t from '~t'
import Api from '~data/modules/api'

import { Helmet } from 'react-helmet'
import { Header } from '~co/screen/splitview/main'
import { Title } from '~co/common/header'
import { Layout, Label, SubLabel } from '~co/common/form'
import Select from '~co/common/select'
import { Item, ItemIcon, ItemTitle, ItemInfo, ItemActions } from '~co/common/list'
import Button from '~co/common/button'
import Icon from '~co/common/icon'
import { Error } from '~co/overlay/dialog'
import { LongDateTime } from '~modules/format/date'
import { fileSize } from '~modules/format/number'

const frequencies = [
	['off', 'Off'],
	['daily', 'Daily'],
	['weekly', 'Weekly'],
	['monthly', 'Monthly'],
]

// Automatic backups of the whole library, made in the database each night at midnight CET; the last 3 are kept
export default function SettingsBackups() {
	const [{ frequency, items }, setPage] = useState({ frequency: 'weekly', items: [] })
	const running = items.some((b) => b.status == 'running')

	const load = (call = Api._get('backups')) => call.then(setPage, Error)
	useEffect(() => {
		load()
	}, [])
	// "Back up now" is made within a minute: look again until it is
	useEffect(() => {
		if (!running) return
		const timer = setTimeout(load, 5000)
		return () => clearTimeout(timer)
	}, [items])

	const onBackUpNow = (e) => {
		e.preventDefault()
		if (!running) load(Api._post('backups'))
	}
	const onDownload = (id, ext) => Api._get(`backup/${id}/${ext}`).then(({ url }) => (location.href = url), Error)

	return (
		<>
			<Helmet>
				<title>{t.s('backups')}</title>
			</Helmet>
			<Header data-fancy>
				<Title>{t.s('backups')}</Title>
			</Header>

			<Layout>
				<Label>Back up</Label>
				<div>
					<Select
						variant='outline'
						value={frequency}
						onChange={(e) => load(Api._put('backups', { frequency: e.target.value }))}
					>
						{frequencies.map(([key, label]) => (
							<option key={key} value={key}>
								{label}
							</option>
						))}
					</Select>
					<SubLabel>
						Every Collection and Unsorted, with Tags and Notes, as HTML (to import into Hoardly or a browser) and CSV.
						Backups are made at midnight CET (1 a.m. in summer); the last 3 are kept.
					</SubLabel>
				</div>
			</Layout>

			<Layout>
				<div className={s.list}>
					<Item as='a' href='' onClick={onBackUpNow}>
						<ItemIcon>
							<Icon name='add' />
						</ItemIcon>
						<ItemTitle>{running ? 'Backing up…' : 'Back up now'}</ItemTitle>
					</Item>

					{items.map((b) => (
						<Item key={b.id}>
							<ItemIcon>
								<Icon name={{ done: 'cache_ready', failed: 'cache_failed', running: 'cache_retry' }[b.status]} />
							</ItemIcon>
							<ItemTitle>
								<LongDateTime date={b.created_at} />
							</ItemTitle>
							<ItemInfo>
								{b.status == 'done' ? fileSize(b.size) : b.status == 'failed' ? `Failed: ${b.error}` : 'Running'}
							</ItemInfo>
							{b.status == 'done' && (
								<ItemActions>
									{['html', 'csv'].map((ext) => (
										<Button key={ext} onClick={() => onDownload(b.id, ext)}>
											<Icon name='download' size='micro' />
											{ext.toUpperCase()}
										</Button>
									))}
								</ItemActions>
							)}
						</Item>
					))}
				</div>
			</Layout>
		</>
	)
}
