import s from './index.module.styl'
import React, { useState } from 'react'
import t from '~t'
import supabase from '~data/modules/supabase'
import { submitBugReport } from '~data/modules/bugReport'

import Modal, { Header } from '~co/overlay/modal'
import Button from '~co/common/button'
import { Layout, Text } from '~co/common/form'

// Where the report comes from. Path only: a query string may hold a search, and the issue is readable by anyone
// with the repo.
const context = () => ({
	platform: 'Web',
	page: window.location.pathname,
	appVersion: process.env.APP_VERSION,
	browser: navigator.userAgent,
	window: `${window.innerWidth}x${window.innerHeight}`,
})

// Report a problem: files a GitHub issue through the create-issue Edge Function
export default function BugReport({ onClose }) {
	const [title, setTitle] = useState('')
	const [description, setDescription] = useState('')
	const [busy, setBusy] = useState(false)
	const [failed, setFailed] = useState(false)
	const [issue, setIssue] = useState(null)

	const onSubmit = async (e) => {
		e.preventDefault()
		e.stopPropagation()
		if (busy || !title.trim()) return
		setBusy(true)
		setFailed(false)
		try {
			setIssue(
				await submitBugReport((name, opts) => supabase.functions.invoke(name, opts), { title, description }, context()),
			)
		} catch {
			setFailed(true)
		} finally {
			setBusy(false)
		}
	}

	return (
		<Modal className={s.report} closable={!busy} onClose={busy ? () => {} : onClose}>
			<Header title={t.s('reportProblem')} data-no-shadow />

			{issue ? (
				<Layout>
					<div>
						<a href={issue.url} target='_blank' rel='noreferrer'>
							{t.format('reportFiled', issue.number)}
						</a>
					</div>

					<Button data-block variant='primary' autoFocus onClick={onClose}>
						{t.s('done')}
					</Button>
				</Layout>
			) : (
				<form onSubmit={onSubmit}>
					<Layout>
						<Text
							autoFocus
							required
							maxLength={200}
							disabled={busy}
							value={title}
							placeholder={t.s('reportTitle')}
							onChange={(e) => setTitle(e.target.value)}
						/>

						<Text
							multiline
							autoSize
							minRows={4}
							maxLength={5000}
							disabled={busy}
							value={description}
							placeholder={t.s('reportDescription')}
							onChange={(e) => setDescription(e.target.value)}
						/>

						{failed && (
							<div role='alert' className={s.error}>
								{t.s('reportError')}
							</div>
						)}

						<Button
							data-block
							as='input'
							type='submit'
							variant='primary'
							disabled={busy || !title.trim()}
							value={t.s('send')}
						/>

						<Button data-block variant='outline' disabled={busy} onClick={onClose}>
							{t.s('cancel')}
						</Button>
					</Layout>
				</form>
			)}
		</Modal>
	)
}
